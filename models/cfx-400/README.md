# Casio CFX-400

The Casio CFX-400 from 1985, a watch with a scientific calculator, as a simulator: it shows the time, calculates with 12 digits and shows 8, calculates in other number bases, and has an alarm and a stopwatch, with their [sounds](#sound). It behaves and looks like the one in the desktop app of [Calcseum](https://github.com/dmaginas/Calcseum). The documents with all sources are there:

- [Behaviour](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-casio-cfx400/cfx400-behaviour.md): from the manual of Casio. This folder contains nothing of it.
- [Look](https://github.com/dmaginas/Calcseum/blob/main/_bmad-output/epic-casio-cfx400/cfx400-look.md): the measures and colours, taken from photos. "Calcseum" stands in the place of the logo.

The [README of Calcseum](https://github.com/dmaginas/Calcseum#casio-cfx-400) describes the buttons, the modes, and the computer keyboard.

| Path | Content |
|---|---|
| `cfx400-watch.ts` | The engine: it takes the keys and both times, reports the display and its tones, and gives what is to be kept. It knows nothing of the page and has no clock |
| `cfx400-calculator.ts`, `cfx400-base-n-calculator.ts`, `cfx400-functions.ts`, `cfx400-number.ts`, `cfx400-stopwatch.ts`, `cfx400-tones.ts`, `cfx400-kept-state.ts`, `key-function.ts`, `number-entry.ts`, `sexagesimal.ts` | The parts of the engine, one for each class of the C# engine, with the same names |
| `key.ts`, `display.ts` | The keys and the display: what the engine and the drawing share |
| `display-text.ts` | The display as a text, for screen readers and for the tests |
| `Cfx400.svelte` | Joins the engine, the drawing, and the sound: the time, the held keys, and the state |
| `watch-sound.ts` | Decides what is heard of a tone if the browser does not allow sound yet, the page is hidden, or the sound is off. [shared/sound](../../shared/sound) plays the tones |
| `wall-clock.ts`, `state-store.ts` | The local time, and the storage of the browser |
| `CaseDrawing.svelte`, `CalculatorKey.svelte`, `LiquidCrystalDisplay.svelte`, `Label.svelte`, and the modules beside them | The drawing |
| `computer-keyboard.ts` | The keys of the computer keyboard |
| `*.glyphs.ts` | The outlines of the letters, with the licence of their font beside them; `extract-glyphs.py` writes them |
| `main.ts` | The connection with Calcseum, with the author, the version, and the entry for the sound |
| `cases` | The test cases, a copy |
| `shared-cases.ts`, `test-edges.ts`, `page.ts` | Helpers for the tests |

## Time

- The watch shows the local time of the device, plus the difference that you set in the watch.
- The stopwatch does not follow the clock of the device. Whether it counts the sleep of the computer depends on the browser.
- A hidden page counts as not shown: no alarm begins, and none is made up later. An alarm that began before runs on by its 20 seconds. At the return, the time and the stopwatch are right. All held keys go up when the page is hidden.

## Sound

- The alarm beeps 4 times a second for 20 seconds, the hourly signal is one beep of 0.1 seconds, and the stopwatch beeps for 0.05 seconds at its start and its stop. A held in the alarm mode sounds the alarm. All tones have 2048 Hz. They are calculated: a square wave with the Web Audio API. There is no recording.
- `Sound` in the menu turns the sound off and on. The displays are the same without it. The choice counts for all models of this repository, and the browser keeps it under the name `calcseum-models.sound`, see the [guide](../../docs/guide.md#sound). If the browser refuses the storage, the choice stays until the page is closed or another model is chosen.
- A tone ends at once when you turn the sound off and when the page is hidden. If the alarm still runs when the sound is on and the page is visible again, its rest is heard. A signal or a beep does not come back.
- A browser allows sound only after an action of the user, and an alarm comes without one. So each click, touch, and key on the watch opens the sound output. If the browser allows the sound more than 0.5 seconds after the start of an alarm, only the rest is heard, and nothing of an alarm that is over. A signal or a beep waits up to a second after its end.
- After 30 seconds of silence, the sound output pauses. The next tone or key starts it again.
- If the browser cannot play sound, everything else works, without a message. There is no volume control.

## Kept state

The browser keeps the memory, the angle unit, the choice of 12 or 24 hours, the difference to the time of the device, and the alarm under the name `cfx-400.state`, as JSON:

```json
{"difference":300000,"is24Hour":true,"unit":"Deg","memory":"5E0","alarm":450,"isAlarmOn":true,"isSignalOn":false}
```

`difference` is in milliseconds, `alarm` in minutes of the day, and `memory` has all 12 digits. The names are those of the file of the desktop app, but its difference has another unit, so the two do not fit each other. A damaged state gives a new watch. With two windows, the last change stays. If the browser refuses the storage, the values stay until the page is closed, without a message.

## Limits

- After loading, the watch can stay silent until the first click, touch, or key on it. An alarm of this time shows no message. A key during an alarm that is not heard also only ends it.
- A phone with its screen off, and a window that the browser counts as hidden, sound nothing. So the watch is no alarm clock for the night.
- An iPhone that is set to silent stays silent.
- For a finger, the button C/ADJ has an area as large as MODE/AC, because it is tiny on a phone. The mouse needs the button itself and the case close to it.

## Test cases

`cases/cfx-400.json` is a copy of the file in `tests/cases` of Calcseum, so that the desktop app and this model pass the same cases. Each case names its source. Change the original first, then copy it. `npm run test:unit` fails while the files differ.

The tests `cfx400-*.test.ts` also repeat those of the C# engine that are not shared cases, with the same sources, and `drawing.test.ts`, `liquid-crystal-display.test.ts`, and `computer-keyboard.test.ts` those of the desktop plugin. Change both together. `watch-sound.test.ts` and `sound.e2e.ts` check what is heard, with a sound output that only records.

## Letters

The letters are outlines of the fonts Arimo and Tinos, under the SIL Open Font License, see `*.glyphs.licence.txt`. No font file is in the site. `extract-glyphs.py` writes the outlines from the fonts of the desktop plugin in Calcseum, which is beside this repository:

```sh
uv run --no-project --with fonttools models/cfx-400/extract-glyphs.py
```
