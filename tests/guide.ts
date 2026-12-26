import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const repository = join(import.meta.dirname, '..');

export const read = (path: string) => readFileSync(join(repository, path), 'utf8').replaceAll('\r\n', '\n');

export const guide = read('docs/guide.md');

/** The texts of the files by their names in the guide. */
export const guideFiles = new Map(
  [...guide.matchAll(/^\*\*File `([^`]+)`\*\*\n\n```\w+\n(.*?)^```$/gms)].map(([, name, text]) => [name!, text!]),
);

/** The list `models.json` of the guide. */
export const guideList = JSON.parse(/^```json\n(.*?)^```$/ms.exec(guide)![1]!) as { models: { name: string; url: string }[] };
