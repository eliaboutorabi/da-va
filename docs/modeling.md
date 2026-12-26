# Fighter models

The [3D studio](https://eliaboutorabi.github.io/da-va/gordafarid/) and matches load the same fitted character meshes. See the production notes for [Rostam](../scripts/rostam/README.md), [Zahak and his vipers](../scripts/zahak/README.md) and [the other fourteen fighters](../scripts/roster/README.md). The original procedural bodies remain available for comparison and as a fallback during play.

## Procedural fighter studies

The optional [modeling script](../scripts/model-study.sh) runs two Claude Code processes under the current CLI login. Opus 5.6 works on faces, hair and headgear. Sonnet 5.6 works on bodies, armor and hands. The game build and deployment have no Claude dependency.

### Check the setup

Use a signed-in Claude Code installation on PATH or at `~/.local/bin/claude`. From the repository root, run the smoke test.

```sh
scripts/model-study.sh --smoke
```

Each model writes a small file in its own temporary directory. The script checks the returned model IDs and file contents. These calls use the signed-in account’s quota.

### Run a study

Save a screenshot of the current fight as a PNG. Supply its path and one specific direction. For example, to study shoulder shapes with the same attack reach, run

```sh
scripts/model-study.sh --study /tmp/current.png "Give Rostam a heavier pelt and blend the shoulders into the arms. Preserve the guard and strike reach."
```

The script copies the screenshot, approved concept, four character sheets and relevant renderer modules to separate temporary folders. It sends the brief and permits the CLI to read and edit the study files. Only use screenshots and source material appropriate to share with the service. CLI sessions use safe mode with Read, Write and Edit tools. Temporary folders keep generated changes separate for review. They do not enforce filesystem isolation.

Review each `candidate.ts` against its original module. The CLI response in `result.json` may contain account or session metadata. Keep those logs out of Git. Integrate only the reviewed changes to [heads.ts](../src/lib/render/heads.ts) or [armor.ts](../src/lib/render/armor.ts).

## Review at game scale

1. Keep the front along +Z and up along +Y. The rig converts centimetres to world units. Check the head, veil and cloak anchors against [fighter.ts](../src/lib/render/fighter.ts).
2. Run `npx vitest run --project server` for floor contact, attack extension, clock and combat checks. Then run `npm run check`, `npm run lint` and `npx playwright test`.
3. Compare the new model against opponents of different heights at normal camera distance. Look for lost eyes under the headdress, disconnected wrists, armor intersecting the torso, floating feet, and hems below the floor. Inspect both facing directions, jumping kicks, parries, serpent strikes and knockouts.
4. Check frame pacing again while effects are active. Preserve the merged geometry for each animated part. The procedural heads use roughly 16,000 to 23,000 triangles each.
