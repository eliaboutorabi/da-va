# Fighter hands

Miodrag Sejic (DigitalN8m4r3) created the hand model for Godot XR Tools using MakeHuman Community Edition and Blender. The right hand used here comes from [Godot XR Tools at revision 6fc5361](https://github.com/GodotVR/godot-xr-tools/tree/6fc5361db295c12b5e51ee5b9fee09751a4458e7/addons/godot-xr-tools/hands). The original [CC0 dedication](./LICENSE.txt), [author’s notes](./About.txt) and [weighted hand](./hand_r.gltf) are included.

Run `node scripts/hands/bake.ts` with Node 24 and the project's npm dependencies to rebuild `src/lib/render/hand.bin` offline. Run `npx tsc -p scripts/hands --noEmit` to check the baker.

The baker welds UV seams and poses the weighted thumb and fingers. It exports nine shapes in a shared buffer with positions in 1/1024 cm. The renderer interpolates positions, normals and occlusion together. A fist opens through two intermediate curls, keeping the fingertips on their closing arcs. A cylindrical grip, spread palm, two-finger gesture, relaxed hand, claw and soft finger fan cover holds and character gestures. The glTF and the baker stay out of the browser build.

Each pose includes 15 joint centres in the same units. Each vertex carries up to four 8-bit joint indices and weights. [hand.ts](../../src/lib/render/hand.ts) blends the joint centres along with the shapes, then applies a skeleton in palm space. This lets each digit curl independently while the rings and talons follow the fingers. Run `npx vitest run --project server src/lib/render/{gesture,finger-motion,weapon-fit}.spec.ts` to check fingertip motion and grip alignment.

For the fitted fighters, [gesture.ts](../../src/lib/render/gesture.ts) trims the sculpted fingers from the shared body index once, then fits the new hands and cuffs to the wrist drivers. The grip centre in hand space is (0, −7, 3) cm. Mirror the lead hand across X before transforming the grip to body space. Width, length, palm thickness, roll, wrist flexion and resting curl are independent for each fighter. See [texture sources and prompts](./textures.md) for the two-sided hand maps.
