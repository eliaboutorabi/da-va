# Da’va · Legends of Persia

[Play in your browser](https://eliaboutorabi.github.io/da-va/) · [Concept board](docs/concepts/README.md) · [Modeling workflow](docs/modeling.md) · [Art sources and prompts](docs/game-art.md)

Fight on the terrace below Mount Damavand. Choose **Vs CPU** for a solo match at one of three difficulty levels, or **Local VS** to share a screen. The first player to win two 60-second rounds wins the duel.

![Rostam facing Zahak on Mount Damavand in the game](docs/screenshots/rostam-zahak.webp)

## Play

Press a button on each controller to connect it. On the selection screen use A and D for P1 and the arrow keys for the rival. On a controller use the D-pad to choose, LB for mode, RB to switch sides with one pad, Y for difficulty and A to start. The **Controls** panel includes a **Moves** tab for the selected pair. Some browsers need a click or a key press before audio starts.

| Action        | P1    | P2    | Xbox / PlayStation  |
| ------------- | ----- | ----- | ------------------- |
| Move          | A / D | ← / → | Left stick or D-pad |
| Jump / crouch | W / S | ↑ / ↓ | Up / down           |
| Punch         | F     | J     | X / □               |
| Kick          | G     | K     | A / ×               |
| Guard         | R     | I     | LB / L1             |
| Special       | H     | L     | Y / △               |
| Super         | T     | O     | RB / R1             |
| Pause         | Esc   | Esc   | Start / Options     |

Guard just before impact to parry. Crouch and guard to stop a sweep. Stand to block an overhead. After landing a punch, kick or parry, tap Special while the ring is visible for a timed follow-up. Hold toward your opponent for the second special. A full meter unlocks your super.

| Fighter    | Special     | Toward + Special | Super        |
| ---------- | ----------- | ---------------- | ------------ |
| Rostam     | Sun Guard   | Lion Rush        | Seven Trials |
| Zahak      | Fang Strike | Coil Snare       | Twin Eclipse |
| Gordafarid | Falcon Heel | Gate Sweep       | Skybreaker   |
| Ibn Sina   | Star Mirror | Violet Mist      | Vital Pulse  |

![Gordafarid using Falcon Heel against Ibn Sina](docs/screenshots/gordafarid-ibn-sina.webp)

## Develop

Use Node.js 24 and npm. Run the following commands from the project root.

```sh
npm ci
npm run dev
```

Checks and browser tests use Vitest and Playwright.

```sh
npm run check
npm run lint
npm run test:unit -- --run
npx playwright install chromium
npx playwright test
```

To reproduce the static site locally, run these commands and open the printed URL under `/da-va/`.

```sh
BASE_PATH=/da-va npm run build
BASE_PATH=/da-va npm run preview
```

[The Pages workflow](.github/workflows/pages.yml) checks types, lint and server tests on each push to main and publishes the static build with the repository’s Pages base path. Browser tests run locally.

## How it works

- [Combat](src/lib/game/combat.ts) runs at 60 ticks per second independently of the browser refresh rate. The [clock](src/lib/game/clock.ts) carries fractional time forward and limits catch-up, following the [fixed timestep pattern](https://new.gafferongames.com/post/fix_your_timestep/). A seeded [CPU](src/lib/game/cpu.ts) reacts to visible poses and emits the same actions as a player.
- [Input](src/lib/game/input.ts) combines two keyboard layouts, touch buttons for P1 and two standard controllers via the [Gamepad API](https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API). Losing a controller pauses the match.
- [Three.js fighters](src/lib/render/fighter.ts) share a two-segment inverse kinematics rig. [Geometry is combined](https://threejs.org/manual/pages/optimize-lots-of-objects.html) per moving part. The arena adjusts shadow cost and render resolution under sustained load. A separate canvas draws painted trails, impact bursts and traps.
- [Audio](src/lib/audio.ts) mixes two local instrumental tracks, 19 effects and eight English announcer cues. No runtime keys are required.

This prototype requires WebGL 2. Multiplayer is local. The models are procedural and some cloth or armor may intersect during moves. Controller tests simulate standard gamepads. Physical pads and lower-end hardware still need hands-on testing.
