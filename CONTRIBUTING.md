# Contributing

You may bring a calculator into this repository with a pull request. The [guide](docs/guide.md) shows how to write one. Open an [issue](https://github.com/dmaginas/calcseum-models/issues) first if you are not sure whether your model fits. If you prefer to keep your code, you can also [run the model on your own server](docs/guide.md#how-a-model-gets-into-calcseum).

## Conditions for a pull request

- **Licence:** you publish your contribution under the [MIT licence](LICENSE) of this repository.
- **Own code and own drawing:** you made both yourself. If you use a library or a font, its licence has to allow it, and the pull request names it. The build adds the licence of an npm library to the site by itself; for letters of a font, see below. Take no code from emulators of others.
- **No logo** of a manufacturer, also not in the drawing or the icon.
- **No ROM,** firmware, scan, photo, or manual, also not in the tests.
- **Tests with sources:** each test case for the behaviour of a real calculator names its source, for example the page of the manual or a measurement on the device. Do not invent expected values. An invented calculator needs no source.
- **All tests pass:** `npm test`, with yours. GitHub runs them for each pull request.

## Your model

- One folder in `models`, in lower case, with an `index.html`. The build finds it by itself. Change nothing outside of this folder, or say why.
- The engine is a file of its own that knows nothing of the page and has no global state, so that it can be tested without a browser. The tests stand beside it as `*.test.ts`.
- Use `shared/calcseum.js` for the messages.
- Plain JavaScript, TypeScript, and Svelte 5 work without a change of the build. [models/hp-35](models/hp-35) shows the latter two.
- Font files are not allowed, and the build stops if it finds one. Use the fonts of the system, or draw the letters as paths in a module `*.glyphs.ts`, with the licence of the font beside it in `*.glyphs.licence.txt`. The build adds this licence to the site.
- If the desktop app of Calcseum has the same calculator, copy its test cases from `tests/cases` there into the folder `cases` of your model, without a change. The tests compare both.
- The model reports your name as its author, and its version. Raise the version with each change of the model. Calcseum shows both on the label, and it does not show a model without them.
- Nothing is loaded from other servers, and nothing is sent to them.
- All models of this repository share one storage in the browser. Begin each name in `localStorage` and each name of a database in IndexedDB with the name of your folder, and do not touch the names of the others. The only exception is the common choice for the [sound](docs/guide.md#sound). Set no cookies.
- The pull request contains the [entry for the list](docs/guide.md#the-entry-in-the-list) in its description. The owner enters it after the publication.

## Test

[README.md](README.md#build-and-test) says what you need. `npm run check` and `npm run test:unit` are fast and enough while you work.

The owner reviews each pull request, decides whether the model is accepted, and publishes the site by hand.
