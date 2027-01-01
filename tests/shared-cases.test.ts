import { existsSync, globSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { expect, test } from 'vitest';
import { calcseum } from './calcseum.ts';
import { repository } from './guide.ts';

/**
 * REQ-44: the desktop app and the web model pass the same cases. The originals are in Calcseum, and `cases` in the
 * folder of a model, or of a library in `shared`, has the copies.
 */
const originals = join(calcseum, 'tests/cases');
const copies = globSync(['models/*/cases/*.json', 'shared/*/cases/*.json'], { cwd: repository })
  .map((name) => name.replaceAll('\\', '/'))
  .sort();

/** Git can change the ends of the lines. */
const read = (file: string) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');

test('Calcseum is there, and the HP-35, the CFX-400, the TI-30X Plus, and the Saturn have their cases', () => {
  expect(
    existsSync(originals),
    `The test cases of Calcseum are not in ${originals}. Clone Calcseum beside this repository, or name its folder in CALCSEUM`,
  ).toBe(true);
  expect(copies).toEqual(expect.arrayContaining(
    [
      ...['hp-35-functions', 'hp-35-rom', 'hp-35'].map((name) => `models/hp-35/cases/${name}.json`),
      'models/cfx-400/cases/cfx-400.json',
      'models/ti-30x-plus/cases/ti-30x-plus.json',
      'shared/saturn/cases/saturn.json',
    ],
  ));
});

test.each(copies)('%s is the same as in Calcseum', (copy) => {
  const original = join(originals, basename(copy));
  expect(existsSync(original), `${original} is missing`).toBe(true);
  expect(read(join(repository, copy)) === read(original), `${copy} differs from ${original}. Copy the original`).toBe(true);
});

test.each([...new Set(copies.map((copy) => dirname(dirname(copy))))])('%s has all cases of Calcseum', (folder) => {
  const names = globSync(`${basename(folder)}{,-*}.json`, { cwd: originals });
  expect(copies).toEqual(expect.arrayContaining(names.map((name) => `${folder}/cases/${name}`)));
});
