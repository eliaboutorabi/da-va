"""Fit the individually reconstructed fighters to the game's 22-joint rig."""
from dataclasses import dataclass
from pathlib import Path
import argparse
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from rostam.skin import bake, smooth


@dataclass(frozen=True)
class Fit:
    # Measurements on a 216-unit front/side orthographic study, +Z forward.
    # The centre of the feet is the origin in Y. Each side uses mirrored X.
    eyes: float
    head_z: float
    hip_z: float
    shoulder: tuple
    elbow: tuple
    wrist: tuple
    knuckles: tuple
    knee: tuple
    ankle: tuple
    # X at which the upper arm departs from the body below the armpit.
    underarm: float
    fist: float
    # Height of the side panels above the floor.
    hem: float



FITS = {
    'gordafarid': Fit(194.3, 4, 5, (22,163,4), (37,138,7), (51,114,14),
                      (53,107,16), (22,59,7), (30,10,9), 17, 1.12, 68),
    'ibn-sina': Fit(197.6, 1, 0, (24,166,-1), (40,139,0), (51,120,13),
                    (52,113,17), (21,59,0), (26,10,-2), 20, 1.17, 67),
    'kaveh': Fit(202.3, -4, -2, (30,166,-5), (47,137,0), (57,118,8),
                 (58,109,12), (24,60,-1), (30,10,0), 26, 1.00, 74),
    'anahita': Fit(195.2, 1, 1, (20,163,0), (34,139,3), (45,123,10),
                   (47,116,12), (20,60,3), (24,10,4), 18, 1.13, 47),
    'div-e-sepid': Fit(187.7, 9, 1, (36,155,0), (54,128,-3), (59,108,4),
                       (59,97,11), (27,57,0), (34,10,-7), 31, .99, 67),
    'sudabeh': Fit(200, 2, 2, (21,167,-1), (37,142,3), (49,125,12),
                   (50,119,15), (22,61,1), (29,10,-1), 18, 1.13, 89),
    'jamshid': Fit(200.5, 0, -3, (27,166,-5), (42,139,1), (54,117,11),
                   (55,109,15), (20,59,-3), (25,10,-1), 22, 1.16, 76),
    'akvan': Fit(188.5, 0, 5, (28,155,1), (46,129,6), (58,105,16),
                 (59,97,20), (23,55,6), (32,10,5), 23, 1.01, 75),
    'barbad': Fit(191.8, 0, -1, (22,160,-3), (37,136,-1), (50,112,7),
                  (52,104,10), (20,57,0), (23,10,-3), 18, 1.21, 71),
    'fatemeh-khanum': Fit(193.5, 1, 0, (31,159,0), (46,136,-3), (64,112,7),
                          (66,104,11), (25,55,1), (30,10,-2), 32, 1.05, 59),
    'ezhdeha': Fit(196.1, 10, 10, (30,162,7), (48,135,4), (59,114,14),
                   (59,104,19), (25,58,6), (30,10,1), 24, 1.0, 84),
    'rudabeh': Fit(202, -3, 1, (20,166,-2), (37,141,5), (49,122,14),
                   (51,115,17), (20,60,2), (23,10,3), 18, 1.12, 74),
    'simurgh': Fit(194.2, 3, 1, (25,164,0), (42,136,0), (54,108,8),
                   (55,99,11), (23,56,-9), (29,10,-4), 20, 1.03, 87),
    'manticore': Fit(199, 7, 3, (31,163,0), (50,135,4), (61,111,16),
                     (61,101,20), (25,58,0), (35,10,-1), 26, 1.0, 76),
}


def along(point, a, b):
    axis = np.subtract(b, a)
    return np.dot(point - a, axis / np.linalg.norm(axis))


def hinge(t, width):
    # The middle driver bisects the two rotations on a flexed limb.
    a = smooth(-width, 1.8, t)
    b = smooth(-1.8, width, t)
    return (1 - a), (a - b), b


