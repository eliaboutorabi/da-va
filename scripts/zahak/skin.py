"""Bind the serpent king's human body to the shared fighting skeleton."""
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from rostam.skin import bake, smooth


def rig(pos):
    x, y, z = pos.T
    ax = abs(x)
    joints, parents, channels = {}, {}, []

    def add(name, parent, pivot, influence):
        joints[name] = np.array(pivot, float)
        parents[name] = parent
        channels.append(influence)

    # Follow the gap between vambrace and brigandine, graduating to
    # softer weights along the shoulder where the short mantle folds.
    line = np.interp(y, [89, 112, 130, 143, 153, 163, 175],
                     [41, 38, 28, 26, 27, 31, 38])
    width = np.interp(y, [122, 138, 147, 164], [3., 5., 7., 13.])
    arm = (smooth(line - width, line + width, ax) * smooth(89, 94, y) *
           smooth(175, 151, y) * smooth(-23, -10, z + (ax - 31) * .3))
    leg = smooth(126, 86, y) * (1 - arm)
    # The separate tail of the crimson sash hangs in front of the knees.
    panel = smooth(28, 9, ax) * smooth(11, 19, z) * smooth(39, 45, y)
    upper = 1 - leg - arm
    head = smooth(166, 189, y) * smooth(34, 16, ax)
    chin = smooth(6, 12, z) * smooth(13, 8, ax) * smooth(173, 179, y)
    head = np.maximum(head, chin)
    waist = smooth(147, 119, y)
    hip = [0, 112, -4]
    add('Pelvis', None, hip, upper * waist)
    add('Spine', 'Pelvis', hip, upper * (1 - waist) * (1 - head))
    add('Head', 'Spine', [0, 192, -1], upper * head)
    add('Drape', 'Pelvis', hip, leg * panel)

    def hinge(d, margin, center):
        a = smooth(-margin, center, d)
        b = smooth(-center, margin, d)
        return 1 - a, a - b, b

    for s, side in ((-1, 'R'), (1, 'L')):
        shoulder = [s * 28, 161, -4]
        elbow = [s * 43, 135, 1.8]
        wrist = [s * 53, 111, 11]
        side_arm = arm * (s * x > 0)
        d = (ax - 43) * .44 - (y - 135) * .85 + (z - 1.8) * .29
        a, mid, b = hinge(d, 10, 1.8)
        hand = smooth(-2.3, 4.5, .23 * (ax - 53) - .9 * (y - 111) + .35 * (z - 11))
        add('Arm' + side, 'Spine', shoulder, side_arm * a)
        add('Elbow' + side, 'Arm' + side, elbow, side_arm * mid)
        add('Forearm' + side, 'Elbow' + side, elbow, side_arm * b * (1 - hand))
        add('Hand' + side, 'Forearm' + side, wrist, side_arm * b * hand)
        seam = np.maximum(.05, smooth(53, 86, y))
        thigh = leg * (1 - panel) * smooth(-21, 21, s * x / seam)
        knee = [s * 22, 60, 0]
        a, mid, b = hinge(60 - y, 11, 2)
        coat = smooth(57, 89, y)
        shoe = smooth(20, 8, y)
        add('Skirt' + side, 'Pelvis', [s * 14, 112, -4], thigh * a * coat)
        add('Thigh' + side, 'Pelvis', [s * 14, 112, -4], thigh * a * (1 - coat))
        add('Knee' + side, 'Thigh' + side, knee, thigh * mid)
        add('Shin' + side, 'Knee' + side, knee, thigh * b * (1 - shoe))
        add('Foot' + side, 'Shin' + side, [s * 29, 9.16 if s < 0 else 9.96, -4.5], thigh * b * shoe)

    weights = np.stack(channels, axis=1)
    assert np.allclose(weights.sum(axis=1), 1)
    # The reconstruction shrank the fists relative to the vambraces.
    # Increase their volume from the cuff out, preserving the joint seam.
    for s in (-1, 1):
        mask = (x*s > 42) & (y < 116) & (y > 89)
        offset = pos[mask] - [s * 53, 111, 11]
        t = smooth(-2, 4, offset @ np.array([s * .05, -.934, .355]))
        pos[mask] += offset * (.085 * t[:, None])
    return joints, parents, weights


def expression(pos):
    x, y, z = pos.T
    jaw, blink = np.zeros_like(pos), np.zeros_like(pos)
    lower = smooth(188.35, 186.6, y) * smooth(176, 181, y) * smooth(10, 5, abs(x))
    jaw[:, 1] = -1.14 * lower * smooth(5, 12, z)
    jaw[:, 2] = -.45 * lower * smooth(5, 12, z)
    lid = (smooth(3.1, 1.6, abs(abs(x) - 3.57)) * smooth(3., 1., abs(y - 195.6))
           * smooth(7, 12, z) * smooth(17, 15, z))
    blink[:, 1] = lid * (195.34 - y)
    return {'Jaw': jaw, 'Blink': blink}


def passes(height):
    # The dense mail connects the upper thighs at its hem. Soften this
    # join for high kicks, leaving boot soles, cuff and fingers rigid.
    return np.interp(height, [8, 19, 48, 64, 78, 95, 107, 124, 145, 170, 182],
                     [1, 4, 8, 44, 66, 30, 12, 15, 40, 28, 10])


if __name__ == '__main__':
    bake("Zahak", "Serpent King", rig, expression, passes)
