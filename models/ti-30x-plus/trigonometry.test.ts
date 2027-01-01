import { expect, test } from 'vitest';
import * as Arithmetic from './arithmetic';
import type { Ti30xKey } from './key';
import type { AngleUnit } from './number-format';
import { Rational } from './rational';
import { expectError, expectSame, parse, parseDecimal } from './test-values';
import { Ti30xCalculator } from './ti30x-calculator';
import * as Trigonometry from './trigonometry';
import { Value } from './value';

/**
 * The mathematics of story 9 (sections Angles and trigonometry and Own choices of story 9). "Own calculation" are
 * digits of mpmath with 420 digits, calculated outside of the engine and rounded to 13.
 */

type AngleFunction = Trigonometry.AngleFunction;

const units: readonly AngleUnit[] = ['Degree', 'Radian', 'Gradian'];

const evaluate = (name: AngleFunction, unit: AngleUnit, ...args: readonly Value[]): Value =>
  Trigonometry.evaluate(name, args, unit);

// Own calculation; each row holds arguments and their digits.
test.each<[name: AngleFunction, unit: AngleUnit, table: readonly string[]]>([
  ['Sin', 'Degree', [
    '15 = 2.588190451025E-1', '1 = 1.745240643728E-2', '-200 = 3.420201433257E-1', '89.99999999999 = 1.0',
    '180.0000000001 = -1.745329251994E-12', '1E20 = -9.848077530122E-1', '9.87654321E99 = 0',
    '1E-50 = 1.745329251994E-52',
  ]],
  ['Sin', 'Radian', [
    '1 = 8.414709848079E-1', '-2 = -9.092974268257E-1', '3.14 = 1.592652916487E-3', '355 = -3.014435335949E-5',
    '1000 = 8.26879540532E-1', '1E20 = -6.452512852658E-1', '-9.87654321E99 = -9.984006952645E-1', '1E-50 = 1E-50',
    '1E-99 = 1E-99',
  ]],
  ['Sin', 'Gradian', [
    '15 = 2.334453638559E-1', '199.9999999999 = 1.570796326795E-12', '1E20 = 0', '1E-50 = 1.570796326795E-52',
  ]],
  ['Cos', 'Degree', [
    '15 = 9.659258262891E-1', '-100 = -1.736481776669E-1', '89.99999999999 = 1.745329251994E-13',
    '270.0000000001 = 1.745329251994E-12', '1E20 = 1.736481776669E-1', '1E-50 = 1.0',
  ]],
  ['Cos', 'Radian', [
    '1 = 5.403023058681E-1', '1.57 = 7.963267107333E-4', '1.570796326794 = 8.966192313217E-13',
    '11 = 4.425697988051E-3', '1E20 = 7.639704044417E-1', '9.87654321E99 = 5.653363331121E-2',
  ]],
  ['Cos', 'Gradian', [
    '15 = 9.723699203977E-1', '99.99999999999 = 1.570796326795E-13', '1E20 = 1.0',
  ]],
  ['Tan', 'Degree', [
    '15 = 2.679491924311E-1', '89.99999999999 = 5.729577951308E+12', '-100 = 5.671281819618', '1E20 = -5.671281819618',
    '1E-50 = 1.745329251994E-52',
  ]],
  ['Tan', 'Radian', [
    '1 = 1.557407724655', '1.57 = 1.255765591501E+3', '1.570796326794 = 1.115300637179E+12',
    '1E20 = -8.446024630199E-1', '1E-99 = 1E-99',
  ]],
  ['Tan', 'Gradian', [
    '15 = 2.400787590801E-1', '99.99999999999 = 6.366197723676E+12', '1E20 = 0',
  ]],
  ['ArcSin', 'Degree', [
    '0.1 = 5.739170477267', '0.9999999999999 = 8.999997437655E+1', '-0.7 = -4.442700400081E+1',
    '1E-50 = 5.729577951308E-49',
  ]],
  ['ArcSin', 'Radian', [
    '0.5 = 5.235987755983E-1', '0.1 = 1.001674211616E-1', '1 = 1.570796326795', '-0.9999999999999 = -1.570795879581',
    '1E-99 = 1E-99',
  ]],
  ['ArcSin', 'Gradian', [
    '0.1 = 6.376856085852', '-0.7 = -4.936333777867E+1',
  ]],
  ['ArcCos', 'Degree', [
    '0.1 = 8.426082952273E+1', '0.9999999999999 = 2.562345156302E-5', '-0.7 = 1.344270040008E+2',
    '-0.9999999999999 = 1.799999743765E+2', '1E-50 = 9E+1',
  ]],
  ['ArcCos', 'Radian', [
    '0.5 = 1.047197551197', '0.1 = 1.470628905633', '0.9999999999999 = 4.472135955E-7', '-1 = 3.14159265359',
  ]],
  ['ArcCos', 'Gradian', [
    '0.1 = 9.362314391415E+1', '-0.7 = 1.493633377787E+2',
  ]],
  ['ArcTan', 'Degree', [
    '2 = 6.343494882292E+1', '-0.3 = -1.669924423399E+1', '1E15 = 9E+1', '1E-50 = 5.729577951308E-49',
  ]],
  ['ArcTan', 'Radian', [
    '1 = 7.853981633974E-1', '2 = 1.107148717794', '-0.3 = -2.914567944779E-1', '9.999E99 = 1.570796326795',
    '1E-99 = 1E-99',
  ]],
  ['ArcTan', 'Gradian', [
    '2 = 7.048327646991E+1', '-0.3 = -1.855471581555E+1',
  ]],
  ['Sinh', 'Degree', [
    '1 = 1.175201193644', '-0.5 = -5.210953054937E-1', '1E-10 = 1E-10', '1E-99 = 1E-99', '20 = 2.425825977049E+8',
    '230 = 3.861009249992E+99', '-230.9 = -9.496550363486E+99',
  ]],
  ['Cosh', 'Radian', [
    '0 = 1.0', '1 = 1.543080634815', '-0.5 = 1.127625965206', '1E-99 = 1.0', '20 = 2.425825977049E+8',
    '-230.9 = 9.496550363486E+99',
  ]],
  ['Tanh', 'Gradian', [
    '1 = 7.615941559558E-1', '-0.5 = -4.6211715726E-1', '1E-10 = 1E-10', '1E-99 = 1E-99', '15 = 9.999999999998E-1',
    '1000 = 1.0', '-1E99 = -1.0',
  ]],
  ['ArSinh', 'Degree', [
    '1 = 8.813735870195E-1', '-0.2 = -1.986901103492E-1', '0.3 = 2.956730475634E-1', '-5 = -2.312438341273',
    '1E-10 = 1E-10', '1E-99 = 1E-99', '1E99 = 2.28649071387E+2',
  ]],
  ['ArCosh', 'Radian', [
    '1 = 0', '1.000000000001 = 1.414213562373E-6', '1.5 = 9.624236501192E-1', '2 = 1.316957896925',
    '1E99 = 2.28649071387E+2',
  ]],
  ['ArTanh', 'Gradian', [
    '0.5 = 5.493061443341E-1', '-0.2 = -2.027325540541E-1', '0.9999999999999 = 1.531337669474E+1', '1E-10 = 1E-10',
    '1E-99 = 1E-99',
  ]],
  ['PolarToX', 'Degree', [
    '5 20 = 4.69846310393', '-5 20 = -4.69846310393', '9E99 89.99999999999 = 1.570796326795E+87',
    '1E-50 20 = 9.396926207859E-51',
  ]],
  ['PolarToY', 'Radian', [
    '5 2 = 4.546487134128', '-5 2 = -4.546487134128', '1E99 1E-99 = 1.0',
  ]],
  ['RectangularToR', 'Degree', [
    '1 2 = 2.2360679775', '-3 -4 = 5.0', '3E60 4E60 = 5E+60', '3E-60 4E-60 = 5E-60', '1E-99 1E99 = 1E+99',
    '7E99 7E99 = 9.899494936612E+99',
  ]],
  ['RectangularToTheta', 'Degree', [
    '1 2 = 6.343494882292E+1', '-1 2 = 1.165650511771E+2', '-1 -2 = -1.165650511771E+2', '1 -2 = -6.343494882292E+1',
    '-1 1E-9 = 1.799999999427E+2', '1E99 1E-1 = 5.729577951308E-99', '0 -3 = -9E+1',
  ]],
  ['RectangularToTheta', 'Radian', [
    '-1 2 = 2.034443935796', '-3 0 = 3.14159265359', '1E-9 -1 = -1.570796325795', '1E50 1E-40 = 1E-90',
  ]],
  ['RectangularToTheta', 'Gradian', [
    '-1 2 = 1.295167235301E+2', '-1 -2 = -1.295167235301E+2', '0 3 = 1E+2',
  ]],
])('the decimal result of %s in %s is right to thirteen digits', (name, unit, table) => {
  for (const row of table) {
    const [args = '', expected = ''] = row.split(' = ');
    const result = evaluate(name, unit, ...args.split(' ').map((argument) => parse(argument).toDecimal()));

    expect(result.isDecimal, row).toBe(true);
    expect(result.number.toString(), row).toBe(parseDecimal(expected).toString());
  }
});

