import { describe, expect, test } from 'vitest';
import { ArithmeticError, DivideByZeroError, isArithmeticError, OverflowError } from './arithmetic-error';
import { El531thNumber } from './el531th-number';
import * as f from './el531th-functions';
import { Fraction } from './fraction';
import { Sexagesimal } from './sexagesimal';

/**
 * The arithmetic of the engine without keys, ported from the C# tests `FunctionLimitTests`, `CalculationTests`,
 * `FractionTests`, and `TimeTests` of Calcseum. The numbers of the requirements are those of epic-sharp-el531th.
 */

/** A number written as `1.5E-3`. */
function number(text: string): El531thNumber {
  const [mantissa = '', exponent] = text.split('E');
  const [whole = '', places = ''] = mantissa.split('.');
  return El531thNumber.create(BigInt(whole + places), (exponent === undefined ? 0 : Number(exponent)) - places.length);
}

const read = (numbers: string): El531thNumber[] => numbers.split(' ').filter((text) => text !== '').map(number);

const largest = '9.9999999999999E99';

const ofOne: Record<string, (x: El531thNumber) => El531thNumber> = {
  'sin DEG': (x) => f.sine(x, 'Deg'),
  'cos DEG': (x) => f.cosine(x, 'Deg'),
  'tan DEG': (x) => f.tangent(x, 'Deg'),
  'sin RAD': (x) => f.sine(x, 'Rad'),
  'cos RAD': (x) => f.cosine(x, 'Rad'),
  'tan RAD': (x) => f.tangent(x, 'Rad'),
  'sin GRAD': (x) => f.sine(x, 'Grad'),
  'cos GRAD': (x) => f.cosine(x, 'Grad'),
  'tan GRAD': (x) => f.tangent(x, 'Grad'),
  'sin⁻¹': (x) => f.arcSine(x, 'Deg'),
  'cos⁻¹': (x) => f.arcCosine(x, 'Deg'),
  'tan⁻¹': (x) => f.arcTangent(x, 'Deg'),
  '³√': f.cubeRoot,
  ln: f.naturalLogarithm,
  log: f.commonLogarithm,
  'eˣ': f.exponential,
  '10ˣ': f.powerOfTenOf,
  sinh: f.hyperbolicSine,
  cosh: f.hyperbolicCosine,
  tanh: f.hyperbolicTangent,
  'sinh⁻¹': f.arcHyperbolicSine,
  'cosh⁻¹': f.arcHyperbolicCosine,
  'tanh⁻¹': f.arcHyperbolicTangent,
  'x²': f.square,
  'x³': f.cube,
  '√': f.squareRoot,
  'x⁻¹': f.reciprocal,
  'n!': f.factorial,
  'DEG→RAD': (x) => f.convertToNextUnit(x, 'Deg'),
  'RAD→GRAD': (x) => f.convertToNextUnit(x, 'Rad'),
  'GRAD→DEG': (x) => f.convertToNextUnit(x, 'Grad'),
};

const ofTwo: Record<string, (a: El531thNumber, b: El531thNumber) => unknown> = {
  'yˣ': (y, x) => f.power(y, x),
  'ˣ√y': (x, y) => f.root(x, y),
  nPr: (n, r) => f.permutations(n, r),
  nCr: (n, r) => f.combinations(n, r),
  '→rθ': (x, y) => f.toPolar(x, y, 'Deg'),
  '→xy DEG': (r, theta) => f.toRectangular(r, theta, 'Deg'),
  '→xy RAD': (r, theta) => f.toRectangular(r, theta, 'Rad'),
  '→xy GRAD': (r, theta) => f.toRectangular(r, theta, 'Grad'),
};

const expectArithmeticError = (calculate: () => unknown, name: string) => {
  let thrown: unknown = null;
  try {
    calculate();
  } catch (error) {
    thrown = error;
  }

  expect(isArithmeticError(thrown), name).toBe(true);
};

/**
 * REQ-12 and REQ-13: each function at and just outside each limit of the table [16] of the manual. A limit that is not a
 * number of 14 digits lies between two neighbours. In RAD, tan has the tolerance of the own choice "Exact angles".
 */
