import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { build, resolveConfig } from 'vite';
import { noRoms } from './no-roms';

/** INV-1 */
const repository = import.meta.dirname;
let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'calcseum-'));
  mkdirSync(join(folder, 'model/deeper'), { recursive: true });
  writeFileSync(join(folder, 'index.html'), '<p>A model</p>');
});

afterEach(() => rmSync(folder, { recursive: true }));

const buildSite = () =>
  build({ root: folder, configFile: false, logLevel: 'silent', build: { write: false }, plugins: [noRoms(folder)] });

test.each(['own.rom', 'model/deeper/OWN.ROM'])('the file %s stops the build', async (name) => {
  writeFileSync(join(folder, name), 'invented');
  await expect(buildSite()).rejects.toThrow(/A ROM must not be in the folder of the models.*own\.rom/i);
});

test('without a ROM the build goes on', async () => {
  writeFileSync(join(folder, 'model/rom.ts'), '');
  await expect(buildSite()).resolves.toBeDefined();
});

test('the build of the site looks for ROMs', async () => {
  const { plugins } = await resolveConfig({ configFile: join(repository, 'vite.config.ts') }, 'build');
  expect(plugins.map(({ name }) => name)).toContain('calcseum-models-no-roms');
}, 30_000);

test('Git ignores a ROM', () => {
  // Linux tells upper and lower case apart, so the test does it everywhere.
  const isIgnored = (name: string) =>
    spawnSync('git', ['-c', 'core.ignorecase=false', 'check-ignore', '--quiet', name], { cwd: repository }).status === 0;
  expect(isIgnored('models/hp-35/own.rom')).toBe(true);
  expect(isIgnored('models/hp-35/OWN.ROM')).toBe(true);
  expect(isIgnored('models/hp-35/rom.ts')).toBe(false);
});
