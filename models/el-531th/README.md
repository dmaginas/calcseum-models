# Sharp EL-531TH

The Sharp EL-531TH, a scientific school calculator of the 2010s, as a simulator: it shows the whole equation in the upper line and the result with 10 digits below, and calculates internally with 14 digits. It behaves and looks like the one in the desktop app of [Calcseum](https://github.com/dmaginas/Calcseum), where the documents with all sources are:

- [Behaviour](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-sharp-el531th/el531th-behaviour.md): from the manual and the operation guide of Sharp. This folder contains nothing of them.
- [Look](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-sharp-el531th/el531th-look.md): the measures and colours, taken from the drawings of the guide and a photo.

| Path | Content |
|---|---|
| `el531th-calculator.ts` | The engine: it takes the keys and reports the display. It knows nothing of the page, has no clock, and takes its random numbers from outside |
| `evaluator.ts`, `equation.ts`, `symbol.ts`, `number-entry.ts`, `number-format.ts`, `el531th-number.ts`, `el531th-functions.ts`, `el531th-value.ts`, `fraction.ts`, `sexagesimal.ts`, … | The parts of the engine, one for each class of the C# engine, with the same names |
| `key.ts`, `display.ts` | The keys and the display: what the engine and the drawing share |
| `El531th.svelte` and the other `*.svelte` | The drawing and the operation |
| `computer-keyboard.ts` | The keys of the computer keyboard |
| `*.glyphs.ts` | The outlines of the letters, with the licence of their font beside them; `extract-glyphs.py` writes them |
| `main.ts` | The connection with Calcseum, with the author and the version |
| `cases` | The test cases, copies |
| `shared-cases.ts`, `page.ts` | Helpers for the tests |
| `test-display` | A page only for the tests: the display with any content. It does not get into the site |

## Engine

The engine is a port of the C# engine of Calcseum. It calculates with `bigint` exactly as the C# engine does with `BigInteger`, so even the last of the 14 digits is the same. Each module has the name of its C# class.

The memories A to F, X, Y, M, and ANS live only while the page is open.

## Limits

- There are no number bases and no statistics yet. Their keys and labels are drawn, but ▶BIN, ▶PEN, ▶OCT, ▶HEX, and ▶DEC change nothing, and STAT in the menu MODE keeps the menu.
- Z presses 2ndF, not Tab as in the desktop app: in the browser, Tab moves the focus, so that the menu of Calcseum stays reachable without a mouse. All other computer keys are those of the desktop app.
- The battery and the automatic power-off are missing, as in the desktop app.

## Test cases

`cases/el-531th.json`, `el-531th-bases.json`, and `el-531th-statistics.json` are copies of the files in `tests/cases` of Calcseum, so that the desktop app and this model pass the same cases. Each case names its source. Change the original first, then copy it. `npm run test:unit` fails while the files differ. The unit tests run only `el-531th.json` so far; the other two follow with the number bases and the statistics.

The other unit tests repeat those of the C# engine that are not shared cases, with the same sources: the limits of the functions in `el531th-functions.test.ts`, and entry, memories, and errors in `el531th-calculator.test.ts`. Change both together.

## Letters

The letters are outlines of the fonts Source Sans 3 and Source Serif 4, under the SIL Open Font License, see `*.glyphs.licence.txt`. No font file is in the site. `extract-glyphs.py` writes the outlines from the fonts of the desktop plugin in Calcseum, which is beside this repository:

```sh
uv run --no-project --with fonttools models/el-531th/extract-glyphs.py
```