describe('limits of the functions', () => {
  test.each([
    ['sin DEG', '9999999999.9999 -9999999999.9999 0', '1E10 -1E10'],
    ['cos DEG', '9999999999.9999 -9999999999.9999 0', '1E10 -1E10'],
    ['tan DEG', '9999999999.9999 -9999999999.9999 89.999999999999 90.000000000001 180', '1E10 -1E10 90 -90 270 9999999990'],
    ['sin RAD', '174532925.19943 -174532925.19943', '174532925.19944 -174532925.19944'],
    ['cos RAD', '174532925.19943 -174532925.19943', '174532925.19944 -174532925.19944'],
    ['tan RAD', '174532925.19943 -174532925.19943 1.5707963267946 1.5707963267952 4.7123889803844 4.7123889803850', '174532925.19944 -174532925.19944 1.5707963267947 1.5707963267949 1.5707963267951 4.7123889803845 4.7123889803847 4.7123889803849'],
    ['sin GRAD', '11111111111.111 -11111111111.111', '11111111111.112 -11111111111.112'],
    ['cos GRAD', '11111111111.111 -11111111111.111', '11111111111.112 -11111111111.112'],
    ['tan GRAD', '11111111111.111 -11111111111.111 99.999999999999', '11111111111.112 -11111111111.112 100 -100 300'],
    ['sin⁻¹', '1 -1 0', '1.0000000000001 -1.0000000000001'],
    ['cos⁻¹', '1 -1 0', '1.0000000000001 -1.0000000000001'],
    ['tan⁻¹', `${largest} -${largest}`, ''],
    ['³√', `${largest} -${largest} 1E-99`, ''],
    ['ln', `1E-99 ${largest}`, '0 -1E-99 -1'],
    ['log', `1E-99 ${largest}`, '0 -1E-99 -1'],
    ['eˣ', `230.2585092 -${largest}`, `230.25850920001 ${largest}`],
    ['10ˣ', `99.999999999999 -${largest}`, `100 ${largest}`],
    ['sinh', '230.2585092 -230.2585092', '230.25850920001 -230.25850920001'],
    ['cosh', '230.2585092 -230.2585092', '230.25850920001 -230.25850920001'],
    ['tanh', '230.2585092 -230.2585092', '230.25850920001 -230.25850920001'],
    ['sinh⁻¹', '9.9999999999999E49 -9.9999999999999E49', '1E50 -1E50'],
    ['cosh⁻¹', '1 9.9999999999999E49', '0.99999999999999 1E50 -1'],
    ['tanh⁻¹', '0.99999999999999 -0.99999999999999', '1 -1'],
    ['x²', '9.9999999999999E49 -9.9999999999999E49', '1E50 -1E50'],
    ['x³', '2.1544346899999E33 -2.1544346899999E33', '2.15443469E33 -2.15443469E33'],
    ['√', `0 1E-99 ${largest}`, '-1E-99'],
    ['x⁻¹', `1E-99 -1E-99 ${largest}`, '0'],
    ['n!', '0 1 69', '70 -1 0.5 68.999999999999 1E99'],
    ['DEG→RAD', `${largest} -${largest}`, ''],
    ['GRAD→DEG', `${largest} -${largest}`, ''],
    ['RAD→GRAD', '1.5707963267948E98 -1.5707963267948E98', '1.5707963267950E98 -1.5707963267950E98'],
  ])('%s: inside %s, outside %s', (name, inside, outside) => {
    for (const x of read(inside)) {
      ofOne[name]!(x);
    }

    for (const x of read(outside)) {
      expectArithmeticError(() => ofOne[name]!(x), `${name} ${outside}`);
    }
  });

  /** Two arguments in the order of the keys, separated by a semicolon. */
  test.each([
    ['yˣ', `10;99.999999999999 0.1;-99.999999999999 10;-${largest} 2;-${largest} 1;${largest}`, `10;100 0.1;-100 100;50 1E99;-${largest}`],
    ['yˣ', `0;1E-99 0;${largest}`, '0;0 0;-1'],
    ['yˣ', '-2;3 -2;-4 -2;0 -8;0.33333333333333 -8;-0.2 -10;99', '-2;0.5 -2;0.4 -2;1.5 -2;0.25 -10;100 -10;101'],
    ['ˣ√y', '0.010000000000001;10 -0.010000000000001;0.1 1E-99;0.5 5;1', '0;10 0.01;10 0.0099999999999999;10 -0.01;0.1 1E-99;1E-99'],
    ['ˣ√y', `1E-99;0 ${largest};0`, '0;0 -1;0'],
    ['ˣ√y', '3;-8 -3;-8 0.5;-3 0.33333333333333;-2 1;-5', '2;-4 -4;-4 0.4;-2 1.5;-2 0;-2 0.01;-10'],
    ['nPr', '0;0 5;0 5;5 69;69 9999999999;10 9999999999;0', '5;6 5;-1 -1;0 5.5;2 5;1.5 10000000000;1 9999999999;11 70;70 9999999999;9999999999'],
    ['nCr', '0;0 5;0 5;5 69;69 9999999999;10 100;50 70;68', '5;6 5;-1 -1;0 5.5;2 5;1.5 10000000000;1 9999999999;11 70;69 70;70'],
    ['→rθ', `7.0710678118654E99;7.0710678118654E99 ${largest};0 0;-${largest}`, `7.0710678118656E99;7.0710678118656E99 -${largest};5E99`],
    ['→xy DEG', `${largest};0 0;5 1;9999999999.9999 1;-9999999999.9999`, '-1E-99;0 1;1E10 1;-1E10'],
    ['→xy RAD', '1;174532925.19943', '1;174532925.19944'],
    ['→xy GRAD', '1;11111111111.111', '1;11111111111.112'],
  ])('%s: inside %s, outside %s', (name, inside, outside) => {
    const calculate = (pair: string) => {
      const [a = '', b = ''] = pair.split(';');
      return ofTwo[name]!(number(a), number(b));
    };
    for (const pair of inside.split(' ')) {
      calculate(pair);
    }

    for (const pair of outside.split(' ')) {
      expectArithmeticError(() => calculate(pair), `${name} ${pair}`);
    }
  });
});

