# Fighter hands

Miodrag Sejic (DigitalN8m4r3) created the hand model for Godot XR Tools using MakeHuman Community Edition and Blender. The right hand used here comes from [Godot XR Tools at revision 6fc5361](https://github.com/GodotVR/godot-xr-tools/tree/6fc5361db295c12b5e51ee5b9fee09751a4458e7/addons/godot-xr-tools/hands). The original [CC0 dedication](./LICENSE.txt), [author’s notes](./About.txt) and [weighted hand](./hand_r.gltf) are included.

Run `node scripts/hands/bake.ts` with Node 24 and the project's npm dependencies to rebuild `src/lib/render/hand.bin` offline. Run `npx tsc -p scripts/hands --noEmit` to check the baker.

The baker welds the UV seams, aims the fingers and thumb, applies the source skin weights and fits a separate grip to Kaveh's hammer. The game blends a fist, a partial curl and a spread hand on the GPU. Both fighters share a single embedded asset. The glTF and the baker stay out of the browser build.
