# Persian voice auditions

The second row has 32 single takes, one per fighter and cue. Each appears in «همهٔ صداها» and can receive a correction note. The comparison view still covers the original 32 lines. For example, use `node scripts/voice-audition.ts preview simurgh super 0` to see the pronunciation prompt for «توفانِ قاف». The release mix lowers the pitch of Akvan, Ezhdeha and Manticore, trims the edges, fits each scene and normalizes the levels. The command previews the source performance before mixing.

Run these commands from the project root with Node.js 24.16 or later. Preview reads no credentials and makes no requests. The original six auditions are available by fighter name.

```sh
node scripts/voice-audition.ts preview
node scripts/voice-audition.ts preview rostam
```

Use `preview --catalog` to list the 110 additional performances. Each row gives the fighter, cue, file variant, premade voice and exact Persian prompt. A cue alone after the fighter lists its available takes, including the original audition where applicable.

```sh
node scripts/voice-audition.ts preview --catalog
node scripts/voice-audition.ts preview gordafarid super
node scripts/voice-audition.ts preview rostam rival 5
```

The cues are `intro`, `rival`, `super` and `win`. Use the file ID for the variant. For example, the gallery’s «اجرای ۱» is variant `5`.

| Variant | Availability                                                     |
| ------- | ---------------------------------------------------------------- |
| 0       | All cues for Kaveh, Gordafarid and the eight second-row fighters |
| 4       | The six original auditions                                       |
| 5 and 6 | All 32 first-row cues                                            |
| 7 and 8 | Rostam’s rival line, Anahita’s intro and Sudabeh’s victory       |

Run `node scripts/voice-audition.ts preview sudabeh win` to see Lily’s four victory prompts. Variants 7 and 8 shift the emphasis from «را» to «خوردی». Lily pauses briefly before «خوردی» in variant 7 and delivers the line continuously in variant 8.

For rendering, the tool looks for `ELEVENLABS_API_KEY` first in the environment, then in the gitignored `.env.local` and `.env` files. It also accepts a plain key in `~/.config/da-va/elevenlabs.key` as a fallback. Keep the chosen file private and never put the key in the command.

**Rendering can spend ElevenLabs credits.** This example checks for Persian support in `eleven_v4`, looks up Adam among the premade voices and requests one MP3.

```sh
node scripts/voice-audition.ts render rostam
```

The shortcut saves `~/.local/share/da-va/voice-auditions/rostam.mp3`. The explicit form `render rostam rival 4` uses the same file. To audition Brian’s performance instead, run one targeted render.

```sh
node scripts/voice-audition.ts render rostam rival 5
```

Listen to `rostam-rival-5.mp3` in the same folder. Every render requests one performance. Move the existing file before requesting another take. The tool never overwrites a take, creates a voice or changes the game’s recordings. The voice and prompt are fixed, but synthesis can vary and the game’s timing edits are separate.

Run the offline tests with `node --test scripts/voice-audition.test.ts`. They use dummy credentials and simulated API responses.

## In-game review

Open `/?voices=1` for the ballot, `/?voices=anahita/intro` to focus on one line or `/?voices=all` for the archive. Keep existing file IDs stable because votes, pronunciation notes and game selections refer to those IDs.

For the current batch, the entrance and rival clips fit 2.12 seconds, supers fit 1.85 seconds and victories fit 2.62 seconds. Each new recording was loudness-matched to the game and checked for clipped endings. Rostam’s third and fourth new rival performances also use a lower pitch and a small bass lift. After editing a recording, run `node scripts/voice-waves.ts` with FFmpeg on the path to refresh the waveform previews. The client renders those previews without downloading all the audio.
