# HP 48GX

The HP 48GX from 1993: an emulator that runs the original program from a [ROM file](#rom-file) that you choose. There is no simulator: without a file, the display says that the file is missing. It calculates like the one in the desktop app of [Calcseum](https://github.com/dmaginas/Calcseum), where the documents with all sources are:

- [Hardware](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-hp-48gx/hp48gx-hardware.md): the memory map, the registers, the timers, the display, and the keys that the emulator has to reproduce, from public descriptions.
- [Behaviour](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-hp-48gx/hp48gx-behaviour.md): the cases from the guides of HP, and how the emulator is checked.

The processor is the Saturn of [shared/saturn](../../shared/saturn). The engine here is a port of `src/Calcseum.Hp48gx` of Calcseum, without memory cards, sound, objects from files, and a memory that is kept between visits. The drawing is plain for now: rectangles and labels in a font of the system, without the labels beside the keys. The computer keyboard does not work yet; press the keys with the mouse or a finger.

| Path | Content |
|---|---|
| `emulator.ts`, `machine.ts`, `memory-map.ts`, `rom-file.ts`, … | The emulator, and the reader of the ROM file. They know nothing of the page and have no clock |
| `real-time.ts` | Gives the emulator the time of the device, frame by frame |
| `Hp48gx.svelte` and the other `*.svelte` | The drawing and the operation |
| `main.ts` | The connection with Calcseum, with the author, the version, and the entries for the ROM file |
| `own-rom.ts`, `machines.ts` | Programs of our own, with which the tests check the emulator without a ROM |
| `original-program.ts`, `display-reader.ts`, `shared-cases.ts` | The tests with the original program: they read the text of the display |
| `cases` | The test cases, a copy |

## ROM file

This repository contains no ROM. If you have the right to use the program of an HP 48GX, choose its file in the menu of Calcseum:

- `Choose ROM file…` opens the file selection. The program of a valid file starts at once, with an empty memory: it asks whether to recover the memory, and NO clears it. Wait two seconds after NO before you go on: the program is still clearing its memory and forgets the keys of this time. With a file that is not valid, the program stops, and the menu names the reason.
- `Remove ROM file` is in the menu while a valid file is chosen. It forgets the file and stops the program.

The file has 524,288 bytes, two nibbles in each, the lower one first: the form of a file that is read out of a calculator. It must contain the text of a version, for example `Version HP48-K`, and both checksums must be right. The name of the file does not matter. The tests use revision K.

The memory lives only while the page is open: when you return from another model, or reload the page, the program starts again with an empty memory. The browser reads the file on your device. It is sent nowhere and stored nowhere, so choose it again after you closed or reloaded the page.

### Line about the engine

The menu shows whether the program runs, here with a file named `gxrom-k`.

| Line in the menu | Meaning |
|---|---|
| `No program: no ROM file chosen` | No file is chosen |
| `Emulator: gxrom-k, revision K` | The original program runs, with the revision from the text of the version |
| `No program: gxrom-k has 1000 bytes instead of 524288` | The file has the wrong size |
| `No program: gxrom-k is not a program of the HP 48GX` | The file has no text of a version |
| `No program: gxrom-k is damaged, its checksum is wrong` | A part of the file was changed |
| `No program: gxrom-k cannot be read` | The browser could not read the file, for example because you have no permission to read it |

## Time

The emulator runs at the speed of the original and gets the time of the device in each frame. If the page stood still, for example while the device was busy, it makes up at most 100 ms; the rest only moves its clock. At the start, its clock gets the date and time of the device. While the page is hidden, for example in another tab, the calculator stands still, and at the return its clock gets the missed time.

The bare processor of [shared/saturn](../../shared/saturn), with nothing but memory around it, ran 40.7 million GX units per second on an iPhone with Safari, about five times the speed of the original, see the [README](../../README.md#build-and-test) of this repository. This model does more in each step: the memory map, the keys, and the clock. It has not been measured, but on 2026-12-27 it kept up on a phone while it calculated. A phone that is too slow falls behind while the program calculates; the clock stays right.

## Test cases

`cases` is a copy of `tests/cases/hp-48gx.json` of Calcseum, so that the desktop app and this model pass the same cases. Each case names its source. Change the original first, then copy it. `npm run test:unit` fails while the files differ.

The cases need the original program, revision K. The tests read it from `roms/gxrom-k` in the folder of Calcseum, where Git ignores it. You need the right to use this file. Without it, these tests are skipped, as on GitHub, and that is no error. Never put a ROM into this repository. Git ignores files `*.rom`, and `npm run build` stops if one is in the folder `models`, but a file without this ending, such as `gxrom-k`, gets past both.
