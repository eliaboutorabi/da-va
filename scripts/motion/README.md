# Rostam’s motion capture

The [Open Motion Project](https://accad.osu.edu/research/motion-lab/mocap-system-and-data) by ACCAD/The Ohio State University published these [Male 2 recordings](https://accad.osu.edu/sites/accad.osu.edu/files/Male2_bvh.zip) under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The static game ships [the credit and adaptation notice](../../static/motion.txt).

To rebuild the data, download the linked archive and run these commands from the repository root with Node 24 and `unzip`.

```sh
node scripts/motion/bake.ts /path/to/Male2_bvh.zip
npx tsc --noEmit -p scripts/motion/tsconfig.json
npx vitest run --project server src/lib/render/{capture,stance,striking,footwork}.spec.ts
```

The [take list](../../src/lib/render/takes.ts) uses inclusive frame indices starting at zero. Each take runs at 30 Hz. The bake maps the performer’s forward direction to local +X, swaps left and right for opposite stances and rebuilds shoulder and wrist targets from joint directions using Rostam’s segment lengths. We keep relative hip height, shoulder orientation and elbow bend. The two kick takes also store the striking ankle’s displacement and the direction of the bent knee. Their headings are aligned to the arena before mirroring. The fighter’s world position and supporting foot stay under combat control.

The [sampler](../../src/lib/render/capture.ts) interpolates between samples on the game clock. Each strike maps preparation, contact and recovery separately. Changing the simulation’s startup duration still places the contact frame on the first active tick. The fighter’s existing constraints take priority at the opponent’s actual height and around the lion skin. The recordings lack independent finger motion, so the articulated hands still close and relax with the action.

For a side-by-side test, start the dev server and open [practice](http://localhost:5173/?fighter=rostam&practice=1) and [the previous motion](http://localhost:5173/?fighter=rostam&practice=1&motion=classic). The same switch works in the [3D gallery](http://localhost:5173/rostam/?motion=classic).
