# Persian voice auditions

Run these commands from the project root with Node.js 24.16 or later. The offline preview lists all six fighter IDs, premade voices and vowel-marked Persian prompts. It reads no credentials and makes no requests.

```sh
node scripts/voice-audition.ts preview
node scripts/voice-audition.ts preview rostam
```

For rendering, the tool looks for `ELEVENLABS_API_KEY` first in the environment, then in the gitignored `.env.local` and `.env` files. It also accepts a plain key in `~/.config/da-va/elevenlabs.key` as a fallback. Keep the chosen file private and never put the key in the command.

**Rendering can spend ElevenLabs credits.** This example checks for Persian support in `eleven_v4`, looks up Adam among the premade voices and requests one MP3.

```sh
node scripts/voice-audition.ts render rostam
```

Listen to `~/.local/share/da-va/voice-auditions/rostam.mp3`. Move the existing file before requesting another take. The tool never overwrites a take, creates a voice or changes the game’s recordings.

Run the offline tests with `node --test scripts/voice-audition.test.ts`. They use dummy credentials and simulated API responses.