/** Results with all 14 digits. Source: Mathematics (mpmath), rank 4 in el531th-behaviour.md. */
test.each([
  ['sin DEG', '60', '8.6602540378444E-1'],
  ['sin DEG', '9999999999.9999', '-9.8480805608395E-1'],
  ['sin DEG', '1E-97', '1.7453292519943E-99'],
  ['cos DEG', '89.999999999999', '1.7453292519943E-14'],
  ['cos DEG', '123.456', '-5.5129644428558E-1'],
  ['tan DEG', '89.999999999999', '5.7295779513082E13'],
  ['tan DEG', '-12.3', '-2.1803526043103E-1'],
  ['sin RAD', '174532925.19943', '-9.8480826660579E-1'],
  ['sin RAD', '1E-99', '1E-99'],
  ['sin RAD', '3.1415926535895', '2.9323846264338E-13'],
  ['sin RAD', '3.1415926535901', '-3.0676153735662E-13'],
  ['cos RAD', '1.5707963267946', '2.9661923132169E-13'],
  ['cos RAD', '4.7123889803844', '-2.8985769396507E-13'],
  ['cos RAD', '2', '-4.1614683654714E-1'],
  ['tan RAD', '1.5707963267946', '3.3713255730053E12'],
  ['tan RAD', '1.5707963267952', '-3.2961878379982E12'],
  ['sin GRAD', '11111111111.111', '-9.8480805608395E-1'],
  ['sin⁻¹', '0.99999999999999', '8.9999991897153E1'],
  ['sin⁻¹', '1E-97', '5.7295779513082E-96'],
  ['cos⁻¹', '0.99999999999999', '8.102846845414E-6'],
  ['cos⁻¹', '-0.3', '1.0745760312372E2'],
  ['tan⁻¹', '9.9999999999999E99', '9E1'],
  ['tan⁻¹', '-0.5', '-2.6565051177078E1'],
  ['³√', '2', '1.2599210498949'],
  ['³√', '-1E-99', '-1E-33'],
  ['ln', '1.0000000000001', '9.9999999999995E-14'],
  ['ln', '0.99999999999999', '-1E-14'],
  ['ln', '1E-99', '-2.2795592420641E2'],
  ['ln', '9.9999999999999E99', '2.302585092994E2'],
  ['log', '2', '3.0102999566398E-1'],
  ['log', '0.99999999999999', '-4.3429448190325E-15'],
  ['log', '5E-50', '-4.9301029995664E1'],
  ['eˣ', '230.2585092', '9.9999990059544E99'],
  ['eˣ', '-227', '2.60107340111E-99'],
  ['eˣ', '1E-13', '1.0000000000001'],
  ['10ˣ', '99.999999999999', '9.999999999977E99'],
  ['10ˣ', '-98.5', '3.1622776601684E-99'],
  ['sinh', '230.2585092', '4.9999995029772E99'],
  ['sinh', '1E-99', '1E-99'],
  ['sinh', '-0.001', '-1.0000001666667E-3'],
  ['cosh', '-3', '1.0067661995778E1'],
  ['tanh', '0.5', '4.6211715726001E-1'],
  ['tanh', '1E-50', '1E-50'],
  ['sinh⁻¹', '9.9999999999999E49', '1.1582240183026E2'],
  ['sinh⁻¹', '-1E-99', '-1E-99'],
  ['cosh⁻¹', '1.0000000000001', '4.4721359549995E-7'],
  ['cosh⁻¹', '9.9999999999999E49', '1.1582240183026E2'],
  ['tanh⁻¹', '0.99999999999999', '1.6464669241238E1'],
  ['tanh⁻¹', '1E-60', '1E-60'],
  ['x³', '2.1544346899999E33', '9.9999999995546E99'],
  ['x³', '-1.2345678901234', '-1.8816763723534'],
  ['√', '2', '1.4142135623731'],
  ['√', '1E-99', '3.1622776601684E-50'],
  ['n!', '69', '1.7112245242814E98'],
  ['n!', '25', '1.5511210043331E25'],
  ['DEG→RAD', '9.9999999999999E99', '1.7453292519943E98'],
  ['DEG→RAD', '1E-97', '1.7453292519943E-99'],
  ['RAD→GRAD', '1.5707963267948E98', '9.9999999999994E99'],
])('%s %s is %s with 14 digits', (name, x, expected) => {
  expect(ofOne[name]!(number(x))).toEqual(number(expected));
});

