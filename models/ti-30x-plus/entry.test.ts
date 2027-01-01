import { expect, test } from 'vitest';
import { lineHeight, screenWidth } from './screen';
import { check, press, readNewestPair } from './shared-cases';
import { Ti30xCalculator } from './ti30x-calculator';

/** Cases of the section Entry that are too long for the shared file. */

const lastLine = (calculator: Ti30xCalculator) => calculator.screen.lines.at(-1);

/** REQ-02, D3. */
test('300 digits fit without the chequered cursor', () => {
  const calculator = new Ti30xCalculator();
  const digits = '1234567890'.repeat(30);
  for (const digit of digits) {
    press(calculator, digit);
    expect(calculator.screen.cursorFull).toBe(false);
  }

  expect(lastLine(calculator)).toBe(digits);

  // Own choice: more is refused, and the cursor is chequered until the next key.
  press(calculator, '1');
  expect(calculator.screen.cursorFull).toBe(true);
  expect(lastLine(calculator)).toBe(digits);
  press(calculator, '◀');
  expect(calculator.screen.cursorFull).toBe(false);
});

/** Own choice, Refused templates. */
test('a full entry refuses logBASE and keeps log(, and it refuses e□; e□ still becomes 10□', () => {
  const digits = '1'.repeat(299);
  const calculator = new Ti30xCalculator();
  press(calculator, `${digits} ln ln`);
  expect(calculator.screen.cursorFull).toBe(false);
  press(calculator, 'ln');
  expect(calculator.screen.cursorFull).toBe(true);
  expect(calculator.screen.multiTap).toBe(false);
  expect(lastLine(calculator)).toBe(`${digits}log(`);
  press(calculator, 'e□');
  expect(calculator.screen.cursorFull).toBe(true);
  expect(calculator.screen.multiTap).toBe(false);
  expect(lastLine(calculator)).toBe(`${digits}log(`);

  press(calculator, 'delete e□ e□');
  expect(calculator.screen.cursorFull).toBe(false);
  expect(lastLine(calculator)).toBe(`${digits}⏨^{}`);
});

/** Own choice, Full entry. */
test('in CLASSIC, logBASE( is one symbol and still takes the place of log( as the last of 300', () => {
  const digits = '1'.repeat(299);
  const calculator = new Ti30xCalculator();
  press(calculator, `mode ▼ ▼ ▼ ▼ ▼ ▶ enter clear ${digits} ln ln`);
  expect(lastLine(calculator)).toBe(`${digits}log(`);
  press(calculator, 'ln');
  expect(calculator.screen.cursorFull).toBe(false);
  expect(calculator.screen.multiTap).toBe(true);
  expect(lastLine(calculator)).toBe(`${digits}logBASE(`);

  // The entry was full: nothing more fits.
  press(calculator, '8');
  expect(calculator.screen.cursorFull).toBe(true);
});

/** REQ-02, p. 24. */
test('while typing, the entry moves so that the cursor stays in view', () => {
  const calculator = new Ti30xCalculator();
  press(calculator, '12345678901234567890');
  expect(calculator.screen.cursor!.left).toBe(screenWidth - 12);

  press(calculator, '2nd ◀');
  expect(calculator.screen.cursor!.left).toBe(0);
});

/** REQ-02, p. 24. */
test('after enter, a long entry is cut off with ▸, and its result stands in the next line', () => {
  const { screen } = check('G p. 24', '1 + 2 + 3 + 4 + 5 + 6 + 7 + 8 + 9 enter [1+2+3+4+5+6+7+8+9|45]');

  expect(screen.lines).toEqual(['1+2+3+4+5+6+7+8+9', '|45', '']);
  const columns = Array.from({ length: 12 }, (_, index) => screenWidth - 12 + index);
  const arrow = columns.filter((column) => screen.dots.slice(0, lineHeight).some((row) => row[column])).length;
  expect(arrow).toBeGreaterThanOrEqual(1);
  expect(arrow).toBeLessThanOrEqual(8);
});

/** REQ-07, D4: 1 enter, + 1 enter, then enter 150 times; the top is ans+1 with 116. */
test('the history holds 37 entries', () => {
  const calculator = check('D4', '1 enter + 1 enter [ans+1|2]');
  press(calculator, 'enter '.repeat(150));
  expect(readNewestPair(calculator.screen)).toBe('ans+1|152');
  press(calculator, '▲ '.repeat(100));
  expect(calculator.screen.lines[0]).toBe('ans+1|116');
  expect(calculator.screen.moreAbove).toBe(false);
  expect(calculator.screen.moreBelow).toBe(true);

  // 74 steps up reach the top, the entry of the oldest of 37 pairs; 73 its result.
  const counted = new Ti30xCalculator();
  press(counted, `1 enter + 1 enter ${'enter '.repeat(150)} ${'▲ '.repeat(74)} enter`);
  expect(lastLine(counted)).toBe('ans+1');
  press(counted, `clear ▲ ${'▲ '.repeat(72)} enter`);
  expect(lastLine(counted)).toBe('116');
});

/** INV-3: the engine has no static state that changes. */
test('two calculators do not see each other', () => {
  const first = check('G p. 8; Own choice: ans is 0 at the start', '3 × 3 enter [3*3|9]');
  const second = press(new Ti30xCalculator(), '× 3 enter');

  expect(readNewestPair(second.screen)).toBe('ans*3|0');
  expect(readNewestPair(first.screen)).toBe('3*3|9');
});
