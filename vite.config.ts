import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const repository = import.meta.dirname;
const models = join(repository, 'models');

/** Copies what the build does not understand: the PHP engines, the rules for the web server, and the licence. */
function copyFiles(): Plugin {
  const files = [
    ...globSync('**/*.php', { cwd: models }).map((name) => [name.replaceAll('\\', '/'), join(models, name)]),
    ['.htaccess', join(repository, 'server/.htaccess')],
    ['licence.txt', join(repository, 'LICENSE')],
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
  plugins: [copyFiles()],
  build: {
    outDir: join(repository, 'dist'),
    emptyOutDir: true,
    modulePreload: { polyfill: false }, // The code of a library would need its licence in the site.
    rolldownOptions: { input: globSync('*/index.html', { cwd: models }).map((name) => join(models, name)) },
  },
  test: {
    root: repository,
    include: ['{shared,models,tests}/**/*.test.ts'],
  },
});
