import { describe, expect, test } from 'vitest';
import cases from './cases/hp-35.json';
import { Hp35Calculator } from './calculator';
import { hp35Keys } from './key';
import { parse, type SharedCase, shorten } from './shared-cases';

const all: SharedCase[] = cases;

/** The C# engine passes the same cases, see tests/Calcseum.Hp35.Tests in the repository Calcseum. */
describe('shared cases', () => {
  test.each(all)('$group, $source: $keys', ({ keys, displays, display }) => {
    const calculator = new Hp35Calculator();
    const actual = [readDisplay(calculator)];
    for (const key of parse(keys)) {
      calculator.press(key);
      actual.push(readDisplay(calculator));
    }

    expect(displays === undefined, 'a case has either displays or display').toBe(display !== undefined);
    if (displays !== undefined) {
      expect(actual.slice(-displays.split(' ').length).join(' ')).toBe(displays);
    } else {
      expect(calculator.display).toBe(display);
    }
  });
});

/** Notices when cases are lost. New ones may be added. */
test('the shared cases are complete and name their source', () => {
  expect(all.length).toBeGreaterThanOrEqual(300);
  expect(all.filter(({ display }) => display !== undefined).length).toBeGreaterThanOrEqual(5);
  expect(all.filter(({ source }) => !source?.trim())).toEqual([]);

  const afterAnError = all.filter(({ group }) => group === 'EveryKeyEndsTheBlinking');
  expect(afterAnError.map(({ keys }) => parse(keys).at(-1)).sort()).toEqual([...hp35Keys].sort());
});

/** INV-3: two calculators do not share anything. */
test('calculators are independent', () => {
  const first = new Hp35Calculator();
  const second = new Hp35Calculator();
  parse('12 ↑ 3').forEach((key) => first.press(key));
  parse('1 ↑ 0 ÷').forEach((key) => second.press(key));
  first.press('+');

  expect(readDisplay(first)).toBe('15.');
  expect(readDisplay(second)).toBe('*0.');
});

test('there are 35 different keys', () => expect(new Set(hp35Keys).size).toBe(35));

/** The display without dark positions. */
function readDisplay({ display, isBlinking }: Hp35Calculator): string {
  return shorten(display, isBlinking);
}
