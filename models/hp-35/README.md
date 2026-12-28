# HP-35

The HP-35 from 1972: a simulator, or an emulator that runs the original program if the user chooses a [ROM file](#rom-file). It behaves and looks like the one in the desktop app of [Calcseum](https://github.com/dmaginas/Calcseum), where the documents with all sources are:

- [Behaviour](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-hp35-simulator/hp35-behaviour.md): from the operating manual of the HP-35, and from observations of an emulator that runs the original program. This folder contains nothing of either.
- [Processor](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-hp35-emulator/hp35-processor.md): what the emulator has to execute, from a patent and other public descriptions.
- [Look](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-hp35-simulator/hp35-look.md): the measures and colours, taken from photos.

| Path | Content |
|---|---|
| `calculator.ts`, `number.ts`, `functions.ts`, … | The simulator. It knows nothing of the page |
| `emulator.ts`, `processor.ts`, `rom-file.ts`, … | The emulator, and the reader of the ROM file. They know nothing of the page and have no clock |
| `Hp35.svelte` and the other `*.svelte` | The drawing and the operation |
| `main.ts` | The connection with Calcseum, with the author, the version, and the entries for the ROM file |
| `own-program.ts` | Programs of our own, with which the tests check the emulator without a ROM |
| `cases` | The test cases, a copy |
| `*.glyphs.ts`, `*.glyphs.licence.txt` | The letters, with their licences |
| `test-display` | A page only for the tests: one character at each position of the display. It does not get into the site |

## ROM file

This repository contains no ROM. If you have the right to use the program of an HP-35, choose its file in the menu of Calcseum:

- `Choose ROM file…` opens the file selection. The program of a valid file starts at once, switched on. With a file that is not valid, the simulator starts, and the menu names the reason.
- `Remove ROM file` is in the menu while a file is chosen, valid or not, also while the HP-35 is off. It forgets the file and starts the simulator, switched on.

Switching the HP-35 off and on starts the program anew, without a new selection. When you return from another model, or at your next visit, it runs again too, without earlier numbers.

The browser reads the file on your device; it is sent nowhere. Calcseum keeps a copy in the browser on your device for your next visit, also of a file that is not valid, but not of one that the browser cannot read. `Remove ROM file` deletes this copy. A private window forgets it when it is closed, and the browser deletes it when you clear the data of the site; then choose the file again.

### Form of the file

The file is text with one word per line: the address, a colon, and the word, both octal. An invented example: `00003:1017`. It has 768 words with values up to 1777. The addresses ascend, and gaps between them are allowed; the order of the lines decides the place of a word. Empty lines do not count. The name of the file does not matter.

### Line about the engine

The menu shows which engine runs, here with a file named `hp-35-v2.rom`. While the HP-35 is off, it shows the one that ran last.

| Line in the menu | Meaning |
|---|---|
| `Simulator` | No file is chosen |
| `Emulator: hp-35-v2.rom` | The original program runs |
| `Simulator: hp-35-v2.rom has 767 words instead of 768` | Words are missing, for example because the file was cut short |
| `Simulator: hp-35-v2.rom has more than 768 words` | There are too many words |
| `Simulator: hp-35-v2.rom, line 5 is not valid` | This line does not have the right form, its word is too large, or its address is not higher than the one before |
| `Simulator: hp-35-v2.rom cannot be read` | The browser could not read the file, for example because you have no permission to read it |

## Test cases

`cases` is a copy of the three files in `tests/cases` of Calcseum, so that the desktop app and this model pass the same cases. Each case names its source. Change the original first, then copy it. `npm run test:unit` fails while the files differ.

The cases in `hp-35-rom.json` need the original program, version 2. The tests read it from `roms/hp-35-v2.rom` in the folder of Calcseum, where Git ignores it. You need the right to use this file. Without it, these tests are skipped.

## Letters

The labels are paths, so that the browser loads no font. `extract-glyphs.py` takes the letters from the fonts Arimo and Tinos of the desktop app and writes them with their licences into this folder. Run it only if a label needs a letter that is missing, and add the letter in the script first. It needs [uv](https://docs.astral.sh/uv/) and Calcseum in the folder beside this repository, or in the one that `CALCSEUM` names:

```sh
uv run --no-project --with fonttools models/hp-35/extract-glyphs.py
```

The letters are under the SIL Open Font License, see [arimo.glyphs.licence.txt](arimo.glyphs.licence.txt) and [tinos.glyphs.licence.txt](tinos.glyphs.licence.txt).
