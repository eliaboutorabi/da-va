# Human movement

The game shares two sets of recorded joint targets across five [movement templates](../../src/lib/render/movement.ts). Each character has independent playback, hand constraints and timing. An armed hand can follow the prop while the rest of the body uses the recording. The creatures keep their own rigs.

| Template | Fighters                         | Movement                                                        |
| -------- | -------------------------------- | --------------------------------------------------------------- |
| Power    | Rostam, Kaveh                    | Wide stance and forceful extensions                             |
| Upright  | Zahak, Ibn Sina, Jamshid, Barbad | Smaller rotations and room for props                            |
| Agile    | Gordafarid, Rudabeh              | Narrow steps, quick checks and a relaxed lead hand              |
| Flowing  | Anahita, Sudabeh                 | Slower weight transfers and longer wrist arcs                   |
| Compact  | Fatemeh Khanum                   | Shorter reach, restrained sway and a free hand opposite the cup |

## Sources and rebuild

The [Open Motion Project](https://accad.osu.edu/research/motion-lab/mocap-system-and-data) at ACCAD/The Ohio State University published the [Male 2](https://accad.osu.edu/sites/accad.osu.edu/files/Male2_bvh.zip) and [Female 1](https://accad.osu.edu/sites/accad.osu.edu/files/Female1_bvh.zip) archives under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The second library mixes Female 1 steps and sway with [CMU subject 144](https://mocap.cs.cmu.edu/search.php?subjectnumber=144) martial arts takes, using [Bruce Hahne’s BVH conversion](https://github.com/una-dinosauria/cmu-mocap/blob/09a07f54f3bbb58797325f009282d0b2048a2871/READMEFIRST.txt). See the [credits shipped with the game](../../static/motion.txt) for attribution.

From the repository root, with Node 24, curl and unzip installed, run the following commands. The raw files remain in a temporary directory.

```sh
work=$(mktemp -d)
accad=https://accad.osu.edu/sites/accad.osu.edu/files
cmu=https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/09a07f54f3bbb58797325f009282d0b2048a2871/data/144
curl -fL "$accad/Male2_bvh.zip" -o "$work/Male2_bvh.zip"
curl -fL "$accad/Female1_bvh.zip" -o "$work/Female1_bvh.zip"
mkdir "$work/144"
for take in 05 06 07 11 13 20; do
  curl -fL "$cmu/144_$take.bvh" -o "$work/144/144_$take.bvh"
done
node scripts/motion/bake.ts "$work/Male2_bvh.zip"
node scripts/motion/bake.ts "$work/Female1_bvh.zip" "$work/144"
npx tsc --noEmit -p scripts/motion/tsconfig.json
npx vitest run --project server src/lib/render/{capture,movement,stance,striking,footwork,pleats}.spec.ts
```

## Retargeting and playback

The [take list](../../src/lib/render/takes.ts) uses inclusive indices starting at zero, at 30 Hz. The CMU conversion skips a calibration pose and samples every fourth frame. The bake aligns forward with local +X, swaps limbs for mirrored stances and reconstructs shoulder and wrist targets from segment directions. It also stores lateral balance on the travelling takes and the ankle displacement and bent knee direction on kicks.

The [sampler](../../src/lib/render/capture.ts) interpolates on the pose clock and maps preparation, contact and recovery separately. The new guard uses critically damped tracking for weight shifts, followed by the shoulders and hands. A repeated clock sample freezes that movement. Attacks bypass this smoothing so the first active frame still lands on time. The arena controls foot planting and root travel. Fingers, signature techniques and the final contact arcs still use the game rig.

Open [Gordafarid in practice](http://localhost:5173/?fighter=gordafarid&practice=1) and [the same fighter with the previous rig](http://localhost:5173/?fighter=gordafarid&practice=1&motion=classic). Change the fighter parameter to compare another character.
