# Sound slots

Drop a sound file here with one of these names and the game plays it. No code change is needed.
A slot without a file stays silent, or keeps its old sound where it had one.

- Format: `.wav` (or `.mp3`).
- Variants: `flip.wav`, `flip2.wav`, `flip3.wav`, … (up to 6). The game picks one at random and never plays the same one twice in a row. It also shifts the pitch slightly each time, so even one file doesn't sound repetitive.
- Volumes per slot are in `SOUND_SLOTS` at the top of `src/audio.js`.
- After adding files, reload the game (F5). They load on the first click.
- Your own recordings and human-made library sounds are both fine (no AI sounds, no NC licenses). Add every library sound to `CREDITS.md` in the project root, with its source and license.

## Automatic cleanup

When the game loads your files, it cleans them up. Your files on disk are never changed.

- **Same loudness**: quiet and loud recordings come out equally loud, so you don't need to match levels while recording. The `volume` in `SOUND_SLOTS` then sets the mix.
- **Echo tail removed**: the room echo after each hit is turned down steeply, and so is the room hum between hits. You can adjust this per slot with `echoGate` in `SOUND_SLOTS` (default −24 dB; closer to 0 cuts harder; `null` keeps the tail, as for `goal`).
- **Silence trimmed**: silence before and after the sound is cut, so it plays exactly on time.
- Loops (`saw-loop`, `saw-wave-loop`) are only levelled and get their loop point smoothed. They aren't gated or trimmed.
- In DevTools (F12) the game logs a table showing how much each file was turned up or down and trimmed.

The cleanup can only remove echo that comes *after* the sound. Echo mixed into the sound itself stays, so record as dry as you can:

- Hold the microphone or phone 10–20 cm from the sound.
- Record in a small room full of soft things: a wardrobe with clothes, under a duvet, or a room with a bed and curtains. Avoid kitchens, bathrooms and empty rooms.
- Leave a second of quiet before and after each take, and record several takes. They make good variants (`flip2.wav`, …).

| File name | When it plays | Ideas |
|---|---|---|
| `flip` | The toast is launched (higher pitch on stronger flips) | short whoosh / swish |
| `jelly` | Bouncing off jelly | wobbly "boing", squishy slap |
| `honey` | Sticking to a honey wall | sticky "splotch", slurp |
| `butter` | Landing on butter and starting to slide | greasy slide / skid |
| `button` | A button gets pressed (old sound: stove click) | mechanical click |
| `barrier` | A barrier opens | rumble, unlock, "whoomp" |
| `goal` | Reaching the goal (toast gets sucked in) | happy jingle, toaster "ding" |
| `respawn` | Toast reappears after a death | soft pop |
| `saw-cut` | Killed by a saw (old sound: katana cut) | bread being sliced |
| `fork-hit` | Killed by a fork | metal stab / clang |
| `knife-cut` | Killed by a knife | knife slice |
| `squish` | Squished (e.g. by a drawer) | crunch / squash |
| `knock` | Knocked out | bonk |
| `saw-wave-warning` | Saw wave appears at the top of a saw room | rising alarm, saws revving up |
| `saw-wave-drop` | The saw wave starts falling | fast whoosh, buzz-saw dive |
| `saw-wave-loop` | **Loop** while the saw wave is in the room (replaces the synthesized hum) | buzzing saw, loopable |
| `saw-loop` | **Loop** for the normal spinning saws and the sky cutter. Louder the closer the toast gets | spinning saw whirr, loopable |

The two loops can be a plain recording of a few seconds of steady sound. The game blends the last 0.15 s into the start, so it repeats without a click.
