# Casio MG-880

The Casio MG-880 from 1980 as a simulator: a calculator with the game Digital Invader. It behaves and looks like the one in the desktop app of [Calcseum](https://github.com/dmaginas/Calcseum), where the documents with all sources are:

- [Behaviour](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-casio-mg880/mg880-behaviour.md): from videos of the original, from the manuals of related Casio models, and from a technical description. This folder contains nothing of them.
- [Look](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-casio-mg880/mg880-look.md): the measures and colours, taken from photos.

| Path | Content |
|---|---|
| `simulator.ts`, `calculator.ts`, `game.ts`, `number.ts`, … | The engine. It knows nothing of the page and has no clock |
| `game-clock.ts`, `high-score.ts`, `digits.ts` | The time, the storage, and the random invaders for the engine |
| `Mg880.svelte` and the other `*.svelte` | The drawing and the operation |
| `main.ts` | The connection with Calcseum, with the author and the version |
| `cases` | The test cases of the calculator, a copy |
| `player.ts`, `shared-cases.ts`, `page.ts` | Helpers for the tests |
| `test-display` | A page only for the tests: the display with any text. It does not get into the site |

## Limits

- The melody mode and the sound are still missing. The orange oval of the switch and the middle of the slot are drawn, but a click on them does nothing. The game is silent; its engine already reports the tones, and the tests check them.
- The label AUTO POWER-OFF is only part of the drawing.

## Game

- The game gets its time from the frames of the browser. It stands still while the page is hidden. If no frame comes for a while, it makes up at most 0.1 seconds.
- The browser keeps the high score under the name `mg-880.high-score`, as six digits. A missing or invalid value counts as 000000. If the browser refuses the storage, the high score stays until the page is closed, without a message.
- `?digits=296229` at the end of the address gives these invaders one after the other, and then zeros. The browser tests need it to repeat a game.

## Test cases

`cases/mg-880.json` is a copy of the file in `tests/cases` of Calcseum, so that the desktop app and this model pass the same cases. Each case names its source. Change the original first, then copy it. `npm run test:unit` fails while the files differ.

The tests of the game depend on time, so they are not shared: `game.test.ts` repeats those of the desktop app, with the same sources. Change both together.

## Letters

The labels are lines and no font: `line-label.ts` has the letters of the front and of the display, and `labels.ts` those of the keys. They are our own drawing, so there is no licence of a font. If a label needs a letter that is missing, add its lines there.
