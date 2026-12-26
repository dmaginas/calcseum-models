# calcseum-models

Calculator models for the web version of [Calcseum](https://github.com/dmaginas/Calcseum), which shows real pocket calculators in a museum showcase.

Each model is a web page of its own. Calcseum shows it in a sandboxed frame and exchanges a few messages with it, so a model can be written with any tools, by anybody, and even calculate on a server.

**[Write a calculator](docs/guide.md)**: the guide leads from an empty folder to a calculator in the showcase. [CONTRIBUTING.md](CONTRIBUTING.md) has the conditions for a pull request.

| Path | Content |
|---|---|
| [models/example](models/example) | An invented calculator in plain HTML and JavaScript. The guide explains it |
| [models/php-example](models/php-example) | The same with an engine in PHP on the server |
| [shared/calcseum.js](shared/calcseum.js) | The messages with Calcseum, for all models |
| [docs/guide.md](docs/guide.md) | The guide for authors: messages, server, admission |
| [server/.htaccess](server/.htaccess) | Rules for the web server: only Calcseum may show the models in a frame |

## Build and test

You need [Node.js](https://nodejs.org) 24 or newer and [PHP](https://www.php.net) 8.1 or newer. The browser tests show the models in the real web app, so they also need Calcseum in the folder beside this one:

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
| `npm run check` | Checks the types |
| `npm run test:unit` | Tests the engines and the guide, fast |
| `npm run build` | Builds the site into `dist` |
| `npm run test:browser` | Tests the built site in the showcase; build it first |

Two variables of the environment name other places: `CALCSEUM` the folder of Calcseum, and `PHP` the PHP program if it is not in the `PATH`.

## Upload

The site belongs on a server of another origin than Calcseum, for example on a subdomain. Copy the content of `dist` there, with the hidden file `.htaccess`, and delete the old content first. Nothing has to be configured on an Apache server that has the module `mod_headers` and allows `.htaccess` files. Another web server ignores `.htaccess`; give it the same headers in its own configuration. The PHP example needs PHP on the server, all others only send files.

If Calcseum has another address than `emaginasion.com`, change it in `server/.htaccess` before the build.

A model appears when it is in the list `models.json` of Calcseum, without a new build there. The model itself reports its author and its version, and the label in the showcase shows them with the address of the list. The entries of the examples:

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

This repository contains no ROMs and no logos of manufacturers. Calcseum is an independent project and is not connected with any calculator manufacturer.
