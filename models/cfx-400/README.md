# Casio CFX-400

The Casio CFX-400 from 1985, a watch with a scientific calculator, as a simulator: it shows the time, calculates with 12 digits and shows 8, calculates in other number bases, and has an alarm and a stopwatch. It behaves and looks like the one in the desktop app of [Calcseum](https://github.com/dmaginas/Calcseum), but it has no sound yet. The documents with all sources are there:

- [Behaviour](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-casio-cfx400/cfx400-behaviour.md): from the manual of Casio. This folder contains nothing of it.
- [Look](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-casio-cfx400/cfx400-look.md): the measures and colours, taken from photos. "Calcseum" stands in the place of the logo.

The [README of Calcseum](https://github.com/dmaginas/Calcseum#casio-cfx-400) describes the buttons, the modes, and the computer keyboard.

| Path | Content |
|---|---|
| `cfx400-watch.ts` | The engine: it takes the keys and both times, reports the display and its tones, and gives what is to be kept. It knows nothing of the page and has no clock |
| `cfx400-calculator.ts`, `cfx400-base-n-calculator.ts`, `cfx400-functions.ts`, `cfx400-number.ts`, `cfx400-stopwatch.ts`, `cfx400-tones.ts`, `cfx400-kept-state.ts`, `key-function.ts`, `number-entry.ts`, `sexagesimal.ts` | The parts of the engine, one for each class of the C# engine, with the same names |
| `key.ts`, `display.ts` | The keys and the display: what the engine and the drawing share |
| `display-text.ts` | The display as a text, for screen readers and for the tests |
| `Cfx400.svelte` | Joins the engine and the drawing: the time, the held keys, and the state |
| `wall-clock.ts`, `state-store.ts` | The local time, and the storage of the browser |
| `CaseDrawing.svelte`, `CalculatorKey.svelte`, `LiquidCrystalDisplay.svelte`, `Label.svelte`, and the modules beside them | The drawing |
| `computer-keyboard.ts` | The keys of the computer keyboard |
| `*.glyphs.ts` | The outlines of the letters, with the licence of their font beside them; `extract-glyphs.py` writes them |
| `main.ts` | The connection with Calcseum, with the author and the version |
| `cases` | The test cases, a copy |
| `shared-cases.ts`, `test-edges.ts`, `page.ts` | Helpers for the tests |

## Time

- The watch shows the local time of the device, plus the difference that you set in the watch.
- The stopwatch does not follow the clock of the device. Whether it counts the sleep of the computer depends on the browser.
- A hidden page counts as not shown: no alarm begins, and none is made up later. At the return, the time and the stopwatch are right. All held keys go up when the page is hidden.

## Kept state

The browser keeps the memory, the angle unit, the choice of 12 or 24 hours, the difference to the time of the device, and the alarm under the name `cfx-400.state`, as JSON:

```json
{"difference":300000,"is24Hour":true,"unit":"Deg","memory":"5E0","alarm":450,"isAlarmOn":true,"isSignalOn":false}
```

`difference` is in milliseconds, `alarm` in minutes of the day, and `memory` has all 12 digits. The names are those of the file of the desktop app, but its difference has another unit, so the two do not fit each other. A damaged state gives a new watch. With two windows, the last change stays. If the browser refuses the storage, the values stay until the page is closed, without a message.

## Limits

- There is no sound yet. The alarm runs for its 20 seconds without being heard, and a key during this time only ends it.
- For a finger, the button C/ADJ has an area as large as MODE/AC, because it is tiny on a phone. The mouse needs the button itself and the case close to it.

## Test cases

`cases/cfx-400.json` is a copy of the file in `tests/cases` of Calcseum, so that the desktop app and this model pass the same cases. Each case names its source. Change the original first, then copy it. `npm run test:unit` fails while the files differ.

The tests `cfx400-*.test.ts` also repeat those of the C# engine that are not shared cases, with the same sources, and `drawing.test.ts`, `liquid-crystal-display.test.ts`, and `computer-keyboard.test.ts` those of the desktop plugin. Change both together.

## Letters

The letters are outlines of the fonts Arimo and Tinos, under the SIL Open Font License, see `*.glyphs.licence.txt`. No font file is in the site. `extract-glyphs.py` writes the outlines from the fonts of the desktop plugin in Calcseum, which is beside this repository:

```sh
uv run --no-project --with fonttools models/cfx-400/extract-glyphs.py
```
