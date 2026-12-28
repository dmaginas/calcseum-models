# HP 48GX

The HP 48GX from 1993: an emulator that runs the original program from a [ROM file](#rom-file) that you choose. There is no simulator: without a file, the display says that the file is missing. It calculates like the one in the desktop app of [Calcseum](https://github.com/dmaginas/Calcseum), where the documents with all sources are:

- [Hardware](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-hp-48gx/hp48gx-hardware.md): the memory map, the registers, the timers, the display, and the keys that the emulator has to reproduce, from public descriptions.
- [Behaviour](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-hp-48gx/hp48gx-behaviour.md): the cases from the guides of HP, and how the emulator is checked.

The processor is the Saturn of [shared/saturn](../../shared/saturn). The engine here is a port of `src/Calcseum.Hp48gx` of Calcseum. The drawing and the computer keyboard are those of the desktop plugin `src/Calcseum.Hp48gx.Plugin`, after the [look](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-hp-48gx/hp48gx-look.md): "Calcseum" stands in the place of the logo, and the small picture above 128K RAM is left out. See [Operation](#operation).

| Path | Content |
|---|---|
| `emulator.ts`, `machine.ts`, `memory-map.ts`, `rom-file.ts`, … | The emulator, and the reader of the ROM file. They know nothing of the page and have no clock |
| `card-slots.ts` | The two slots for [memory cards](#memory-cards) |
| `processor-state.ts`, `state-writer.ts`, `state-reader.ts`, `state-frame.ts` | The state of the emulator as bytes, in the form of the desktop app |
| `real-time.ts` | Gives the emulator the time of the device, frame by frame |
| `state-store.ts`, `keep-times.ts` | The [kept memory](#kept-memory): the only way to the storage of the browser, and when the page stores |
| `object-file.ts`, `object-transfer.ts` | [Objects as files](#objects-as-files): the two forms of the files, and the exchange with the program. They get and give bytes, or a reason |
| `beeper.ts`, `beeper-tones.ts` | The changes of the beeper with their time, and the tones that they become. [shared/sound](../../shared/sound) plays them |
| `Hp48gx.svelte` and the other `*.svelte` | The drawing, the operation, and the message over the calculator |
| `drawing.ts`, `key-places.ts`, `key-labels.ts`, `front-labels.ts`, `label-part.ts` | The measures, the places of the keys, and the labels, with the names of the desktop plugin |
| `computer-keyboard.ts` | The keys of the computer keyboard |
| `*.glyphs.ts` | The outlines of the letters, with the licence of their font beside them; `extract-glyphs.py` writes them |
| `main.ts` | The connection with Calcseum, with the author, the version, and the entries for the ROM file, the objects, the cards, and the sound |
| `own-rom.ts`, `machines.ts` | Programs of our own, with which the tests check the emulator without a ROM |
| `original-program.ts`, `display-reader.ts`, `shared-cases.ts` | The tests with the original program: they read the text of the display |
| `cases` | The test cases, a copy |
| `test-display`, `page.ts` | A page only for the tests: the case and the display with any picture, which does not get into the site; and the helpers of the tests. `original-page.ts` has those for the original program |

## Operation

- Press the keys with the mouse or a finger. A key counts when it goes down and stays down as long as you hold it; you can hold several at the same time. A finger may also touch the gap beside a key: the nearer key counts, as on the HP-35.
- The calculator fills the window. Where a pixel of the display comes within 1 % of a whole number of screen pixels, each of its 131 × 64 pixels gets exactly that number, so that all are squares of the same size; otherwise they are drawn as measured, slightly soft at the edges, as in the desktop app.
- The contrast and the back are missing. The card slots are not drawn; the [cards](#memory-cards) are in the menu.
- A message over the calculator says why a [load or a save](#objects-as-files) or a change of a [memory card](#memory-cards) was refused. Close it with its button, Enter, or Esc. Until then, no key reaches the calculator, and keys that were held go up. The calculator runs on behind it.

### Computer keyboard

All keys also work on the computer keyboard, as in the desktop app. One rule covers the letters: a letter presses the key beside which it stands in white. So after α, you simply type text.

| Computer keyboard | Calculator key |
|---|---|
| 0 to 9, also on the number pad | the digit |
| . or , | . |
| + − * / | + − × ÷ |
| A to F | the six menu keys below the display |
| G to X | the key with this white letter, for example S for SIN and N for STO |
| Y, Z | +/−, EEX |
| ' | ' |
| Space | SPC |
| Enter | ENTER |
| Backspace, Delete | ⬅, DEL |
| Arrow keys | ◀ ▶ ▲ ▼ |
| Page Up, Page Down | left shift ↰, right shift ↱ |
| Home | α |
| Esc | ON, CANCEL |

The character counts, not the place of the key, so the keys work on each keyboard layout, and upper and lower case are the same. A computer key holds its key as long as it is down, so Esc and C together are ON-C, which stops the program and clears the stack. Esc, A, and F together are ON-A-F, which [clears the memory](#kept-memory). A key that the system repeats counts once. With Ctrl, Alt, or the Windows or Command key, nothing happens. Tab presses no key: it moves the focus, so that the menu of Calcseum stays reachable without a mouse. When the page loses the keyboard or the menu of Calcseum opens, all keys go up. Esc closes the menu while it is open, and presses ON only while it is closed. It closes a message in the same way.

An example from the User's Guide: `4.7`, Enter, `2.1`, W shows `25.7872779682`, which is 4.7 to the power of 2.1. W is the key yˣ.

## ROM file

This repository contains no ROM. If you have the right to use the program of an HP 48GX, choose its file in the menu of Calcseum:

- `Choose ROM file…` opens the file selection. The program of a valid file starts at once and goes on in its [kept memory](#kept-memory). The first time, its memory is empty: it asks whether to recover the memory, and NO clears it. Wait two seconds after NO before you go on: the program is still clearing its memory and forgets the keys of this time. With a file that is not valid, the program stops, and the menu names the reason.
- `Remove ROM file` is in the menu while a file is chosen, valid or not. It forgets the file and stops the program, but the memory of the calculator stays.

The file has 524,288 bytes, two nibbles in each, the lower one first: the form of a file that is read out of a calculator. It must contain the text of a version, for example `Version HP48-K`, and both checksums must be right. The name of the file does not matter. The tests use revision K.

The browser reads the file on your device; it is sent nowhere. Calcseum keeps a copy in the browser on your device for your next visit, also of a file that is not valid, but not of one that the browser cannot read. `Remove ROM file` deletes this copy, but not the kept memory. A private window forgets it when it is closed, and the browser deletes it when you clear the data of the site; then choose the file again.

### Kept memory

The browser keeps the memory of the calculator on your device: programs, variables, the stack, the settings, and the [memory cards](#memory-cards). When you return from another model, load the page again, or come back another day, the calculator goes on where it was, without a question, and its clock gets the date and time of the device. If it was off, it stays off until you press ON.

- **When it is stored:** about half a second after the program has done the work of your last key or after you changed a card, once a minute while the calculator is shown, at once when the page is hidden, for example in another tab, and before you remove or change the ROM file. If you choose another model or close the page right after a key, this last step can be lost.
- **One for each ROM:** each ROM has a memory of its own, for example each revision, and its own cards. The name of the file does not matter. `Remove ROM file` and a file that is not valid delete no memory: choose the same ROM again, and it is there.
- **Where it is:** in the storage of the browser, in the database `hp-48gx` of the address of this model. It contains no part of the ROM, and it is sent nowhere. It takes about 131 KB, and more with cards, by their size: up to 4.3 MB for each ROM. Each browser and each device has its own memory; the desktop app has another one.
- **What deletes it:** the browser, when you clear the data of the site, when a private window is closed, or by itself, for example when room is short or after a long time without a visit. So keep important programs in another place too.
- **To clear it yourself,** use the keys of the original, ON-A-F: hold ON, press A and F, let A and F go, and then ON. On the computer keyboard, these are Esc, A, and F. The calculator asks `Try To Recover Memory?`; F, below NO, clears everything.
- **If it cannot be read:** a damaged memory is replaced by a new, empty one. If the browser gives an error or no answer within 2 seconds, or if a newer version of this model wrote the memory, the calculator starts with an empty memory and stores nothing, so that the old one stays. Choose the file again or load the page again to try it once more.
- **Versions of this model:** a memory that a version before 1.4.0 kept goes on, with both slots empty. The other way round, a version before 1.4.0 cannot read a memory with a card: it starts with an empty one and leaves the old one as it is.
- **Without storage:** if the browser refuses to store data, or if the page comes over HTTP and not from `localhost`, the memory and the cards live only while the calculator is shown. No message says so.
- **Two pages:** if two pages show the calculator with the same ROM, the one that stores last decides which memory stays.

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

## Objects as files

While a program runs, the menu has two entries that exchange objects with your device, for example programs, with the rules of the [desktop app](https://github.com/dmaginas/Calcseum/blob/main/README.md#objects-as-files). A file that one of them saved loads in the other. The [document about objects](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-hp-48gx/hp48gx-objects.md) has the rules and their sources.

- **`Load object…`** opens the file selection and puts the object of the file on level 1 of the stack. A binary file starts with `HPHP48-` and a letter, a text file with a header such as `%%HP: T(3)A(D)F(.);`. The program of the calculator itself reads a text and evaluates nothing. Calcseum passes the file only once and keeps nothing of it; the ROM file stays. The object is in the [kept memory](#kept-memory) about a second later, without a further key.
- **`Save object…`** saves the object on level 1 as the binary file `object.hp`. If a file with this name exists, most browsers add a number. The stack and the memory stay as they are. Saving as text is not possible.
- **When:** while the program calculates, or while a key is held, both wait until it waits for a key at the stack. A save waits at most 4 seconds, because Calcseum takes a file only for a short time after the choice; then nothing is saved, and a message says so. Only one load or save can wait at a time. If you remove or change the ROM file meanwhile, it ends without a change and without a message.
- **Refused:** a message names the reason, and the stack stays as it was. This happens with a file that has none of the two headers, comes from an HP 49, is damaged, has more than 512 KB, or cannot be read; with a text that the calculator does not understand, with the line and the column; if the object does not fit into the free memory; while a command line or an input form is open, or the calculator is off; and if there is nothing to save, or only a command of the ROM.
- **Revision K only:** with another revision, both entries refuse, because the place of the stack is known only for this one.
- **An older Calcseum** does not know these files: `Load object…` and `Save object…` then do nothing.

The file stays on your device; it is sent nowhere. Load only programs that you trust: one with an error can damage the memory of the calculator, as on the original.

## Memory cards

The HP 48GX has two slots for RAM cards. While a program runs, the menu has the entries of both slots after `Save object…`, and only those that fit: for an empty slot the new cards and `Card from file…`, for a used one `Save card…` and `Remove card`. The rules are those of the [desktop app](https://github.com/dmaginas/Calcseum/blob/main/README.md#memory-cards), and a card file of one works in the other.

- **`Slot 1: New RAM card 32 KB`** and the like put an empty card into the slot. Slot 1 takes 32 KB or 128 KB, slot 2 also 512 KB, 1 MB, 2 MB, and 4 MB. Slot 1 is port 1. A card in slot 2 gives one port for each 128 KB, from port 2 on: a card of 512 KB gives the ports 2 to 5.
- **`Card from file…`** puts a card with the content of a file into the slot. The file has the bytes of the card, the lower half of each byte first, as the ROM file. Its size must be one that the slot takes; otherwise a message names them. Calcseum passes the file only once; the ROM file stays. If you remove or change the ROM file while the card file is still being read, the card is not inserted, without a message.
- **`Save card…`** saves the content of the card as `card-1.bin` or `card-2.bin`, after the number of the slot. It works at once, also while the calculator is on.
- **`Remove card`** takes the card out, without a question. Its content is gone unless you saved it.
- **Only while off:** a card goes in or out only while the calculator is off, as on the original: press the right shift ↱ and ON first. While it is on, the menu has the same entries, but a message refuses the change. The program finds the card at the next ON.
- **Kept:** the cards are part of the [kept memory](#kept-memory), also without a further key.
- **No write protection:** each card is writable.
- **Revision K** was never sold in an HP 48GX and has known errors with cards. With a card of 4 MB it offers the ports 2 to 32; port 33 gives an error.
- **An older Calcseum** does not know files for once: `Card from file…` and `Save card…` then do nothing.

The card files stay on your device; they are sent nowhere. Insert only the content of a real card: with any other file of a right size, the calculator can be busy for minutes after ON.

## Sound

The beeper sounds as the program switches it: `BEEP`, the error beep, and the alarms. `440 1 BEEP` is one second of the note A. Flag −56 set turns the error beep and `BEEP` off.

- The tones are calculated: a square wave with the Web Audio API. There is no recording. They count in the time of the calculator, so its speed sets their pitch and their length.
- `Sound` in the menu turns the sound off and on. The program runs the same without it. The choice counts for all models of this repository, and the browser keeps it under the name `calcseum-models.sound`, see the [guide](../../docs/guide.md#sound). If the browser refuses the storage, the choice stays until the page is closed or another model is chosen.
- A tone ends at once when you turn the sound off, when the page is hidden, and when you remove or change the ROM file. Its rest does not come back, also not from a [kept memory](#kept-memory); the next tone is heard again. Because the calculator stands still while the page is hidden, an alarm of this time sounds only at the return.
- A browser allows sound only after an action of the user. So each key opens the sound output, before the program makes its tone. A tone that comes before the first action waits, but not longer than a second after its end.
- After 30 seconds of silence, the sound output pauses. The next key or tone starts it again.
- If the browser cannot play sound, everything else works, without a message. An iPhone that is set to silent stays silent. There is no volume control.

## Time

The emulator runs at the speed of the original and gets the time of the device in each frame. If the page stood still, for example while the device was busy, it makes up at most 100 ms; the rest only moves its clock. At the start, its clock gets the date and time of the device. While the page is hidden, for example in another tab, the calculator stands still, and at the return its clock gets the missed time.

The bare processor of [shared/saturn](../../shared/saturn), with nothing but memory around it, ran 40.7 million GX units per second on an iPhone with Safari, about five times the speed of the original, see the [README](../../README.md#build-and-test) of this repository. This model does more in each step: the memory map, the keys, and the clock. It has not been measured, but on 2026-12-27 it kept up on a phone while it calculated. A phone that is too slow falls behind while the program calculates; the clock stays right.

## Test cases

`cases` is a copy of `tests/cases/hp-48gx.json` of Calcseum, so that the desktop app and this model pass the same cases. Each case names its source. Change the original first, then copy it. `npm run test:unit` fails while the files differ.

The cases need the original program, revision K. The tests read it from `roms/gxrom-k` in the folder of Calcseum, where Git ignores it. You need the right to use this file. Without it, these tests are skipped, as on GitHub, and that is no error. Never put a ROM into this repository. Git ignores files `*.rom`, and `npm run build` stops if one is in the folder `models`, but a file without this ending, such as `gxrom-k`, gets past both.

## Letters

The labels and the notice are paths, so that the browser loads no font. `extract-glyphs.py` takes the letters from the fonts Arimo and Tinos of the desktop plugin and writes them with their licences into this folder. Run it only if a label needs a letter that is missing, and add the letter in the script first. Signs such as ∠, ↵, the arrows, and the roots are drawn as paths of their own, as in the desktop plugin. The script needs [uv](https://docs.astral.sh/uv/) and Calcseum in the folder beside this repository, or in the one that `CALCSEUM` names:

```sh
uv run --no-project --with fonttools models/hp-48gx/extract-glyphs.py
```

The letters are under the SIL Open Font License, see the files `*.glyphs.licence.txt` beside the outlines.
