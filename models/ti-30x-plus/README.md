# TI-30X Plus MathPrint

The TI-30X Plus MathPrint of 2018, a school calculator of Texas Instruments, as a simulator: its display of four lines shows fractions, roots, and powers as in a textbook. It calculates with 13 digits and keeps fractions, roots, and multiples of π exact. It behaves and looks like the one in the desktop app of [Calcseum](https://github.com/dmaginas/Calcseum). The documents with all sources are there:

- [Behaviour](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-ti30x-plus/ti30x-behaviour.md): from the guidebook of Texas Instruments and readings of a device. This folder contains nothing of the guidebook.
- [Look](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-ti30x-plus/ti30x-look.md): the measures and colours, taken from photos. "Calcseum" stands in the place of the logo.

The [README of Calcseum](https://github.com/dmaginas/Calcseum#ti-30x-plus-mathprint) describes the functions and the computer keyboard.

| Path | Content |
|---|---|
| `ti30x-calculator.ts` | The engine: it takes the keys, reports the display, and gives the text that is to be kept. It knows nothing of the page, has no clock, and gets the start of its random numbers from outside |
| `evaluator.ts`, `arithmetic.ts`, `rational.ts`, `layout.ts`, `data-editor.ts`, `kept-state-text.ts`, … | The parts of the engine, one for each class of the C# engine, with the same names |
| `key.ts`, `screen.ts` | The keys and the display: what the engine and the drawing share |
| `display-text.ts` | The display as a text, for screen readers and for the tests |
| `Ti30x.svelte` | Joins the engine and the drawing: the time, the held keys, and the state |
| `state-store.ts` | The storage of the browser |
| The other `*.svelte`, and the modules beside them | The drawing, with a touch area for each key |
| `computer-keyboard.ts` | The keys of the computer keyboard |
| `*.glyphs.ts` | The outlines of the letters, with the licence of their font beside them; `extract-glyphs.py` writes them |
| `main.ts` | The connection with Calcseum, with the author and the version |
| `cases` | The test cases, a copy |
| `shared-cases.ts`, `test-values.ts`, `page.ts` | Helpers for the tests |

## Engine

The engine is a port of the C# engine of Calcseum, and each module has the name of its C# class. It calculates with `bigint` exactly as the C# engine does with `BigInteger`, so even the last of the 13 digits is the same. The limits of the work after which an entry ends with Break are the same too.

Many modules use each other. So no module reads another one of the engine while it loads: `lazy.ts` builds the tables at their first use.

## Off and on

Three minutes after the last key, the calculator is off, also on a hidden page; on brings the same screen back. Browsers slow the timers of hidden pages, so the page also compares the time when it is visible again and before each key.

## Kept state

The browser keeps what the desktop app keeps in its file: the modes, the variables, the history with `ans`, the lists with their formulas, the statistics, the functions with TABLE SETUP, the stored operation, the kept expression, and the place in the sequence of the random numbers. The name is `ti-30x-plus.state`, and the text is JSON with the format of the desktop. The page writes it after each key that changed it. An unfinished entry is not part of it, so the home screen is empty at the next visit.

A damaged state, and one of a later format, give a reset calculator, without a message. With two windows, the last change stays. If the browser refuses the storage, the values stay until the page is closed, without a message too.

## Limits

- Z presses 2nd, not Tab as in the desktop app: in the browser, Tab moves the focus, so that the menu of Calcseum stays reachable without a mouse. All other computer keys are those of the desktop app.
- A finger may touch the gap beside a key: the nearest key counts. The mouse needs the key itself.
- In the smallest window, 360 × 640 pixels, a key is about 20 pixels high, and the small labels are hard to read.
- The state is not exchanged with the desktop app.

## Test cases

`cases/ti-30x-plus.json` is a copy of the file in `tests/cases` of Calcseum, so that the desktop app and this model pass the same cases. Each case names its source. Change the original first, then copy it. `npm run test:unit` fails while the files differ.

The other unit tests repeat those of the C# engine and of the desktop plugin that are not shared cases, with the same sources. Change both together.

## Letters

The letters on the keys are outlines of the fonts Source Sans 3 and Source Serif 4, under the SIL Open Font License, see `*.glyphs.licence.txt`. No font file is in the site. The letters in the display are our own. `extract-glyphs.py` writes the outlines from the fonts of the desktop plugins in Calcseum, which is beside this repository:

```sh
uv run --no-project --with fonttools models/ti-30x-plus/extract-glyphs.py
```
