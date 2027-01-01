# calcseum-models

Calculator models for the web version of [Calcseum](https://github.com/dmaginas/Calcseum), which shows real pocket calculators in a museum showcase.

Each model is a web page of its own. Calcseum shows it in a sandboxed frame and exchanges a few messages with it, so a model can be written with any tools, by anybody, and even calculate on a server.

**[Write a calculator](docs/guide.md)**: the guide leads from an empty folder to a calculator in the showcase. [CONTRIBUTING.md](CONTRIBUTING.md) has the conditions for a pull request.

| Path | Content |
|---|---|
| [models/hp-35](models/hp-35) | The HP-35 from 1972, with TypeScript and Svelte: a simulator, or an emulator with a [ROM file of the user](models/hp-35/README.md#rom-file). Calcseum shows it at the first visit |
| [models/mg-880](models/mg-880) | The Casio MG-880 from 1980, with TypeScript and Svelte: a calculator with the game Digital Invader, a melody mode, and sound |
| [models/hp-48gx](models/hp-48gx) | The HP 48GX from 1993, with TypeScript and Svelte: an emulator of the original program, on the Saturn of `shared/saturn`, with a [ROM file of the user](models/hp-48gx/README.md#rom-file), the drawing and the computer keyboard of the desktop app, and [a memory that the browser keeps](models/hp-48gx/README.md#kept-memory), with the [tones of its beeper](models/hp-48gx/README.md#sound). It [loads and saves objects as files](models/hp-48gx/README.md#objects-as-files) and takes [memory cards](models/hp-48gx/README.md#memory-cards). Without a ROM file, it shows a notice |
| [models/el-531th](models/el-531th) | The Sharp EL-531TH of the 2010s, with TypeScript and Svelte: a scientific calculator with whole equations, functions, fractions, times, number bases, and statistics |
| [models/cfx-400](models/cfx-400) | The Casio CFX-400 from 1985, with TypeScript and Svelte: a watch with a scientific calculator, other number bases, an alarm, and a stopwatch, with their [sounds](models/cfx-400/README.md#sound), and [a state that the browser keeps](models/cfx-400/README.md#kept-state) |
| [models/ti-30x-plus](models/ti-30x-plus) | The TI-30X Plus MathPrint from 2018, with TypeScript and Svelte: a school calculator that shows fractions, roots, and powers as in a textbook, with exact results, lists, statistics, a function table, complex numbers, and number bases, and [a state that the browser keeps](models/ti-30x-plus/README.md#kept-state) |
| [models/example](models/example) | An invented calculator in plain HTML and JavaScript. The guide explains it |
| [models/php-example](models/php-example) | The same with an engine in PHP on the server |
| [shared/calcseum.js](shared/calcseum.js) | The messages with Calcseum, for all models |
| [shared/saturn](shared/saturn) | The Saturn processor of the HP 48GX in TypeScript, without a memory map, display, or keys. It gives the same results as `src/Calcseum.Saturn` of Calcseum and passes its cases in `cases` |
| [shared/sound](shared/sound) | The sound output of the MG-880, the HP 48GX, and the CFX-400: calculated tones with the Web Audio API, and the common choice of the user for the sound |
| [docs/guide.md](docs/guide.md) | The guide for authors: messages, sound, server, admission |
| [server/.htaccess](server/.htaccess) | Rules for the web server: only Calcseum may show the models in a frame, and browsers ask for a new version of each page |

## Build and test

You need [Node.js](https://nodejs.org) 24 or newer and [PHP](https://www.php.net) 8.1 or newer. The tests compare the test cases of the HP-35, the MG-880, the EL-531TH, the HP 48GX, the CFX-400, and the TI-30X Plus with those of Calcseum, and show the models in the real web app. So they also need a current Calcseum in the folder beside this one:

```sh
git clone https://github.com/dmaginas/Calcseum.git
git clone https://github.com/dmaginas/calcseum-models.git
cd Calcseum/web
npm ci
cd ../../calcseum-models
npm ci
npx playwright install chromium firefox webkit
npm test
```

| Command | What it does |
|---|---|
| `npm run dev` | Shows the models while you work on them, for example `http://localhost:5180/hp-35/`; a change appears at once. The PHP example does not work there |
| `npm run check` | Checks the types |
| `npm run test:unit` | Tests the engines and the guide, and compares the test cases with Calcseum, fast |
| `npm run build` | Builds the site into `dist` |
| `npm run test:browser` | Tests the built site in the showcase; build it first |

To see a model in the showcase while you work on it, run `npm run dev` here and in the folder `web` of Calcseum. For that time, replace `https://calcseum-models.emaginasion.com` in `Calcseum/web/public/models.json` with `http://localhost:5180`, in `ownServers` too. Do not commit this change.

The files in `models/hp-35/cases`, `models/mg-880/cases`, `models/el-531th/cases`, `models/hp-48gx/cases`, `models/cfx-400/cases`, `models/ti-30x-plus/cases`, and `shared/saturn/cases` are copies. The originals are in `tests/cases` of Calcseum: change them there first, then copy them. The tests fail while they differ. GitHub compares with the branch `main` of Calcseum, so push Calcseum first.

To measure the speed of the Saturn processor by hand, run `npx vite shared/saturn/throughput --host` and open the address that it shows, also on a phone in the same network. The page runs a loop for one second and shows the GX units per second; at least 16 million are needed. It is not part of the site.

Some unit tests of the HP-35 need its original program, version 2. They read it from `roms/hp-35-v2.rom` in the folder of Calcseum, in the form that the [README of the HP-35](models/hp-35/README.md#form-of-the-file) describes. You need the right to use this file. Without it, these tests are skipped, as on GitHub, and that is no error. In the same way, the tests of the HP 48GX with its original program, revision K, read `roms/gxrom-k` of Calcseum, see the [README of the HP 48GX](models/hp-48gx/README.md#test-cases). Never put a ROM into this repository: Git ignores files `*.rom`, and `npm run build` stops if one is in the folder `models`.

Two variables of the environment name other places: `CALCSEUM` the folder of Calcseum, and `PHP` the PHP program if it is not in the `PATH`.

## Upload

The site belongs on a server of another origin than Calcseum, for example on a subdomain. Copy the content of `dist` there, with the hidden file `.htaccess`, and delete the old content first. Nothing has to be configured on an Apache server that has the module `mod_headers` and allows `.htaccess` files. Another web server ignores `.htaccess`; give it the same headers in its own configuration. The PHP example needs PHP on the server, all others only send files.

The build writes `licences.txt` into the site: the licence of this repository, of each library whose code is in the site, and of each font whose letters are in it. It stops if one is missing.

**Order:** upload this site first, and then the site of Calcseum with its `models.json`. Otherwise the list names a model that is not there yet, and a visitor sees a message in its place.

If Calcseum has another address than `emaginasion.com`, change it in `server/.htaccess` before the build.

A model appears when it is in the list `models.json` of Calcseum, without a new build there. The model itself reports its author and its version, and the label in the showcase shows them with the address of the list. The [shipped list](https://github.com/dmaginas/Calcseum/blob/main/web/public/models.json) has the HP-35, the MG-880, the HP 48GX, the EL-531TH, the CFX-400, and the TI-30X Plus, but not the examples. Their entries:

```json
{
  "name": "Example", "year": "2026",
  "url": "https://calcseum-models.emaginasion.com/example/",
  "width": 300, "height": 400, "startHeight": 500
}
```

```json
{
  "name": "PHP example", "year": "2026",
  "url": "https://calcseum-models.emaginasion.com/php-example/",
  "width": 300, "height": 400, "startHeight": 500
}
```

## License

[MIT](LICENSE) © 2026 Dimos Maginas. The licence does not cover the name "Calcseum".

The letters on the HP-35, the HP 48GX, and the CFX-400 are outlines of the fonts Arimo and Tinos, under the [SIL Open Font License](models/hp-35/arimo.glyphs.licence.txt). Those on the EL-531TH and the TI-30X Plus are outlines of Source Sans 3 and Source Serif 4, under the [SIL Open Font License](models/el-531th/source-sans-3-regular.glyphs.licence.txt) too. Those on the MG-880 are our own drawing.

This repository contains no ROMs and no logos of manufacturers. You need the right to use a ROM file that you choose. Calcseum is an independent project and is not connected with any calculator manufacturer.