// p. 23 to 27 and own choice: exact values of the multiples of 30° and 45°.
test.each<[name: AngleFunction, degrees: string, expected: string]>([
  ['Sin', '0', '0'],
  ['Sin', '30', '1/2'],
  ['Sin', '45', '√2/2'],
  ['Sin', '60', '√3/2'],
  ['Sin', '90', '1'],
  ['Sin', '135', '√2/2'],
  ['Sin', '180', '0'],
  ['Sin', '210', '-1/2'],
  ['Sin', '270', '-1'],
  ['Sin', '-60', '-√3/2'],
  ['Sin', '3630', '1/2'],
  ['Cos', '0', '1'],
  ['Cos', '30', '√3/2'],
  ['Cos', '45', '√2/2'],
  ['Cos', '90', '0'],
  ['Cos', '120', '-1/2'],
  ['Cos', '225', '-√2/2'],
  ['Cos', '300', '1/2'],
  ['Cos', '-150', '-√3/2'],
  ['Tan', '0', '0'],
  ['Tan', '30', '√3/3'],
  ['Tan', '45', '1'],
  ['Tan', '60', '√3'],
  ['Tan', '120', '-√3'],
  ['Tan', '150', '-√3/3'],
  ['Tan', '180', '0'],
  ['Tan', '-45', '-1'],
  ['Tan', '225', '1'],
])('%s of %s° is exactly %s in each unit', (name, degrees, expected) => {
  for (const unit of units) {
    expectSame(parse(expected), evaluate(name, unit, Trigonometry.convert(parse(degrees), 'Degree', unit)));
  }
});