def rig(pos, fit, name):
    size = 192 / fit.eyes
    x, y, z = pos.T.copy()
    ax = np.abs(x)
    points = np.stack([ax, y, z], axis=1)
    joints, parents, weights = {}, {}, []

    def bind(joint, parent, pivot, weight):
        joints[joint] = np.array(pivot, dtype=float) * size
        parents[joint] = parent
        weights.append(weight)

    shoulder, elbow, wrist = fit.shoulder, fit.elbow, fit.wrist
    # Track the gap between sleeve and belt as it narrows up to the
    # armpit. Hair trailing behind the arms stays on the spine.
    sx, sy, sz = shoulder
    ex, ey, ez = elbow
    wx, wy, wz = wrist
    u = fit.underarm
    split = np.interp(y, [wy-18, wy, ey-6, ey+7, sy, sy+18],
                      [wx-9, wx-13, (ex+u)/2, u, sx-2, sx+9])
    spread = np.interp(y, [ey-8, ey+6, sy], [1.2, 4.4, 10])
    # The physician's flared cuffs and the div's large hands come very
    # close to the waist. Route the seam through the actual air gap.
    if name == 'ibn-sina':
        split = np.interp(y, [110, 120, 126, 134, 144, 166, 184], [38, 33, 27, 24, 21, 23, 32])
        spread = np.interp(y, [137, 143, 166], [1.7, 3.2, 11])
    elif name == 'div-e-sepid':
        split = np.interp(y, [80, 95, 112, 125, 134, 140, 155, 174], [45, 42, 39, 32, 32, 31, 33, 46])
        spread = np.interp(y, [129, 137, 155], [1.4, 2.8, 11])
    elif name == 'fatemeh-khanum':
        split = np.interp(y, [93, 104, 120, 130, 142, 160, 178], [60, 55, 44, 34, 31, 28, 40])
        spread = np.interp(y, [130, 143, 157], [1.2, 6, 12])
    arm = (smooth(split-spread, split+spread, ax) *
           smooth(fit.knuckles[1]-14, fit.knuckles[1]-10, y) *
           smooth(sy+14, sy-8, y))
    if name in ('gordafarid', 'anahita', 'sudabeh', 'rudabeh', 'barbad', 'ibn-sina'):
        arm *= smooth(sz-14, sz-8, z + .36 * (ax-sx))
    core = 1 - arm
    # The study is measured before applying the skinned character's world
    # stature. Place hips at the same height as the IK targets in bind pose.
    hips = [0, 112/size, fit.hip_z]
    legs = core * smooth(hips[1]+10, hips[1]-22, y)
    torso = core - legs
    neck = smooth(fit.eyes-28, fit.eyes-6, y) * smooth(sx+6, sx-10, ax)
    jaw = smooth(4, 11, z-fit.head_z) * smooth(14, 8, ax) * smooth(fit.eyes-20, fit.eyes-12, y)
    head = np.maximum(neck, jaw)
    waist = smooth(hips[1]+34, hips[1]+4, y)
    # Separate cloth reaching below the waist from the fronts of the thighs.
    panel = smooth(20, 8, ax) * smooth(fit.hem-8, fit.hem+3, y) * smooth(9, 17, abs(z-fit.hip_z))
    if name in ('manticore', 'akvan', 'ezhdeha', 'simurgh', 'gordafarid'):
        # The centre tab ends in a point below the main skirt. Keep both
        # surfaces of the tab on the same joint, including the tip.
        panel = np.maximum(panel, smooth(17, 9, ax) * smooth(6, 14, abs(z-fit.hip_z)) *
                           smooth(43, 53, y))
    if name == 'fatemeh-khanum':
        radius = np.hypot(x*.78, z)
        # Keep the hollow pleated shell separate from the pantaloons.
        # At the hem the two surfaces are only a few units apart.
        pleats = smooth(35, 40, radius + smooth(72, 116, y)*6) * smooth(50, 57, y) * smooth(119,106,y)*core
        legs *= 1-pleats
        torso *= 1-pleats
        panel = smooth(13, 0, ax) * smooth(63,86,y)
        pleats = np.where(core > 0, pleats * core, 0)
    if name == 'anahita':
        panel = np.maximum(panel, smooth(-9, -19, z) * smooth(28, 39, y))
    bind('Pelvis', None, hips, torso * waist)
    bind('Spine', 'Pelvis', hips, torso * (1-waist) * (1-head))
    bind('Head', 'Spine', [0,fit.eyes,fit.head_z], torso * (1-waist) * head)
    bind('Drape', 'Pelvis', hips, legs * panel)
    upper, middle, lower = hinge(along(points, elbow, wrist), 11)
    dist = along(points, wrist, fit.knuckles)
    hand = smooth(-1.8, 3.5, dist)
    # Scale from the cuff to preserve the wrist seam. Counteract the
    # exaggerated taper of the reconstructed hands.
    enlarged = smooth(-3, 5, dist) * arm * (fit.fist-1)
    pos += (points - wrist) * np.stack([np.sign(x), np.ones(len(x)), np.ones(len(x))], axis=1) * enlarged[:,None]

    for s, side in ((-1,'R'), (1,'L')):
        def joint(bone, parent, pivot, weight):
            bind(bone+side, parent, np.multiply(pivot, [s,1,1]), weight)

        unit = arm * (s*x>0)
        joint('Arm', 'Spine', shoulder, unit * upper)
        joint('Elbow', 'Arm'+side, elbow, unit * middle)
        joint('Forearm', 'Elbow'+side, elbow, unit * lower * (1-hand))
        joint('Hand', 'Forearm'+side, wrist, unit * lower * hand)
        seam = np.maximum(1.2, 18 * smooth(fit.hem-5, fit.hem+12, y))
        side_leg = legs * (1-panel) * smooth(-seam, seam, s*x)
        hip = [14/size, hips[1], fit.hip_z]
        a, mid, b = hinge(fit.knee[1]-y, 12)
        coat = smooth(fit.hem-7, fit.hem+13, y)
        if name == 'anahita':
            # Long side trains should follow the thigh, not the shin.
            train = smooth(9, 18, np.hypot(ax-22, z-3)) * smooth(31, 43, y)
            a, mid, b = a+(1-a)*train, mid*(1-train), b*(1-train)
            coat = np.maximum(coat, train)
        shoe = smooth(20, 9, y)
        joint('Skirt', 'Pelvis', hip, side_leg*a*coat)
        joint('Thigh', 'Pelvis', hip, side_leg*a*(1-coat))
        joint('Knee', 'Thigh'+side, fit.knee, side_leg*mid)
        joint('Shin', 'Knee'+side, fit.knee, side_leg*b*(1-shoe))
        joint('Foot', 'Shin'+side, fit.ankle, side_leg*b*shoe)
    if name == 'fatemeh-khanum':
        # Interpolate across the two adjacent radial supports at every point,
        # including the seam down the back of the silk.
        sector = np.arctan2(.8*x, z) * 8 / np.pi
        for i in range(16):
            a = i*np.pi / 8
            pivot = [38*np.sin(a), 117, 30*np.cos(a)]
            w = np.maximum(0, 1-abs((sector-i+8)%16-8)) * pleats
            bind(f'Pleat{i}', 'Pelvis', pivot, w)
    pos *= size
    # Normalize the boot pivot to the common distance from the sole.
    for side in 'RL':
        joints['Foot'+side][1] = 9.9
    w = np.stack(weights, axis=1)
    assert np.allclose(w.sum(axis=1), 1) and np.isfinite(pos).all()
    return joints, parents, w


