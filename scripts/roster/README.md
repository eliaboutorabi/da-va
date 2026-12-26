# The playable roster

Open the [3D studio](https://eliaboutorabi.github.io/da-va/gordafarid/) and pick a fighter in the portrait strip. Drag to orbit or use the face, hand and back cameras. Change fighter to keep the current pose and camera. The two buttons at the top switch between the fitted body and the original procedural body. The reference button shows the reconstruction study. Returning to the game selects the fighter for player one.

- [Gordafarid with her reference](https://eliaboutorabi.github.io/da-va/gordafarid/?pose=rest&reference=1)
- [Jamshid's cloak](https://eliaboutorabi.github.io/da-va/jamshid/?view=back)
- [Fatemeh Khanum's fan](https://eliaboutorabi.github.io/da-va/fatemeh-khanum/?pose=weapon&view=hand)
- [Rudabeh's braid](https://eliaboutorabi.github.io/da-va/rudabeh/?view=back)

A match loads the selected models once per distinct fighter. If one fails to load, that fighter can still play with the original body. To force this for a single fighter, use a query like [`?fighter=kaveh&kaveh=classic`](https://eliaboutorabi.github.io/da-va/?fighter=kaveh&kaveh=classic).

## Assets and fitting

The static game runs entirely from the committed [models](../../static/models) and [art](../../static/art). The 14 fighters following [Rostam](../rostam/README.md) and [Zahak](../zahak/README.md) use individual Tripo H3.5 reconstructions from front studies. Unseen details on the sides and back are inferred. The larger original GLBs are separate production files. [Source checksums](sources.sha256) identify the exact geometry expected by this script.

To fit a source file, set up the Python environment, ImageMagick and gltfpack from the [Rostam instructions](../rostam/README.md). From the repository root, use the same temporary directory in the shell.

```sh
"$work/python/bin/python" scripts/roster/skin.py --fighter gordafarid \
  /path/to/gordafarid.glb "$work/gordafarid.glb" \
  --gltfpack "$work/node_modules/.bin/gltfpack"
```

Before replacing the game GLB, check the neutral mesh, facial registration and both hand grips. A new reconstruction needs new measurements in `FITS` and `FEATURES`. Fitting scales the body by eye height, adjusts hand volume from the cuff, records the grip offset on each hand and supplies jaw and blink morphs. The skeleton has 22 main joints. Fatemeh Khanum has 16 extra joints for the folds of her skirt.

The [runtime](../../src/lib/render/fitted.ts) solves limb rotations from the animated targets in centimetres. Scale is applied separately for each fighter. The portrait WebP contains colour and a front depth map in its alpha channel. [Registration](../../src/lib/render/likeness.ts) uses the neutral mesh position so the detail follows expressions and fades into the body texture toward the sides. The game supplies the portrait, props, cloth and movement at runtime. A standalone GLB viewer shows only the underlying textured skin.

Run `npx vitest run --project server src/lib/render/collection.spec.ts` for the packed skins and `npx playwright test src/routes/atelier.e2e.ts` for the studio. Inspect both sides of the guard, crouch, kick and weapon poses in motion for cloth and limb intersections.