/** The same rounding as in the display tests, at the limits of the number itself. */
test('the number keeps its limits', () => {
  expect(El531thNumber.create(2, 0).divide(El531thNumber.create(3, 0)).mantissa).toBe(66_666_666_666_667n); // Own choice
  expect(El531thNumber.create(5, -20).negate()).toEqual(El531thNumber.create(-5, -20));
  expect(El531thNumber.zero.negate().isNegative).toBe(false);
  expect(El531thNumber.create(9, -100)).toEqual(El531thNumber.zero); // M: range
  expect(El531thNumber.create(1, -99).exponent).toBe(-99);
  expect(() => El531thNumber.create(1, 100)).toThrow(OverflowError); // M: Error 2
  expect(() => El531thNumber.create(1, 0).divide(El531thNumber.zero)).toThrow(DivideByZeroError); // M: Error 2
  expect(new OverflowError()).toBeInstanceOf(ArithmeticError);
});

describe('fractions', () => {
  /** REQ-18. Own choice: the simplest fraction that equals the value, rounded to 14 digits. */
  test.each([
    [0, 1, 99_999_999], [0, 12_345, 67_891], [9, 1, 999_999], [1, 999_998, 999_999], [99_999, 1, 97], [999, 9_998, 9_999],
    [0, 1, 10], [0, 1, 1_000], [0, 999, 1_000], [0, 99_999, 100_000],
  ])('%i %i/%i is found again', (whole, numerator, denominator) => {
    const fraction = Fraction.create(BigInt(whole) * BigInt(denominator) + BigInt(numerator), denominator);
    expect(Fraction.findSimplest(fraction.number)).toEqual(fraction);
    expect(Fraction.findSimplest(fraction.number.negate())).toEqual(fraction.negate());
  });

  /** Own choice: 10 digits. */
  test.each([
    [9_999_999_999n, 1n, true],
    [10_000_000_000n, 1n, false],
    [-1n, 9_999_999_999n, true],
    [-1n, 10_000_000_000n, false],
  ])('%i/%i is kept: %s', (numerator, denominator, isKept) => {
    expect(Fraction.create(numerator, denominator).orLost() !== null).toBe(isKept);
  });
});

/** REQ-19: table [16], directly at the limits; 14 digits. */
test.each([
  [27_777_777_777_778n, -22, true],
  [27_777_777_777_777n, -22, false],
  [99_999_999_999_999n, -10, true],
  [1n, 4, false],
  [1n, -99, false],
  [0n, 0, true],
])('the time %i × 10^%i is in the range: %s', (significand, power, isInRange) => {
  expect(Sexagesimal.isInRange(El531thNumber.create(significand, power))).toBe(isInRange);
  expect(Sexagesimal.isInRange(El531thNumber.create(-significand, power))).toBe(isInRange);
});
