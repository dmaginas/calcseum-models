import { expect, test } from 'vitest';
import { DotFont } from './dot-font';
import { Entry } from './entry';
import { check, checkOn, press } from './shared-cases';
import { Ti30xCalculator } from './ti30x-calculator';

/** The variables of story 10 (section Variables of ti30x-behaviour.md) where the shared file is too short. */

/** REQ-14, the check of the story (p. 12). */
test('15 sto→ x enter, then 2nd [recall] enter x² enter gives 15² with 225', () => {
  check(
    'G p. 12', '15 sto→ x enter [15→x|15] 2nd recall <RECALL VAR; 1:x=15; 2:y=0; 3↓z=0> enter [15] x² enter [15²|225]');
});

/** Own choice of story 1, for a recall. */
test('a paste that makes the entry too long shows Expression is too long', () => {
  const calculator = check(
    'Own choice: a paste is refused as for the history', '2 ÷ 3 sto→ x enter [2/3→x|0.666666667]');
  press(calculator, '1'.repeat(Entry.largestSize - 5));
  checkOn(
    calculator, 'Own choice: a paste is refused as for the history', '2nd recall 1 <Error; Expression; is too long; >');
});

/** REQ-14, INV-3. */
test('the eight variables are kept for each calculator on its own', () => {
  const first = check('G p. 12', '7 sto→ x enter [7→x|7]');
  const second = check('G p. 6: each variable is 0 at the start', 'x enter [x|0]');

  checkOn(first, 'G p. 13', 'x enter [x|7]');
  checkOn(second, 'G p. 6', '2nd recall <RECALL VAR; 1:x=0; 2:y=0; 3↓z=0>');
});

/** D28 and own choices: a result in one line of RECALL VAR, as the dot font draws it. */
test.each([
  ['n/d 1 ▼ 3', '1/3'],
  ['2nd √ 8', '2√2'],
  ['n/d 1 + 2nd √ 2 ▶ ▼ 2', '(1+√2)/2'],
  ['n/d π ▼ 2 ▶ + n/d π ▼ 3', '5π/6'],
  ['(−) n/d 2 ▼ 3', '⁻2/3'],
  ['1 − 2nd √ 8', '1-2√2'],
  ['2 ÷ 3 EE (−) 20', '6.666666667ᴇ19'],
])('RECALL VAR shows %s as %s', (keys, shown) => {
  const calculator = press(new Ti30xCalculator(), `${keys} ▶ ▶ ▶ sto→ x enter 2nd recall`);

  expect(calculator.screen.lines[1]).toBe(`1:x=${shown}`.replaceAll('⁻', '-').replaceAll('ᴇ', 'E'));
  expect([...shown].filter((character) => !DotFont.canDraw(character))).toEqual([]);
});
