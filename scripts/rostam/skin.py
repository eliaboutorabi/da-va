"""Cook the static, UV-mapped Rostam scan into a portable glTF 2.0 skin."""
import argparse
from pathlib import Path
import subprocess
import tempfile

import numpy as np
from scipy import sparse
import pygltflib as gl


def smooth(a, b, t):
    x = np.clip((t - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


def relax(vertices, faces, influences, passes_by_height=None):
    # Join split normals and UV seams for diffusion. Never transfer weights
    # through the air between e.g. the inner wrist and the side of the belt.
    _, first, remap = np.unique(vertices.round(3), axis=0, return_index=True,
                                return_inverse=True)
    triangles = remap.ravel()[faces]
    i, j = triangles.flatten(), np.roll(triangles, -1, axis=1).flatten()
    graph = sparse.csr_matrix((np.ones(len(i)), (i, j)), (len(first),) * 2)
    graph += graph.T
    graph = sparse.diags(1 / np.maximum(1, graph.sum(axis=1).A1)) @ graph
    w = influences[first]
    # The sparse boot topology needs far less diffusion than the dense pelt.
    height = vertices[first, 1]
    passes = np.interp(height, [8, 19, 65, 78, 129, 143, 170, 182], [1, 4, 6, 14, 11, 32, 28, 10])
    if passes_by_height is not None:
        passes = passes_by_height(height)
    for step in range(int(np.ceil(max(passes)))):
        w += (graph @ w - w) * (0.45 * (step < passes))[:, None]
    w = w[remap.ravel()]
    ids = np.argsort(-w, axis=1, kind='stable')[:, :4]
    weights = np.take_along_axis(w, ids, axis=1)
    weights /= np.sum(weights, axis=1, keepdims=True)
    assert np.isfinite(weights).all()
    return ids.astype('u1'), weights.astype('<f4')


def write_skin(dest, data, textures, pivots, parents, shapes, name="Rostam", armor="Babr-e Bayan", joint_extras=None):
    doc = gl.GLTF2(asset=gl.Asset(generator=f"Da'va | {name}"))
    blob = bytearray()

    def view(content):
        blob.extend(bytes(-len(blob) % 4))
        index = len(doc.bufferViews)
        doc.bufferViews.append(gl.BufferView(buffer=0, byteOffset=len(blob),
                                             byteLength=len(content)))
        blob.extend(content)
        return index

    def attribute(values, kind, bounds=False):
        index = len(doc.accessors)
        types = {'f': gl.FLOAT, 'I': gl.UNSIGNED_INT, 'B': gl.UNSIGNED_BYTE}
        doc.accessors.append(gl.Accessor(
            bufferView=view(values.tobytes()), count=len(values), type=kind,
            componentType=types[values.dtype.char],
            min=values.min(axis=0).tolist() if bounds else [],
            max=values.max(axis=0).tolist() if bounds else []))
        return index

    pos, normals, uv, faces, ids, weights = data
    primitive = gl.Primitive(attributes=gl.Attributes(
        POSITION=attribute(pos.astype('<f4'), 'VEC3', True),
        NORMAL=attribute(normals.astype('<f4'), 'VEC3'),
        TEXCOORD_0=attribute(uv.astype('<f4'), 'VEC2'),
        JOINTS_0=attribute(ids, 'VEC4'),
        WEIGHTS_0=attribute(weights, 'VEC4')),
        material=0, indices=attribute(faces.astype('<u4').ravel(), 'SCALAR'))
    for offset in shapes.values():
        primitive.targets.append(gl.Attributes(
            POSITION=attribute(offset.astype('<f4'), 'VEC3', True)))
    doc.meshes.append(gl.Mesh(name=name, primitives=[primitive],
                               weights=[0.] * len(shapes),
                               extras={'targetNames': list(shapes)}))

    # Hierarchical bind pose, with the origin at floor level, facing +Z.
    joints = list(pivots)
    bind = np.repeat(np.eye(4, dtype='<f4')[None, ...], len(joints), axis=0)
    for i, name in enumerate(joints):
        center = np.asarray(pivots[name])
        parent = parents.get(name)
        delta = center - pivots[parent] if parent else center
        children = [j for j, n in enumerate(joints) if parents.get(n) == name]
        doc.nodes.append(gl.Node(name=name, translation=delta.tolist(), children=children,
                                 extras=(joint_extras or {}).get(name, {})))
        bind[i, 3, :3] = -center  # glTF stores each matrix column first
    doc.skins.append(gl.Skin(skeleton=0, joints=list(range(len(joints))),
                             inverseBindMatrices=attribute(bind, 'MAT4')))
    doc.nodes.append(gl.Node(name=doc.meshes[0].name, mesh=0, skin=0))
    doc.scenes.append(gl.Scene(nodes=[0, len(joints)]))
    doc.scene = 0
    for tex in textures:
        doc.images.append(gl.Image(bufferView=view(tex.read_bytes()), mimeType='image/webp'))
        doc.textures.append(gl.Texture(extensions={'EXT_texture_webp': {'source': len(doc.images) - 1}}))
    doc.extensionsUsed = doc.extensionsRequired = ['EXT_texture_webp']
    pbr = gl.PbrMetallicRoughness(baseColorTexture=gl.TextureInfo(index=0),
                                   metallicFactor=0, roughnessFactor=0.84)
    material = gl.Material(name=armor, pbrMetallicRoughness=pbr)
    if len(textures) > 1:
        material.normalTexture = gl.NormalMaterialTexture(index=1, scale=0.72)
    if len(textures) > 2:
        pbr.metallicRoughnessTexture = gl.TextureInfo(index=2)
        pbr.metallicFactor, pbr.roughnessFactor = 0.62, 1.0
    doc.materials.append(material)
    doc.buffers = [gl.Buffer(byteLength=len(blob))]
    doc.set_binary_blob(bytes(blob))
    doc.save_binary(dest)


def read_scan(path, folder):
    model = gl.GLTF2.load(path)
    blob = model.binary_blob()
    prim, = model.meshes[0].primitives

    def accessor(i, n=3):
        a = model.accessors[i]
        view = model.bufferViews[a.bufferView]
        kind = {gl.FLOAT: '<f4', gl.UNSIGNED_INT: '<u4'}[a.componentType]
        return np.frombuffer(blob, dtype=kind, count=a.count * n,
                             offset=(view.byteOffset or 0) + (a.byteOffset or 0)).reshape(-1, n)

    def rotate(v):
        return np.stack((-v[:, 2], v[:, 1], v[:, 0]), axis=1).astype(float)

    attr = prim.attributes
    pos = rotate(accessor(attr.POSITION))
    pos -= (pos.min(0) + pos.max(0)) / 2
    pos *= 216.0 / np.ptp(pos[:, 1])
    pos[:, 1] += 108
    normals = rotate(accessor(attr.NORMAL))
    uv = accessor(attr.TEXCOORD_0, 2)
    faces = accessor(prim.indices, 1).reshape(-1, 3)
    textures = []
    # Keep the color atlas at full resolution. Most of the metal/roughness
    # signal is quite broad, and the skin and coat need finer normal detail.
    for i, edge, quality in [(0, 4096, 88), (2, 2048, 86), (1, 1024, 87)]:
        image = model.images[model.textures[i].source]
        view = model.bufferViews[image.bufferView]
        start = view.byteOffset or 0
        tex = folder / f'channel-{i}.webp'
        subprocess.run(['magick', '-', '-resize', str(edge), '-strip', '-sampling-factor',
                        '4:4:4', '-quality', str(quality), str(tex)], check=True,
                       input=blob[start:start + view.byteLength])
        textures.append(tex)
    return pos, normals, uv, faces, textures


def rig(pos):
    x, y, z = pos.T
    ax = abs(x)
    # Model-specific landmarks in cm measured on the neutral scan.
    joints, parents, channels = {}, {}, []

    def add(name, parent, pivot, influence):
        joints[name] = np.array(pivot, float)
        parents[name] = parent
        channels.append(influence)

    # Keep the brass medallions and belt on the torso. Distinguish the
    # hanging mantle on the back from the cuffs lying in front of it.
    line = np.interp(y, [86, 107, 122, 136, 145, 154, 164, 175],
                     [44, 41, 36, 35, 32, 30, 32, 39])
    width = np.interp(y, [125, 137, 146, 161], [2., 7., 8., 13.])
    arm = (smooth(line - width, line + width, ax) * smooth(89, 92, y) *
           smooth(169, 150, y) * smooth(-21, -10, z + (ax - 31) * .32))
    leg = smooth(120, 88, y) * (1 - arm)
    # Keep the two embroidered tabs centred between the thighs.
    panel = (smooth(31, 13, ax) * smooth(11, 24, z) * smooth(66, 75, y + 1.4 * np.clip(z - 22, 0, 4)))
    head = smooth(162, 191, y) * smooth(35, 14, ax)
    chin = smooth(8, 14, z) * smooth(13, 8, ax) * smooth(173, 179, y)
    head = np.maximum(head, chin)
    upper = 1 - leg - arm
    waist = smooth(147, 118, y)
    add('Pelvis', None, [0, 112, -3], upper * waist)
    add('Spine', 'Pelvis', [0, 112, -3], upper * (1 - waist) * (1 - head))
    add('Head', 'Spine', [0, 194, 0], upper * head)
    add('Drape', 'Pelvis', [0, 112, -3], leg * panel)

    def hinge(d, margin, center):
        # Mid-rotation helper preserves the volume of a deeply flexed joint.
        a = smooth(-margin, center, d)
        b = smooth(-center, margin, d)
        return 1 - a, a - b, b

    for s, side in ((-1, 'R'), (1, 'L')):
        shoulder = [s * 32, 162, -4]
        elbow = [s * 47, 136, 1.2]
        wrist = [s * 57, 109, 19]
        side_arm = arm * (s * x > 0)
        d = (ax - 47) * .41 - (y - 136) * .86 + (z - 1.2) * .31
        a, mid, b = hinge(d, 11, 1.6)
        hand = smooth(-1.6, 4.8, .15 * (ax - 57) - .9 * (y - 109) + .44 * (z - 19))
        add('Arm' + side, 'Spine', shoulder, side_arm * a)
        add('Elbow' + side, 'Arm' + side, elbow, side_arm * mid)
        add('Forearm' + side, 'Elbow' + side, elbow, side_arm * b * (1 - hand))
        add('Hand' + side, 'Forearm' + side, wrist, side_arm * b * hand)
        # Shift the seam away from the crotch only on the pelt.
        thigh = leg * (1 - panel) * smooth(-22, 22, s * x / np.maximum(.08, smooth(60, 78, y)))
        knee = [s * 22, 60, .8]
        a, mid, b = hinge(60 - y, 12, 2)
        coat = smooth(61, 88, y)
        add('Skirt' + side, 'Pelvis', [s * 14, 112, -3], thigh * a * coat)
        shoe = smooth(20, 8, y)
        add('Thigh' + side, 'Pelvis', [s * 14, 112, -3], thigh * a * (1 - coat))
        add('Knee' + side, 'Thigh' + side, knee, thigh * mid)
        add('Shin' + side, 'Knee' + side, knee, thigh * b * (1 - shoe))
        add('Foot' + side, 'Shin' + side, [s * 29.5, 9.9, .3], thigh * b * shoe)

    weights = np.stack(channels, axis=1)
    assert np.allclose(weights.sum(axis=1), 1)
    return joints, parents, weights


def expression(pos):
    x, y, z = pos.T
    jaw, blink = np.zeros_like(pos), np.zeros_like(pos)
    # Speech moves the lip, the chin and the attached beard, not the hood.
    lower = smooth(189.7, 188.15, y) * smooth(176, 183, y) * smooth(11, 5, abs(x))
    jaw[:, 1] = -1.15 * lower * smooth(6, 15, z)
    jaw[:, 2] = -.5 * lower * smooth(6, 15, z)
    lid = (smooth(3.2, 1.6, abs(abs(x) - 3.73)) * smooth(3., 1., abs(y - 197.2))
           * smooth(9, 13, z) * smooth(19, 17, z))
    blink[:, 1] = lid * (196.99 - y)
    return {'Jaw': jaw, 'Blink': blink}


def bake(name, armor, rig, expression, passes_by_height=None, joint_extras=None):
    parser = argparse.ArgumentParser(description=f"Skin the {name} model for combat")
    parser.add_argument('scan', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--gltfpack', default='gltfpack')
    parser.add_argument('--ratio', type=float, default=.54)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        pos, normal, uv, faces, textures = read_scan(args.scan, folder)
        joints, parents, w = rig(pos)
        ids, weights = relax(pos, faces, w, passes_by_height)
        data = (pos, normal, uv, faces, ids, weights)
        skin = folder / 'skin.glb'
        write_skin(skin, data, textures, joints, parents, expression(pos), name, armor, joint_extras)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run([args.gltfpack, '-i', str(skin), '-o', str(args.output),
                        '-kn', '-ke', '-cc', '-ce', 'ext', '-vpf', '-vp', '16',
                        '-vt', '15', '-si', str(args.ratio), '-se', '0.003', '-sp'], check=True)


if __name__ == '__main__':
    bake("Rostam", "Babr-e Bayan", rig, expression)
