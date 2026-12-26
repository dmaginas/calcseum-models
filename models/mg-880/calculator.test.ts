import { expect, test } from 'vitest';
import cases from './cases/mg-880.json';
import { mg880Keys } from './key';
import { Player } from './player';
import { checkDisplays, type SharedCase } from './shared-cases';

/**
 * The tests in the code name their source as mg880-behaviour.md does. The numbers of the requirements are those of
 * epic-casio-mg880.
 */
const all: SharedCase[] = cases;

/** The C# engine passes the same cases, see tests/Calcseum.CasioMg880.Tests in the repository Calcseum. */
test.each(all)('$group, $source: $steps', (row) => checkDisplays(row));

/** Notices when cases are lost. New ones may be added. */
test('the shared cases are complete and name their group and source', () => {
  expect(all.length).toBeGreaterThanOrEqual(120);
  expect(all.filter(({ group, source }) => !group?.trim() || !source?.trim())).toEqual([]);
});

/** Invented broken cases: a wrong display, an unknown key, and no display. */
test.each([
  ['4-6=[-3.]', 'shows -2.'],
  ['4X6=[-2.]', 'unknown key'],
  ['4-6=[-2.]X', 'unknown key'],
  ['4-6=', 'no display'],
])('the broken case %s fails and is named', (steps, problem) => {
  const check = () => checkDisplays({ group: 'Group', source: 'source', steps });
  expect(check).toThrow(`Group, source: ${steps}`);
  expect(check).toThrow(problem);
});

test('there are 23 different keys', () => expect(new Set(mg880Keys).size).toBe(23));

/** REQ-04. Own choice: E is in the first position, and the number at the right end. */
test('an error uses all 8 positions', () => {
  const player = new Player();
  player.press('6', '÷', '0', '=');
  expect(player.display).toBe('E      0.');
});

/** REQ-04. H-1 p. 6, CQ-1 p. 14: only AC. GAME: own choice. */
test('only AC ends an error', () => {
  const player = new Player();
  player.press('5', 'M+', '÷', '0', '=');
  for (const key of mg880Keys.filter((key) => key !== 'AC')) {
    player.press(key);
    expect(player.display, key).toBe('E      0.');
    expect(player.game.hasMemory, key).toBe(true);
  }

  player.press('AC');
  expect(player.display).toBe('       0.');
  expect(player.game.hasMemory).toBe(false);
  player.press('4', '=');
  expect(player.display).toBe('       4.');
});

/** REQ-02, REQ-19. Own choice: GAME ends the calculation. Collector page: it clears the memory. */
test('GAME ends the calculation, and AC leads back', () => {
  const player = new Player('15');
  player.press('5', 'M+', '2', '+', '+');
  expect(player.game.hasConstant).toBe(true);
  player.startGame();
  expect(player.display).toBe('0≡     1');
  expect(player.game.hasConstant).toBe(false);
  expect(player.game.hasMemory).toBe(false);

  player.press('.');
  expect(player.display).toBe('1≡     1');
  player.press('+');
  expect(player.display).toBe('        ');
  player.waitUntilLit();
  expect(player.display).toBe('1≡      ');

  player.press('AC');
  expect(player.display).toBe('       0.');
  player.press('MR');
  expect(player.display).toBe('       0.');
  player.press('3', '=');
  expect(player.display).toBe('       3.'); // 2 + is gone.
});

/** INV-3: two calculators do not share anything. */
test('calculators are independent', () => {
  const first = new Player();
  const second = new Player();
  first.press('1', '2', 'M+', '+', '3');
  second.press('1', '÷', '0', '=');
  first.press('=');
  expect(first.display).toBe('      15.');
  expect(second.display).toBe('E      0.');
  expect(second.game.hasMemory).toBe(false);
});
