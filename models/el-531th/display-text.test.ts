import { expect, test } from 'vitest';
import { DisplaySigns, type El531thDisplay } from './display';
import { describeDisplay } from './display-text';

const empty: El531thDisplay = { equation: '', cursorPlace: null, cursorForm: 'Insert', number: '', exponent: '', signs: 0 };

test('the start shows DEG and 0.', () => {
  expect(describeDisplay({ ...empty, number: '         0.', signs: DisplaySigns.Deg })).toBe('DEG |  | 0.');
});

test('the signs stand from left to right, then the arrows, then the base', () => {
  const signs = DisplaySigns.MoreBelow | DisplaySigns.Memory | DisplaySigns.Rad | DisplaySigns.SecondFunction
    | DisplaySigns.Hexadecimal | DisplaySigns.MoreLeft | DisplaySigns.Hyperbolic;
  expect(describeDisplay({ ...empty, signs })).toBe('2ndF HYP RAD M ← ▼ HEX |  | ');
});

test('the upper line keeps its spaces but those at the end, and the exponent follows the number', () => {
  const display = { ...empty, equation: '0.32÷1.6E19=', number: '         2.', exponent: '-20', signs: DisplaySigns.Deg };
  expect(describeDisplay(display)).toBe('DEG | 0.32÷1.6E19= | 2. ×10^-20');
  expect(describeDisplay({ ...empty, equation: ' 1+ 2   ' })).toBe(' |  1+ 2 | ');
});
