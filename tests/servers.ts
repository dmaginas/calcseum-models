import { spawn, spawnSync } from 'node:child_process';
import { cpSync, createReadStream, existsSync, globSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { build } from 'vite';
import { calcseum } from './calcseum.ts';
import { guideFiles, repository } from './guide.ts';

/**
 * Prepares and serves what the browser tests need, each part on an origin of its own:
 * the web app of Calcseum with its shipped list, a plain copy of `dist` on a PHP server, and the files of the guide in an
 * empty folder.
 */
const [calcseumPort, modelsPort, guidePort] = process.argv.slice(2).map(Number);
const web = join(calcseum, 'web');
const php = process.env.PHP ?? 'php';
const sites = join(repository, '.test-sites');
const app = join(sites, 'calcseum');
const models = join(sites, 'models');
const guide = join(sites, 'guide');

if (!existsSync(join(repository, 'dist'))) {
  throw new Error('Run "npm run build" first.');
}

if (!existsSync(join(web, 'node_modules'))) {
  throw new Error(`Calcseum is not ready in ${calcseum}. Clone it there, or name its folder in CALCSEUM, and run "npm ci" in its folder web.`);
}

rmSync(sites, { recursive: true, force: true });
cpSync(join(repository, 'dist'), models, { recursive: true });
const vite = join(web, 'node_modules/vite/bin/vite.js');
const { status } = spawnSync(process.execPath, [vite, 'build', '--outDir', app, '--emptyOutDir'], { cwd: web, stdio: 'inherit' });
if (status !== 0) {
  throw new Error('The build of Calcseum failed.');
}

// The shipped list, but with the models of this repository on the server of the tests.
const list = join(app, 'models.json');
const text = readFileSync(list, 'utf8');
const ownServer = 'https://calcseum-models.emaginasion.com';
if (!text.includes(`${ownServer}/`)) {
  throw new Error(`The list of Calcseum in ${calcseum} has no model of this repository. Is it up to date?`);
}

writeFileSync(list, text.replaceAll(ownServer, `http://127.0.0.1:${modelsPort}`));

// Pages that only the tests need, in a folder `test-…` of a model. They never get into `dist`.
const source = join(repository, 'models');
await build({
  configFile: false,
  root: source,
  base: './',
  logLevel: 'warn',
  plugins: [svelte({ configFile: false })],
  build: {
    outDir: models,
    emptyOutDir: false,
    rolldownOptions: { input: globSync('*/test-*/index.html', { cwd: source }).map((name) => join(source, name)) },
  },
});

for (const [name, text] of guideFiles) {
  mkdirSync(dirname(join(guide, name)), { recursive: true });
  writeFileSync(join(guide, name), text);
}

const engine = spawn(php, ['-S', `127.0.0.1:${modelsPort}`, '-t', models], { stdio: 'ignore' });
engine.on('error', () => fail(`PHP was not found as "${php}". Install it, or name the program in PHP.`));
let isReady = false;
engine.on('exit', () => isReady || fail('The PHP server ended.')); // At the end of the tests, it is stopped.
process.on('exit', () => engine.kill());
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => process.exit());
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const types: Record<string, string> = {
  '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png',
};

/** A simple web server: it sends the files as they are. */
const serve = (folder: string, port: number | undefined) =>
  createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    const file = normalize(join(folder, path.endsWith('/') ? `${path}index.html` : path));
    if (!file.startsWith(folder + sep) || !statSync(file, { throwIfNoEntry: false })?.isFile()) {
      response.writeHead(404).end();
      return;
    }

    response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(response);
  }).listen(port, '127.0.0.1');

serve(guide, guidePort);

// The tests start as soon as this one answers, so it waits for PHP.
while (!(await fetch(`http://127.0.0.1:${modelsPort}/licences.txt`).then(({ ok }) => ok, () => false))) {
  await new Promise((resolve) => setTimeout(resolve, 100));
}

isReady = true;
serve(app, calcseumPort);
