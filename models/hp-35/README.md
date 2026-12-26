# HP-35

The HP-35 from 1972 as a simulator. It behaves and looks like the one in the desktop app of [Calcseum](https://github.com/dmaginas/Calcseum), where the documents with all sources are:

- [Behaviour](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-hp35-simulator/hp35-behaviour.md): from the operating manual of the HP-35, and from observations of an emulator that runs the original program. This folder contains nothing of either.
- [Look](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-hp35-simulator/hp35-look.md): the measures and colours, taken from photos.

| Path | Content |
|---|---|
| `calculator.ts`, `number.ts`, `functions.ts`, … | The engine. It knows nothing of the page |
| `Hp35.svelte` and the other `*.svelte` | The drawing and the operation |
| `main.ts` | The connection with Calcseum, with the author and the version |
| `cases` | The test cases, a copy |
| `*.glyphs.ts`, `*.glyphs.licence.txt` | The letters, with their licences |
| `test-display` | A page only for the tests: one character at each position of the display. It does not get into the site |

## Test cases

`cases` is a copy of the two files in `tests/cases` of Calcseum, so that the desktop app and this model pass the same cases. Each case names its source. Change the original first, then copy it. `npm run test:unit` fails while the files differ.

## Letters

The labels are paths, so that the browser loads no font. `extract-glyphs.py` takes the letters from the fonts Arimo and Tinos of the desktop app and writes them with their licences into this folder. Run it only if a label needs a letter that is missing, and add the letter in the script first. It needs [uv](https://docs.astral.sh/uv/) and Calcseum in the folder beside this repository, or in the one that `CALCSEUM` names:

```sh
uv run --no-project --with fonttools models/hp-35/extract-glyphs.py
```

The letters are under the SIL Open Font License, see [arimo.glyphs.licence.txt](arimo.glyphs.licence.txt) and [tinos.glyphs.licence.txt](tinos.glyphs.licence.txt).
