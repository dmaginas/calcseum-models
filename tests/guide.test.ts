import { existsSync, globSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { guide, guideFiles, read, repository } from './guide.ts';

/** REQ-38 */
test('the guide has all files of the example, as they are in the repository', () => {
  const files = globSync('models/example/*', { cwd: repository }).map((name) => name.replaceAll('\\', '/'));
  const isForTests = (name: string) => name.endsWith('.test.ts') || name.startsWith('models/example/test-');
  const needed = [...files.filter((name) => !isForTests(name)), 'shared/calcseum.js'];
  expect([...guideFiles.keys()].sort()).toEqual(needed.sort());
  for (const [name, text] of guideFiles) {
    expect(text, name).toBe(read(name));
  }
});

/** REQ-38 */
test('the guide describes each message', () => {
  const table = guide.split('## The messages\n')[1]!.split('\n## ')[0]!;
  const types = [...table.matchAll(/^\| `(\w+)` \| \w/gm)].slice(1).map(([, type]) => type);
  expect(types).toEqual(['start', 'keydown', 'keyup', 'release', 'choose', 'file', 'ready', 'update', 'forget', 'save']);
  const code = read('shared/calcseum.js');
  for (const type of types) {
    expect(code).toContain(`'${type}'`);
  }
});

/** REQ-27 and REQ-28 of epic-hp-48gx */
test('the guide shows an entry for once and a file to save, each with an example', () => {
  const findExamples = (start: string) => {
    const section = guide.split(`${start}\n`)[1]!.split(/\n##+ /)[0]!;
    return [...section.matchAll(/^```js\n(.*?)^```$/gms)].map(([, code]) => code).join('');
  };
  expect(findExamples('\n### A file for once')).toContain("file: 'once'");
  expect(findExamples('\n## A file for the user')).toContain('update.saveFile(new File(');
});

const findHeadings = (text: string) =>
  [...text.matchAll(/^#+ (.+)$/gm)].map(([, title]) => title!.toLowerCase().replaceAll(' ', '-'));

test('the links of the documents lead to files and headings', () => {
  const documents = [
    ['docs', 'guide.md'], ['.', 'README.md'], ['.', 'CONTRIBUTING.md'], ['models/hp-35', 'README.md'], ['models/mg-880', 'README.md'],
    ['models/el-531th', 'README.md'], ['models/hp-48gx', 'README.md'], ['models/cfx-400', 'README.md'],
    ['models/ti-30x-plus', 'README.md'],
  ] as const;
  for (const [folder, name] of documents) {
    const text = read(join(folder, name));
    for (const [, target] of text.matchAll(/\]\((?!https?:)([^)]+)\)/g)) {
      const [path, heading] = target!.split('#') as [string, string?];
      const file = path === '' ? join(folder, name) : join(folder, path);
      expect(existsSync(join(repository, file)), `${name}: ${target}`).toBe(true);
      if (heading) {
        expect(findHeadings(read(file)), `${name}: ${target}`).toContain(heading);
      }
    }
  }
});

/** The frame stays empty if a header of the main site is passed on, or if one of its two addresses is missing. */
test('the web server allows the frame for both addresses of Calcseum', () => {
  const rules = read('server/.htaccess');
  expect(rules).toContain('"frame-ancestors https://emaginasion.com https://www.emaginasion.com"');
  expect(rules).toMatch(/^Header always unset X-Frame-Options$/m);
  expect(rules).toMatch(/^Header unset X-Frame-Options$/m);
});

/** Without the rule, a browser guesses how long a page stays current, and visitors see the old version after an upload. */
test('browsers ask each time whether a page is still current', () => {
  expect(read('server/.htaccess').replaceAll('\r\n', '\n'))
    .toContain('<FilesMatch "\\.html$">\n  Header set Cache-Control "no-cache"\n</FilesMatch>');
});
