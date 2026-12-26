import { expect, test } from 'vitest';
import { cases } from '../../tests/cases.ts';
import { Calculator } from './engine.js';

test.each(cases)('%s shows %s', (keys, display) => {
  const calculator = new Calculator();
  for (const key of keys) {
    calculator.press(key);
  }

  expect(calculator.display).toBe(display);
});

test('two calculators share nothing', () => {
  const calculator = new Calculator();
  calculator.press('5');
  expect(new Calculator().display).toBe('0');
});