# X of centre, half eye spacing, eye depth and lip seam in normalized cm.
FEATURES = {
    'gordafarid': (.26,3.41,15.07,184.57), 'ibn-sina': (.85,3.32,11.76,185.3),
    'kaveh': (-.2,3.5,4.94,185.6), 'anahita': (-.39,3.15,10.82,185.3),
    'div-e-sepid': (0,4.1,25.68,185.18), 'sudabeh': (-.4,3.38,11.18,185),
    'jamshid': (0,3.37,10.53,184.35), 'akvan': (-.27,3.9,9.8,185.8),
    'barbad': (-.36,3.3,11,185.1), 'fatemeh-khanum': (.45,4.53,15.7,185.6),
    'ezhdeha': (0,4.9,22.5,182.3), 'rudabeh': (-.08,3.22,7.6,185.47),
    'simurgh': (-.15,3.96,10.8,189.5), 'manticore': (-.55,4.52,16.93,181.5),
}


def expression(pos, name):
    x, y, z = pos.T
    offset, width, depth, line = FEATURES[name]
    center = abs(x - offset)
    front = smooth(depth-4.8, depth-1.2, z)
    jaw, blink = np.zeros_like(pos), np.zeros_like(pos)
    lower = smooth(line+1, line-.7, y)*smooth(line-15, line-7, y)*smooth(width*3, width*1.4, center)*front
    if name == 'simurgh':
        lower *= smooth(12,16,z) * .42
    jaw[:,1] = -1.12 * lower
    jaw[:,2] = -.44 * lower
    lid = smooth(3, 1.45, abs(center-width))*smooth(2.4, .86, abs(y-192))*front
    blink[:,1] = lid * (191.8-y) * smooth(depth+4,depth+2,z)
    return {'Jaw': jaw, 'Blink': blink}


def passes(y):
    return np.interp(y, [8, 18, 46, 63, 83, 105, 131, 153, 173, 183],
                     [2, 5, 9, 32, 46, 15, 14, 36, 24, 6])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument('--fighter', required=True, choices=FITS)
    args, sys.argv[1:] = parser.parse_known_args()
    fit = FITS[args.fighter]
    # Centre of the clenched grip, relative to the wrist in bind space.
    grip = np.subtract(fit.knuckles, fit.wrist) * (192 / fit.eyes * fit.fist)
    extras = {'Hand'+side: {'grip': (grip * [s,1,1]).tolist()}
              for s, side in ((-1, 'R'), (1, 'L'))}
    bake(args.fighter, args.fighter + ' brocade',
         lambda pos: rig(pos, fit, args.fighter), lambda pos: expression(pos, args.fighter), passes, extras)