// Own choice: the inverse functions give the same angles exactly, within their ranges.
test.each<[name: AngleFunction, argument: string, degrees: string]>([
  ['ArcSin', '0', '0'],
  ['ArcSin', '1/2', '30'],
  ['ArcSin', '√2/2', '45'],
  ['ArcSin', '√3/2', '60'],
  ['ArcSin', '1', '90'],
  ['ArcSin', '-√3/2', '-60'],
  ['ArcSin', '-1', '-90'],
  ['ArcCos', '1', '0'],
  ['ArcCos', '√3/2', '30'],
  ['ArcCos', '0', '90'],
  ['ArcCos', '-1/2', '120'],
  ['ArcCos', '-√2/2', '135'],
  ['ArcCos', '-1', '180'],
  ['ArcTan', '0', '0'],
  ['ArcTan', '√3/3', '30'],
  ['ArcTan', '1', '45'],
  ['ArcTan', '√3', '60'],
  ['ArcTan', '-√3', '-60'],
])('%s of %s is exactly %s° in each unit', (name, argument, degrees) => {
  for (const unit of units) {
    expectSame(Trigonometry.convert(parse(degrees), 'Degree', unit), evaluate(name, unit, parse(argument)));
  }
});

// Own choice: a point makes the result decimal, but it is still right.
test.each<[name: AngleFunction, unit: AngleUnit, argument: string, expected: string]>([
  ['Sin', 'Degree', '30.', '0.5'],
  ['Sin', 'Degree', '180.', '0.'],
  ['Cos', 'Degree', '90.', '0.'],
  ['Tan', 'Gradian', '50.', '1.'],
  ['ArcSin', 'Degree', '0.5', '30.'],
  ['ArcCos', 'Gradian', '0.', '100.'],
  ['ArcTan', 'Degree', '-1.', '-45.'],
])('%s in %s of the decimal %s is %s', (name, unit, argument, expected) => {
  expectSame(parse(expected), evaluate(name, unit, parse(argument)));
});

