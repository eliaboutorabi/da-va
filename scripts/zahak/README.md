# Zahak, the Serpent King

[Inspect Zahak](https://eliaboutorabi.github.io/da-va/zahak/), [compare his armor with the reference](https://eliaboutorabi.github.io/da-va/zahak/?pose=rest&reference=1), or [follow the striking viper](https://eliaboutorabi.github.io/da-va/zahak/?pose=special&view=viper). The game loads the new assets for Zahak on either side. Use `?zahak=classic` to play with his original model. The Rostam and Zahak switches work independently.

## Art and motion

The [character sheet](../../docs/concepts/fighters/zahak.png) and [portrait](../../static/art/zahak-ii.webp) guided the [body reference](../../static/art/zahak-study.webp). We reconstructed the body and a single viper head in separate Tripo H3.5 runs. Both used detailed geometry, detailed textures and PBR shading. The back and occluded surfaces were inferred. The game uses no generation services at runtime.

- The [shared rig](../../src/lib/render/fitted.ts) maps the existing fight poses to 22 joints in centimetres. The [body bake](skin.py) fits the fists, elbow folds, scale skirt, sash and boot pivots. The runtime replaces the scanned fists with [articulated hands](../hands/README.md). Wide stances can stretch the joined mail underneath the skirt.
- The eyes and mouth use jaw and blink shapes with registered portrait detail. The 44 cm high portrait is centered at Y = 190 cm. The hand atlas uses 22 cm square views of the back, palm, thumb and knuckles. The projection compensates for the 8.5% increase in hand size.
- Both [vipers](../../src/lib/render/vipers.ts) share a [jaw mesh](viper.py). Each has its own jaw closure, target and animated neck. The mouth closes on contact. The arc takes the wrist position into account during recovery.
- The [velvet cape](../../src/lib/render/royalCape.ts) responds to velocity, elbow position, casting, turns and falls. It uses an animated surface and contact constraints. Certain extreme poses may still intersect.

## Rebuilding the assets

The packed files under [static/models](../../static/models) are ready for the static build. To regenerate them, use the [same tool versions as Rostam](../rostam/README.md) and the original single-view exports. They are stored outside the web build. New generations require recalibrating the landmarks.

| Input                  | Face limit | SHA-256                                                            |
| ---------------------- | ---------: | ------------------------------------------------------------------ |
| zahak-tripo-source.glb |     240000 | `9fcf6730f87d512f0a408f7c8bfb96f1bd3dfb594ed64cefd3e76b8ff2dc7d07` |
| viper-tripo-source.glb |      58000 | `4912d104fdbea68085f995d9a519d51532eaa3891c600b08caeab137b13094ad` |

```sh
"$work/python/bin/python" scripts/zahak/skin.py /path/to/zahak-tripo-source.glb \
  "$work/zahak.glb" --gltfpack "$work/node_modules/.bin/gltfpack"
"$work/python/bin/python" scripts/zahak/viper.py /path/to/viper-tripo-source.glb \
  "$work/zahak-viper.glb" --gltfpack "$work/node_modules/.bin/gltfpack"
```

Compare these with the two runtime GLBs before replacing them. The individual GLBs omit the live cape, serpent motion, weapon and close-up texture projections. Check the assembled fighter in the viewer. Run `npx vitest run --project server src/lib/render` and `npx playwright test src/routes/zahak/` for the rig and viewer tests.
