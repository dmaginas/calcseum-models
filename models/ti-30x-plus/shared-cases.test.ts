import { expect, test } from 'vitest';
import content from './cases/ti-30x-plus.json';
import * as Constants from './constants';
import { check, readCases } from './shared-cases';

/** The shared cases, which come from Calcseum; the C# engine passes the same ones, see `readCases`. */
const cases = readCases(content);

test.each(cases)('$group, $source: $steps', ({ group, source, steps }) => {
  check(`${group}, ${source}`, steps);
}, 60_000); // Some cases have several sums of 10000 terms, and the tests run beside each other.

/** INV-2: each case names its group and its source. */
test('the cases are complete and named', () => {
  expect(cases.filter(({ group }) => group.trim() === '')).toEqual([]);
  expect(cases.filter(({ source }) => !/^(G p\. \d|G [A-Z]|D\d|NIST SP 811|Own choice: )/.test(source))).toEqual([]);
});

const countOf = (group: string) => cases.filter((row) => row.group === group).length;

/**
 * INV-2: the examples of the guidebook for the stories 1 to 5 and 9 to 24 are all there, rows that belong together in one
 * case. The table Values of story 19 has one case for each input, and further ones that fill a list; the group holds no
 * own choices.
 */
test.each([
  // The 35 rows of the table Examples, some of them together in one case.
  ['REQ-02, 03, 05, 09, 12 Examples', 30],
  // The 11 rows for story 2, each with its toggle in one case.
  ['REQ-12, 13 Examples', 6],
  // The 7 rows for story 10, one chain of "then" in two cases.
  ['REQ-14 Examples', 2],
  // The 16 rows for story 11, the chains of "then" together.
  ['REQ-11 Examples', 5],
  // The 13 rows for story 12, one "then" in the case before it.
  ['REQ-04, 05 Examples', 12],
  // The 28 rows for story 9, the chains of "then" together.
  ['REQ-08, 09 Examples', 9],
  // The 5 rows for story 13, each "then" in the case before it.
  ['REQ-08, 09 Examples of story 13', 3],
  // The 18 rows for story 14, some of them together in one case.
  ['REQ-08, 09 Examples of story 14', 11],
  // The 8 rows for story 15, the chains of "then" together.
  ['REQ-08, 09 Examples of story 15', 3],
  // The 12 rows for story 3, the chains of "then" together.
  ['REQ-08, 16 Examples', 8],
  // The 15 rows for story 16, the chains of "then" together.
  ['REQ-15 Examples', 4],
  // The 7 rows for story 17, the chains of "then" together.
  ['REQ-15 Examples of story 17', 2],
  // The 10 rows for story 18, the chains of "then" together.
  ['REQ-16 Examples of story 18', 2],
  // The 7 rows for story 20, the chains of "then" together.
  ['REQ-16 Examples of story 20', 2],
  // The 5 rows for story 19 are one chain of "then".
  ['REQ-17 Examples', 1],
  // The 16 rows for story 4, the chains of "then" together.
  ['REQ-18 Examples', 3],
  // The 11 rows for story 21 are one chain of "then".
  ['REQ-19 Examples', 1],
  // The 8 rows for story 22, the chains of "then" and of clear together.
  ['REQ-22 Examples', 2],
  // The 7 rows for story 23 are one chain of "then".
  ['REQ-33 Examples', 1],
  // The 9 rows for story 5, the chain of "then" together.
  ['REQ-21 Examples', 8],
  // The 11 rows for story 24, the chains of "then" together.
  ['REQ-20 Examples', 5],
  ['REQ-17 Values', 30],
])('the group %s has at least %i cases', (group, atLeast) => {
  expect(countOf(group)).toBeGreaterThanOrEqual(atLeast);
});

/** INV-2: one for each pair of units, and one for the temperatures. */
test('each constant and each conversion has its case', () => {
  expect(countOf('REQ-22 Values of the constants')).toBe(Constants.all().length);
  expect(countOf('REQ-22 Values of the conversions')).toBe(19);
});

/** INV-2: a case without a source, or with another field missing or added, fails while the file is read. */
test.each([
  { group: 'Group', steps: '1 enter [1|1]' },
  { group: 'Group', source: null, steps: '1 enter [1|1]' },
  { source: 'D1', steps: '1 enter [1|1]' },
  { group: 'Group', source: 'D1', steps: '1 enter [1|1]', expected: '1' },
])('the case %j with a missing or an added field is not read', (row) => {
  expect(() => readCases([row])).toThrow(TypeError);
});

/** Invented broken cases: a wrong result, an unknown key, and no check. */
test.each([
  ['1 + 2 enter [1+2|4]', 'shows 1+2|3'],
  ['1 ? 2 enter [1+2|3]', 'unknown key'],
  ['1 + 2 enter [1+2|3] ?', 'unknown key'],
  ['1 + 2 enter', 'no check'],
])('the broken case %s fails and is named', (steps, problem) => {
  const run = () => check('Group, source', steps);
  expect(run).toThrow(`Group, source: ${steps}`);
  expect(run).toThrow(problem);
});