// Own calculation: an exact argument that is not in the table gives a decimal result.
test.each<[name: AngleFunction, unit: AngleUnit, argument: string, expected: string]>([
  ['Sin', 'Degree', '15', '0.2588190451025'],
  ['Sin', 'Radian', '30', '-0.9880316240929'],
  ['Sin', 'Radian', 'π/12', '0.2588190451025'],
  ['Sin', 'Degree', 'π', '0.05480366514879'],
  ['Cos', 'Radian', '√2', '0.1559436947654'],
  ['ArcSin', 'Degree', '1/3', '19.47122063449'],
  ['ArcTan', 'Radian', 'π', '1.262627255679'],
  ['Sinh', 'Degree', '0', '0.'],
])('%s in %s of the exact %s is the decimal %s', (name, unit, argument, expected) => {
  expectSame(parse(expected), evaluate(name, unit, parse(argument)));
});

// Own choice: a decimal angle in RAD below 1000 with the digits of a multiple of π/2 counts as this one.
test.each([
  ['1.570796326795', '1.', '0.'],
  ['-1.570796326795', '-1.', '0.'],
  ['3.14159265359', '0.', '-1.'],
  ['4.712388980385', '-1.', '0.'],
  ['999.0264638416', '0.', '1.'], // 318π
])('the decimal %s counts as a multiple of a quarter turn in RAD', (angle, sine, cosine) => {
  expectSame(parse(sine), evaluate('Sin', 'Radian', parse(angle)));
  expectSame(parse(cosine), evaluate('Cos', 'Radian', parse(angle)));
});

// p. 63: Domain; the bounds of the hyperbolic functions are an own choice.
test.each<[name: AngleFunction, unit: AngleUnit, args: string]>([
  ['Tan', 'Degree', '90 -90 270 -270 90. 450.'],
  ['Tan', 'Gradian', '100 -300 100.'],
  ['Tan', 'Radian', 'π/2 -3π/2 1.570796326795'],
  ['ArcSin', 'Degree', '2 -1.1 1.000000000001 √2'],
  ['ArcCos', 'Radian', '2 -1.1 π'],
  ['ArCosh', 'Degree', '0 0.9999999999999 -2'],
  ['ArTanh', 'Degree', '1 -1 1. 5'],
])('%s in %s has no value for each of %s', (name, unit, args) => {
  for (const argument of args.split(' ')) {
    expectError('Domain', () => evaluate(name, unit, parse(argument)));
  }
});

// Own choice: sinh and cosh above the range give Overflow.
test.each<[name: AngleFunction, argument: string]>([
  ['Sinh', '1000'],
  ['Sinh', '-231'],
  ['Cosh', '231'],
  ['Cosh', '-1E99'],
])('%s of %s overflows', (name, argument) => {
  expectError('Overflow', () => evaluate(name, 'Degree', parse(argument)));
});

// p. 26, 27 and own choice: coordinates are exact where a fraction, a root, or π gives them.
test.each<[name: AngleFunction, unit: AngleUnit, first: string, second: string, expected: string]>([
  ['PolarToX', 'Degree', '5', '30', '5√3/2'],
  ['PolarToY', 'Degree', '5', '30', '5/2'],
  ['PolarToX', 'Radian', '-5', 'π/4', '-5√2/2'],
  ['PolarToX', 'Degree', '√2', '45', '1'],
  ['PolarToY', 'Degree', 'π', '30', 'π/2'],
  ['PolarToY', 'Degree', 'π', '60', '2.720699046351'], // own calculation
  ['PolarToX', 'Degree', '5.', '60', '2.5'],
  ['RectangularToR', 'Degree', '1', '1', '√2'],
  ['RectangularToR', 'Degree', '3/5', '-4/5', '1'],
  ['RectangularToR', 'Degree', '1', '√3', '2'],
  ['RectangularToR', 'Degree', '3π', '4π', '5π'],
  ['RectangularToR', 'Degree', '0', '-√2', '√2'],
  ['RectangularToR', 'Degree', '0', '0', '0'],
  ['RectangularToR', 'Degree', '0.', '0', '0.'],
  ['RectangularToTheta', 'Degree', '0', '0', '0'],
  ['RectangularToTheta', 'Degree', '5', '0', '0'],
  ['RectangularToTheta', 'Degree', '-5', '0', '180'],
  ['RectangularToTheta', 'Degree', '0', '-5', '-90'],
  ['RectangularToTheta', 'Degree', '-1', '-1', '-135'],
  ['RectangularToTheta', 'Degree', '-7', '7', '135'],
  ['RectangularToTheta', 'Radian', '1', '√3', 'π/3'],
  ['RectangularToTheta', 'Radian', '-√3', '1', '5π/6'],
  ['RectangularToTheta', 'Gradian', '√2', '-√2', '-50'],
  ['RectangularToTheta', 'Degree', 'π', 'π', '45'],
  ['RectangularToTheta', 'Degree', '1.', '1', '45.'],
])('%s in %s of (%s,%s) is %s', (name, unit, first, second, expected) => {
  expectSame(parse(expected), evaluate(name, unit, parse(first), parse(second)));
});

