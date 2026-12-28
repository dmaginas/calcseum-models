# Casio MG-880

The Casio MG-880 from 1980 as a simulator: a calculator with the game Digital Invader, a melody mode, and sound. It behaves and looks like the one in the desktop app of [Calcseum](https://github.com/dmaginas/Calcseum), where the documents with all sources are:

- [Behaviour](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-casio-mg880/mg880-behaviour.md): from videos of the original, from the manuals of related Casio models, and from a technical description. This folder contains nothing of them.
- [Look](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-casio-mg880/mg880-look.md): the measures and colours, taken from photos.

| Path | Content |
|---|---|
| `simulator.ts`, `calculator.ts`, `game.ts`, `melody.ts`, `number.ts`, … | The engine. It knows nothing of the page and has no clock. It only reports its tones, in the form of `tone.ts` in [shared/sound](../../shared/sound); `fading-tone.ts` has the note that becomes quieter |
| [shared/sound](../../shared/sound) | Plays the tones, and keeps the choice of the user for the sound. The HP 48GX uses it too |
| `game-clock.ts`, `high-score.ts`, `digits.ts` | The time, the storage, and the random invaders for the engine |
| `Mg880.svelte` and the other `*.svelte` | The drawing and the operation |
| `main.ts` | The connection with Calcseum, with the author and the version |
| `cases` | The test cases of the calculator, a copy |
| `player.ts`, `shared-cases.ts`, `page.ts` | Helpers for the tests; the sound output that only records is in `shared/sound` |
| `test-display`, `test-sound` | Pages only for the tests: the display with any text, and the calculated samples of a tone. They do not get into the site |

## Limits

- There is no volume control.
- The label AUTO POWER-OFF is only part of the drawing.

## Game

- The game gets its time from the frames of the browser. It stands still while the page is hidden. If no frame comes for a while, it makes up at most 0.1 seconds.
- The browser keeps the high score under the name `mg-880.high-score`, as six digits. A missing or invalid value counts as 000000. If the browser refuses the storage, the high score stays until the page is closed, without a message.
- `?digits=296229` at the end of the address gives these invaders one after the other, and then zeros. The browser tests need it to repeat a game.

## Sound

- The tones are calculated: a square wave for each tone, with the Web Audio API. There is no recording.
- `Sound` in the menu turns the sound off and on. The choice counts for all models of this repository, and the browser keeps it under the name `calcseum-models.sound`, see the [guide](../../docs/guide.md#sound). If the browser refuses the storage, the choice stays until the page is closed or another model is chosen.
- The song goes on while the sound is off, so it is heard again from its current beat.
- While the page is hidden, the MG-880 is silent, and the song stands still. Then it goes on from the same place. If no frame comes for a while, the song makes up at most 0.1 seconds.
- A browser allows sound only after an action of the user. A tone waits for it. If its key goes up before that, the tone is heard for 0.05 seconds, but not if it ended more than a second ago.
- After 30 seconds of silence, the sound output pauses. The next tone starts it again.
- If the browser cannot play sound, everything else works, without a message. An iPhone that is set to silent stays silent.

## Test cases

`cases/mg-880.json` is a copy of the file in `tests/cases` of Calcseum, so that the desktop app and this model pass the same cases. Each case names its source. Change the original first, then copy it. `npm run test:unit` fails while the files differ.

The tests of the game and of the melody mode depend on time, so they are not shared: `game.test.ts` and `melody.test.ts` repeat those of the desktop app, with the same sources. Change both together. `sound.e2e.ts` measures the tones that the browser calculates, and checks what the model plays. The WebKit of Playwright on Windows has no Web Audio API, so the measurements are skipped there.

## Letters

The labels are lines and no font: `line-label.ts` has the letters of the front and of the display, and `labels.ts` those of the keys. They are our own drawing, so there is no licence of a font. If a label needs a letter that is missing, add its lines there.
