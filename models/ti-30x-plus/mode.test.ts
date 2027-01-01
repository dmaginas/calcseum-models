import { expect, test } from 'vitest';
import { NumberFormat } from './number-format';
import { Rational } from './rational';
import { check, checkOn, press, readNewestPair } from './shared-cases';
import { Ti30xCalculator } from './ti30x-calculator';
import { Ti30xResult } from './ti30x-result';

/** REQ-11: the forms of SCI, ENG, and FIX, and what the modes leave as it is. */

function parse(text: string): Rational {
  const [numerator = '', denominator = '1'] = text.split('/');
  return Rational.create(BigInt(numerator), BigInt(denominator));
}

/** Section Modes (p. 5, 13) and the own choices SCI, ENG, and Rounding. */
test.each([
  ['12345', '1.2345E4', '12.345E3'],
  ['0', '0E0', '0E0'],
  ['5', '5E0', '5E0'],
  ['100', '1E2', '100E0'],
  ['1000', '1E3', '1E3'],
  ['2/3', '6.666666667E-1', '666.6666667E-3'],
  ['-2/3', '-6.666666667E-1', '-666.6666667E-3'],
  ['12/100000', '1.2E-4', '120E-6'],
  ['1/1000', '1E-3', '1E-3'],
  ['99999999999999/100000000000', '1E3', '1E3'],
  ['-99999999999999/100000000000', '-1E3', '-1E3'],
  ['99999999995/10000000000', '1E1', '10E0'],
  ['99999999994/10000000000', '9.999999999E0', '9.999999999E0'],
  ['12345678905', '1.234567891E10', '12.34567891E9'],
  ['-12345678905', '-1.234567891E10', '-12.34567891E9'],
])('%s is %s in SCI and %s in ENG', (value, scientific, engineering) => {
  expect(new NumberFormat('Scientific', null).format(parse(value))).toBe(scientific);
  expect(new NumberFormat('Engineering', null).format(parse(value))).toBe(engineering);
});

/** The own choices FIX and Rounding: zeros fill the decimals, and at most 10 digits are shown. */
test.each([
  ['5', 2, '5.00'],
  ['5', 0, '5'],
  ['0', 2, '0.00'],
  ['5/2', 0, '3'],
  ['-5/2', 0, '-3'],
  ['1005/1000', 2, '1.01'],
  ['-1005/1000', 2, '-1.01'],
  ['1/1000', 2, '0.00'],
  ['-1/1000', 2, '0.00'],
  ['-5/1000', 2, '-0.01'],
  ['2/3', 9, '0.666666667'],
  ['9999/10000', 2, '1.00'],
  ['12345678/1000', 9, '12345.67800'],
  ['999999999999/10000000', 9, '100000.0000'],
  ['1234567890', 2, '1234567890'],
  ['99999999994/10', 2, '9999999999'],
  ['99999999995/10', 2, '1.00E10'],
  ['-99999999995/10', 2, '-1.00E10'],
  ['1000000000000', 2, '1.00E12'],
  ['1/1000000000000', 3, '0.000'],
])('%s with FIX %i is %s', (value, decimals, text) => {
  expect(new NumberFormat('Normal', decimals).format(parse(value))).toBe(text);
});

/** Own choice: with an exponent, FIX counts the decimals before the E. */
test.each([
  ['12345', 2, '1.23E4', '12.35E3'],
  ['-12345', 2, '-1.23E4', '-12.35E3'],
  ['0', 2, '0.00E0', '0.00E0'],
  ['999999/1000', 2, '1.00E3', '1.00E3'],
  ['-999999/1000', 0, '-1E3', '-1E3'],
  ['99999/1000', 2, '1.00E2', '100.00E0'],
  ['123456', 9, '1.234560000E5', '123.4560000E3'],
  ['999999999999/10000000000', 9, '1.000000000E2', '100.0000000E0'],
  ['1/1000', 2, '1.00E-3', '1.00E-3'],
])('%s with FIX %i is %s in SCI and %s in ENG', (value, decimals, scientific, engineering) => {
  expect(new NumberFormat('Scientific', decimals).format(parse(value))).toBe(scientific);
  expect(new NumberFormat('Engineering', decimals).format(parse(value))).toBe(engineering);
});

/** NORMAL and FLOAT are the default, and their form is that of the stories before. */
test.each(['2/3', '-5/8', '10000000000', '0'])('the default format of %s is NORMAL and FLOAT', (value) => {
  expect(NumberFormat.default.format(parse(value))).toBe(Ti30xResult.formatDecimal(parse(value)));
});

/** REQ-11: i, a fraction, a root, and a multiple of π keep their form in every mode. */
test.each([
  ['π π π', 'i'],
  ['n/d 2 ▼ 6', '{1/3}'],
  ['2nd √ 8', '2√{2}'],
  ['1000 π', '1000π'],
])('%s stays %s in every mode', (keys, result) => {
  for (const mode of ['▼ ▶ enter', '▼ ▶ ▶ enter', '▼ ▼ ▶ ▶ ▶ enter', '▼ ▶ enter ▼ ▶ ▶ enter']) {
    const calculator = press(new Ti30xCalculator(), `mode ${mode} clear ${keys} enter`);
    expect(readNewestPair(calculator.screen).endsWith(`|${result}`)).toBe(true);
  }
});

/** INV-3. */
test('each calculator has its own modes', () => {
  const first = check('G p. 5', 'mode ▶ enter ▼ ▶ enter clear {SCI RAD}');
  check('G p. 4: the defaults', '{DEG} 5 enter [5|5]');
  checkOn(first, 'Own choice: SCI', '5 enter [5|5E0]');
});