// Own choice: the squares of R▸Pr neither overflow nor vanish, also with exact values.
test.each([60, -60, 98])('the exact radius has no limit on the way with 1E%i', (exponent) => {
  const times = (factor: number) => Value.exact(Rational.fromInteger(factor).multiply(Rational.powerOfTen(exponent)));

  expectSame(times(5), evaluate('RectangularToR', 'Degree', times(3), times(4)));
});

test('an equal sum of roots on both axes has the angle 45°, although no step divides by it', () => {
  const sum = Arithmetic.add(parse('1'), parse('√2'));

  expectSame(parse('45'), evaluate('RectangularToTheta', 'Degree', sum, sum));
});

// Section Own choices of story 9, Units; decimal digits are an own calculation.
test.each<[angle: string, from: AngleUnit, to: AngleUnit, expected: string]>([
  ['30', 'Degree', 'Radian', 'π/6'],
  ['0', 'Degree', 'Radian', '0'],
  ['90', 'Degree', 'Gradian', '100'],
  ['√2', 'Degree', 'Gradian', '10√2/9'],
  ['50', 'Gradian', 'Degree', '45'],
  ['50', 'Gradian', 'Radian', 'π/4'],
  ['2π', 'Radian', 'Degree', '360'],
  ['π/6', 'Radian', 'Gradian', '100/3'],
  ['1', 'Radian', 'Degree', '57.29577951308'],
  ['30.', 'Degree', 'Radian', '0.5235987755983'],
  ['1.5', 'Degree', 'Gradian', '1.666666666667'],
  ['1.570796326795', 'Radian', 'Degree', '90.'],
  ['√2', 'Radian', 'Radian', '√2'],
  ['1E-50', 'Degree', 'Radian', '1.745329251994E-52'],
])('the angle %s is converted from %s to %s: %s', (angle, from, to, expected) => {
  expectSame(parse(expected), Trigonometry.convert(parse(angle), from, to));
});

test('a conversion can overflow', () => {
  expectError('Overflow', () => Trigonometry.convert(parse('1E99'), 'Radian', 'Degree'));
});

test('all 250 places of π, against the formula of Machin: π = 16·atan(1/5) − 4·atan(1/239)', () => {
  const scale = 10n ** 270n;
  const pi = (16n * arcTangentOfInverse(5n, scale)) - (4n * arcTangentOfInverse(239n, scale));

  expect(Trigonometry.pi.multiply(Rational.powerOfTen(250)).numerator).toBe(pi / (10n ** 20n));
});

function arcTangentOfInverse(value: bigint, scale: bigint): bigint {
  let sum = 0n;
  let power = scale / value;
  for (let i = 1n; power !== 0n; i += 2n) {
    sum += i % 4n === 1n ? power / i : -(power / i);
    power /= value * value;
  }

  return sum;
}

// Own choice, Nesting: 50 functions inside each other work, one more is an error and no stack overflow.
test.each<[count: number, isTooLong: boolean]>([
  [50, false],
  [51, true],
  [298, true],
])('%i functions inside each other are too many: %s', (count, isTooLong) => {
  const calculator = new Ti30xCalculator();
  const functions = Array.from({ length: count }, (_, i): Ti30xKey => (i % 2 === 0 ? 'Cosine' : 'Sine'));
  for (const key of [...functions, 'Digit1', 'Enter'] as const) {
    calculator.press(key);
  }

  expect(calculator.screen.lines[0] === 'Error').toBe(isTooLong);
});
