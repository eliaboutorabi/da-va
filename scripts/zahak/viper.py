"""Bake the paired serpents' shared head, with one jaw closure target."""
import argparse
from pathlib import Path
import subprocess
import sys
import tempfile

import numpy as np
import pygltflib as gl

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from rostam.skin import read_scan, smooth


def prepare(pos, normal, uv, faces):
    # The scan looks to screen right. Centre in centimetres around the
    # hinge, keeping a few rings of the original throat behind the jaw.
    pos -= (pos.max(0) + pos.min(0)) / 2
    pos *= 44 / np.ptp(pos[:, 0])
    pos += [-1, 1, 0]
    # Find the head's axes from the sagittal plane through the eyes
    # and fangs. Its neck and the truncated circular base are off-axis.
    side = np.array([-.205, .27, 1.])
    side /= np.linalg.norm(side)
    forward = np.cross([0, 1, 0], side)
    forward /= np.linalg.norm(forward)
    axes = np.stack([forward, np.cross(side, forward), side])
    pos, normal = pos @ axes.T, normal @ axes.T
    x, y, z = pos.T
    faces = faces[(x[faces] > -8).all(1)]
    keep, remap = np.unique(faces, return_inverse=True)
    pos, normal, uv = pos[keep], normal[keep], uv[keep]
    x, y, z = pos.T
    # Tuck the cut edge just inside the animated tube.
    y -= np.interp(x, [-8, -5, -1, 5], [2.3, 3.65, 4.2, 4.2])
    z -= np.interp(x, [-8, -5, -1, 5], [1.9, 1.5, .65, .08])
    radius = np.hypot(y, z)
    taper = smooth(-1, -5.2, x)
    r = np.interp(x, [-8, -6, -5.2, -2], [5.35, 6.9, 7.3, 7.7])
    pos[:, 1:] *= (1 + taper * (r / np.maximum(radius, 1) - 1))[:, None]
    # Keep both long fangs and the upper lip rigid as the jaw rises.
    jaw = smooth(-1, 5, x) * smooth(-.22 * x - 1, -2 - .4 * x, y) * smooth(14.5, 13.6, x)
    delta = np.zeros_like(pos)
    a = .6 * jaw
    delta[:, 0] = (x - 2) * (np.cos(a) - 1) - (y + 2) * np.sin(a)
    delta[:, 1] = (x - 2) * np.sin(a) + (y + 2) * (np.cos(a) - 1)
    return pos, normal, uv, remap.reshape(-1, 3), delta


def write(path, pos, normal, uv, faces, delta, textures):
    doc = gl.GLTF2(asset=gl.Asset(generator="Da'va | Zahak"))
    blob = bytearray()

    def view(data):
        blob.extend(bytes(-len(blob) % 4))
        doc.bufferViews.append(gl.BufferView(buffer=0, byteOffset=len(blob), byteLength=len(data)))
        blob.extend(data)
        return len(doc.bufferViews) - 1

    def attribute(array, kind='VEC3'):
        index = kind == 'SCALAR'
        data = array.astype('<u4' if index else '<f4')
        doc.accessors.append(gl.Accessor(
            bufferView=view(data.tobytes()), count=len(data), type=kind,
            componentType=gl.UNSIGNED_INT if index else gl.FLOAT,
            min=data.min(0).tolist() if kind == 'VEC3' else [],
            max=data.max(0).tolist() if kind == 'VEC3' else []))
        return len(doc.accessors) - 1

    shape = gl.Primitive(material=0, indices=attribute(faces.ravel(), 'SCALAR'),
                         attributes=gl.Attributes(POSITION=attribute(pos), NORMAL=attribute(normal),
                                                  TEXCOORD_0=attribute(uv, 'VEC2')),
                         targets=[gl.Attributes(POSITION=attribute(delta))])
    doc.meshes = [gl.Mesh(name='Viper', primitives=[shape], weights=[0.],
                          extras={'targetNames': ['Bite']})]
    doc.nodes = [gl.Node(name='Viper', mesh=0)]
    doc.scenes = [gl.Scene(nodes=[0])]
    doc.scene = 0
    doc.extensionsUsed = doc.extensionsRequired = ['EXT_texture_webp']
    for i, size in enumerate([1536, 768, 384]):
        data = subprocess.check_output(['magick', str(textures[i]), '-resize', str(size),
                                        '-strip', '-quality', '85', 'webp:-'])
        doc.images.append(gl.Image(bufferView=view(data), mimeType='image/webp'))
        doc.textures.append(gl.Texture(extensions={'EXT_texture_webp': {'source': i}}))
    pbr = gl.PbrMetallicRoughness(baseColorTexture=gl.TextureInfo(index=0),
                                  metallicRoughnessTexture=gl.TextureInfo(index=2),
                                  metallicFactor=.48, roughnessFactor=.94)
    doc.materials = [gl.Material(name='Obsidian', pbrMetallicRoughness=pbr,
                                 normalTexture=gl.NormalMaterialTexture(index=1, scale=.76))]
    doc.buffers = [gl.Buffer(byteLength=len(blob))]
    doc.set_binary_blob(bytes(blob))
    doc.save_binary(path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('scan', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--gltfpack', default='gltfpack')
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        pos, normal, uv, faces, textures = read_scan(args.scan, folder)
        head = folder / 'head.glb'
        write(head, *prepare(pos, normal, uv, faces), textures)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run([args.gltfpack, '-i', str(head), '-o', str(args.output),
                        '-kn', '-ke', '-cc', '-ce', 'ext', '-vpf', '-vp', '15',
                        '-vt', '14', '-si', '0.45', '-se', '0.004', '-sp'], check=True)


if __name__ == '__main__':
    main()
