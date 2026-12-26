import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { licences } from './licences.ts';
import { noRoms } from './no-roms.ts';

const repository = import.meta.dirname;
const models = join(repository, 'models');

/** Copies what the build does not understand: the PHP engines and the rules for the web server. */
function copyFiles(): Plugin {
  const files = [
    ...globSync('**/*.php', { cwd: models }).map((name) => [name.replaceAll('\\', '/'), join(models, name)]),
    ['.htaccess', join(repository, 'server/.htaccess')],
  ] as [name: string, file: string][];
  return {
    name: 'calcseum-models-files',
    apply: 'build',
    generateBundle() {
      for (const [fileName, file] of files) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(file) });
      }
    },
  };
}

/** Each folder of `models` with an `index.html` becomes a folder of the site. */
export default defineConfig({
  root: models,
  base: './', // Relative paths, so that the built folder works at any place.
  plugins: [svelte({ configFile: false }), noRoms(models), copyFiles(), licences(repository, join(repository, 'node_modules'))],
  server: { port: 5180, fs: { allow: [repository] } }, // `shared` and the libraries are beside `models`.
  build: {
    outDir: join(repository, 'dist'),
    emptyOutDir: true,
    modulePreload: { polyfill: false }, // All current browsers can do it themselves.
    rolldownOptions: { input: globSync('*/index.html', { cwd: models }).map((name) => join(models, name)) },
  },
  test: {
    root: repository,
    include: ['*.test.ts', '{shared,models,tests}/**/*.test.ts'],
  },
});
