# Rostam from the concept art

Use the [3D viewer](https://eliaboutorabi.github.io/da-va/rostam/) to rotate Rostam, zoom in and compare the two models in guard, punch, kick and mace poses. Select [standing with the reference](https://eliaboutorabi.github.io/da-va/rostam/?pose=rest&reference=1) to check the proportions. The neutral pose belongs to the imported mesh. The game loads that mesh only for matches with Rostam. Add `?rostam=classic` at the game root to play with the original model.

## Source and build

The [portrait](../../static/art/rostam-ii.webp) and [design sheet](../../docs/concepts/fighters/rostam.png) informed the [isolated full-body reference](../../static/art/rostam-study.webp). A single image went into each of two textured reconstructions, Hunyuan3D 3.6 and Tripo H3.5. The selected mesh is Tripo's detailed geometry and texture output with PBR enabled and a 240,000 face limit. The back and occluded surfaces are inferred.

The static build uses the committed runtime files in [static/models](../../static/models). Reprocessing the original Tripo export is optional. It is stored separately from the site as `rostam-tripo-source.glb` with SHA-256 `2a8056cde06600af78d41f4176b41127dcc1a1f3d86580d8d5efcdac77ac1364`. A fresh generation will have different geometry and needs its own landmark calibration. No credentials are required to run the game or the local bake.

With Python 3.12, ImageMagick 7 with WebP support and npm, run from the project root, replacing the source path with the location of that export.

```sh
work=$(mktemp -d)
python3.12 -m venv "$work/python"
"$work/python/bin/pip" install numpy==2.5.5 scipy==1.18.1 pygltflib==1.16.5
npm install --prefix "$work" gltfpack@1.3.0
"$work/python/bin/python" scripts/rostam/skin.py /path/to/rostam-tripo-source.glb \
  "$work/rostam.glb" --gltfpack "$work/node_modules/.bin/gltfpack"
```

Inspect the candidate before replacing the game asset. The source faces +X. The bake rotates it to +Z, sets the soles at zero, and measures 216 cm to the ears of the pelt. The file uses centimetres to match the motion solver. Import with scale 0.01 in a metre-based editor. The runtime GLB requires Meshopt compression and WebP support.

## Motion and detail

- The skin has 22 joints. Bone weights are diffused over welded mesh edges, normalized and reduced to four influences per vertex. Separate elbow and knee joints interpolate the two neighbouring rotations. Two coat joints follow thigh swing and the embroidered centre follows its own pivot.
- [The renderer shared with Zahak](../../src/lib/render/fitted.ts) uses the existing two-bone solver. Jaw and blink morphs follow the same voice and impact timing as the other fighters. Combat motion is computed in the game. The GLB does not include prerecorded animation clips.
- The GLB has color, normal and metallic/roughness maps. The game's material adds the face and fist WebPs in bind space. The portrait corresponds to a front orthographic window 44 cm tall centred at Y = 190 cm. The four hand quadrants show the back, palm, thumb and knuckles in 22 cm windows. These maps were detailed from orthographic renders of the same geometry. Standalone GLB viewers show the base atlas.
- The hands are fixed fists. The rig changes wrist orientation for the mace. The pelt and coat use skin weights and can still fold or stretch at extreme angles.

Run `npx vitest run --project server src/lib/render/rostam.spec.ts` to exercise the packed skin and `npx playwright test src/routes/rostam/` for the interactive comparison.
