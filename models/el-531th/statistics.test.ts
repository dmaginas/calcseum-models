import { describe, expect, test } from 'vitest';
import { ArithmeticError, isArithmeticError } from './arithmetic-error';
import { Statistics } from './statistics';
import { DataError, DataItem, type StatisticsMode, statisticsValues } from './statistics-mode';
import { number, read } from './test-numbers';

/**
 * REQ-21 and REQ-22 of epic-sharp-el531th without keys: the data and the formulas, ported from the C# tests
 * `StatisticsDataTests` of Calcseum; those by keys are in `el531th-calculator.test.ts`. "Mathematics" was calculated with
 * mpmath and rounded to 14 digits; converted data are rounded to 14 digits first (own choice: precision). "M" is the
 * manual, and "own choice" a case of the section Own choices for story 4 in el531th-behaviour.md.
 */

/** The data of the calculated table in el531th-behaviour.md, Statistics. */
const testData = '1 2.5 | 2 4 | 3 7 2 | 5 18';

function create(mode: StatisticsMode, data: string): Statistics {
  const statistics = new Statistics(mode);
  for (const set of data.split('|').filter((text) => text !== '')) {
    expect(statistics.enter(read(set)), set).toBeNull();
  }

  return statistics;
}

function checkEstimateX(statistics: Statistics, y: string, expected: string): void {
  expect(statistics.estimateX(number(y)).filter((value) => value !== null)).toEqual(read(expected));
}

/** Mathematics: all values in the order of `statisticsValues`. */
test.each<[mode: StatisticsMode, expected: string]>([
  [
    'Linear',
    '5 2.8 1.4832396974191 1.3266499161422 1.4E1 4.8E1 7.7 6.0786511661717 5.4369108876273 3.85E1 4.4425E2 '
      + '1.425E2 9.6216802823251E-1 -3.3409090909091 3.9431818181818 none',
  ],
  [
    'Quadratic',
    '5 2.8 1.4832396974191 1.3266499161422 1.4E1 4.8E1 7.7 6.0786511661717 5.4369108876273 3.85E1 4.4425E2 '
      + '1.425E2 none 2.695652173913 -9.8913043478261E-1 8.0978260869565E-1',
  ],
  [
    'Exponential',
    '5 2.8 1.4832396974191 1.3266499161422 1.4E1 4.8E1 1.8169554298002 7.3860461459879E-1 6.6062805069517E-1 '
      + '9.0847771490009 1.8688782276228E1 2.9816199137927E1 9.9924976347016E-1 1.527593357066 4.9759353644595E-1 '
      + 'none',
  ],
  [
    'Logarithmic',
    '5 8.9996193406605E-1 5.9895407079425E-1 5.3572080707847E-1 4.4998096703303 5.4846413295236 7.7 '
      + '6.0786511661717 5.4369108876273 3.85E1 4.4425E2 4.7123043187407E1 8.5656971923747E-1 -1.2349047731375E-1 '
      + '8.6931348773465 none',
  ],
  [
    'Power',
    '5 8.9996193406605E-1 5.9895407079425E-1 5.3572080707847E-1 4.4998096703303 5.4846413295236 '
      + '1.8169554298002 7.3860461459879E-1 6.6062805069517E-1 9.0847771490009 1.8688782276228E1 9.8883815208156 '
      + '9.6771342923192E-1 2.1022164079775 1.1933429277676 none',
  ],
  [
    'Inverse',
    '5 4.7333333333333E-1 3.1304951684997E-1 2.8E-1 2.3666666666667 1.5122222222222 7.7 6.0786511661717 '
      + '5.4369108876273 3.85E1 4.4425E2 1.2766666666667E1 -7.1688117171256E-1 1.4288832199546E1 '
      + '-1.3920068027211E1 none',
  ],
])('the values of %s', (mode, expected) => {
  const statistics = create(mode, testData);
  const texts = expected.split(' ');
  expect(texts).toHaveLength(statisticsValues.length);
  for (const [i, value] of statisticsValues.entries()) {
    const text = texts[i]!;
    expect(Statistics.has(mode, value), value).toBe(text !== 'none');
    if (text !== 'none') {
      expect(statistics.calculate(value), value).toEqual(number(text));
    }
  }
});

/** Mathematics: 4 y' and 10 x'. */
test.each<[mode: StatisticsMode, y: string, x: string]>([
  ['Linear', '1.2431818181818E1', '3.3832853025937'],
  ['Quadratic', '1.1695652173913E1', '3.6755605083379 -2.4540839982708'],
  ['Exponential', '1.117934270026E1', '3.7759565340468'],
  ['Logarithmic', '1.1927753383606E1', '3.2044437748002'],
  ['Power', '1.099363855324E1', '3.6947426134591'],
  ['Inverse', '1.0808815192744E1', '3.2456546163506'],
])("%s estimates y' %s and x' %s", (mode, y, x) => {
  const statistics = create(mode, testData);
  expect(statistics.estimateY(number('4'))).toEqual(number(y));
  checkEstimateX(statistics, '10', x);
});

/**
 * Mathematics: −b and the root cancel each other in all but the last digits, in the first or the second value. The data
 * are exactly y = 10⁷x + x² and y = −10⁷x + x².
 */
test.each([
  ['0 0 | 1 10000001 | -1 -9999999', '1', '9.9999999999999E-8 -1E7'],
  ['0 0 | 1 10000001 | -1 -9999999', '1E-90', '1E-97 -1E7'],
  ['0 0 | 1 -9999999 | -1 10000001', '1', '1E7 -9.9999999999999E-8'],
  ['0 0 | 1 -9999999 | -1 10000001', '-1E-90', '1E7 1E-97'],
])("the parabola of %s is exact: %s x' is %s", (data, y, x) => {
  checkEstimateX(create('Quadratic', data), y, x);
});

/** Mathematics; own choices: two values, limits of x' and y'. "none" is Error 2. */
test.each<[mode: StatisticsMode, data: string, y: string, x: string, yAtMinusOne: string]>([
  ['Quadratic', '1 0 | 4 3 | -2 3', '0', '1', '1.3333333333333'], // y = (x − 1)² ÷ 3
  ['Quadratic', '1 0 | 4 3 | -2 3', '-1', 'none', '1.3333333333333'],
  ['Quadratic', '0 1 | 1 3 | 2 5', '7', '3', '-1'], // c = 0
  ['Quadratic', '0 4 | 1 4 | 2 4', '4', 'none', '4'], // b = c = 0
  ['Quadratic', '0 0 | 1 1 | -1 1', '4', '2 -2', '1'], // b = 0
  ['Linear', '1 2 | 2 2', '2', 'none', '2'],
  ['Exponential', '1 1 | 2 1', '1', 'none', '1'],
  ['Exponential', '1 1 | 2 1', '0', 'none', '1'],
  ['Logarithmic', '1 3 | 2 3', '3', 'none', 'none'],
  ['Power', '1 3 | 2 3', '3', 'none', 'none'],
  ['Inverse', '1 3 | 2 2', '1', 'none', '-1'], // y = 1 + 2 ÷ x, so y = a
  ['Inverse', '1 3 | 2 3', '4', 'none', '3'],
  ['Inverse', '1 3 | 2 2', '3', '1', '-1'],
])("%s with %s: %s x' is %s, and −1 y' is %s", (mode, data, y, x, yAtMinusOne) => {
  const statistics = create(mode, data);
  if (x === 'none') {
    expect(() => statistics.estimateX(number(y))).toThrow(ArithmeticError);
  } else {
    checkEstimateX(statistics, y, x);
  }

  if (yAtMinusOne === 'none') {
    expect(() => statistics.estimateY(number('-1'))).toThrow(ArithmeticError);
    expect(() => statistics.estimateY(number('0'))).toThrow(ArithmeticError);
  } else {
    expect(statistics.estimateY(number('-1'))).toEqual(number(yAtMinusOne));
  }
});

/** Own choice: x' does not take y ≤ 0 in EXP and PWR, y' does not take 0 in INV. */
test('estimates reject unsuitable numbers', () => {
  for (const mode of ['Exponential', 'Power'] as const) {
    expect(() => create(mode, testData).estimateX(number('0'))).toThrow(ArithmeticError);
    expect(() => create(mode, testData).estimateX(number('-1'))).toThrow(ArithmeticError);
  }

  expect(() => create('Inverse', testData).estimateY(number('0'))).toThrow(ArithmeticError);
});

/**
 * Own choices: missing data and too large in between. The names are the values with a result; all others that the mode
 * has are Error 2.
 */
test.each<[mode: StatisticsMode, data: string, names: string]>([
  ['SingleVariable', '', 'Count SumX SumXSquared'],
  ['SingleVariable', '7', 'Count MeanX PopulationDeviationX SumX SumXSquared'],
  ['SingleVariable', '1E60', 'Count MeanX SumX'],
  ['SingleVariable', '1 6E99 | 1 6E99', ''],
  ['SingleVariable', '0 6E99 | 0 6E99', 'SumX SumXSquared'],
  ['Linear', '', 'Count SumX SumXSquared SumY SumYSquared SumXY'],
  [
    'Linear',
    '3 1 | 3 2',
    'Count MeanX SampleDeviationX PopulationDeviationX SumX SumXSquared MeanY SampleDeviationY '
      + 'PopulationDeviationY SumY SumYSquared SumXY',
  ],
  [
    'Linear',
    '1 2 | 2 2',
    'Count MeanX SampleDeviationX PopulationDeviationX SumX SumXSquared MeanY SampleDeviationY '
      + 'PopulationDeviationY SumY SumYSquared SumXY CoefficientA CoefficientB',
  ],
  [ // Σy² is only a part of sy, σy, and r.
    'Linear',
    '1 1E60 | 2 2E60',
    'Count MeanX SampleDeviationX PopulationDeviationX SumX SumXSquared MeanY SumY SumXY CoefficientA '
      + 'CoefficientB',
  ],
  [ // Σx²
    'Linear',
    '1E60 1 | 2E60 2',
    'Count MeanX SumX MeanY SampleDeviationY PopulationDeviationY SumY SumYSquared SumXY',
  ],
  [ // Σxy is 5E101.
    'Linear',
    '1E49 1E52 | 2E49 2E52',
    'Count MeanX SampleDeviationX PopulationDeviationX SumX SumXSquared MeanY SumY',
  ],
  [
    'Quadratic',
    '1 1 | 2 2',
    'Count MeanX SampleDeviationX PopulationDeviationX SumX SumXSquared MeanY SampleDeviationY '
      + 'PopulationDeviationY SumY SumYSquared SumXY',
  ],
  [ // Σx⁴
    'Quadratic',
    '1E26 1 | 2E26 2 | 3E26 4',
    'Count MeanX SampleDeviationX PopulationDeviationX SumX SumXSquared MeanY SampleDeviationY '
      + 'PopulationDeviationY SumY SumYSquared SumXY',
  ],
])('%s with the data "%s" has a result only for %s', (mode, data, names) => {
  const statistics = create(mode, data);
  const withResult = statisticsValues.filter((value) => Statistics.has(mode, value)).filter((value) => {
    try {
      statistics.calculate(value);
      return true;
    } catch (error) {
      expect(isArithmeticError(error), `${value}: ${String(error)}`).toBe(true);
      return false;
    }
  });
  expect(withResult).toEqual(names.split(' ').filter((name) => name !== ''));

  if (mode !== 'SingleVariable' && !names.includes('CoefficientA')) {
    expect(() => statistics.estimateX(number('1'))).toThrow(ArithmeticError);
    expect(() => statistics.estimateY(number('1'))).toThrow(ArithmeticError);
  }
});

describe('data', () => {
  /** Own choices: unsuitable data, frequency, number of values. */
  test.each<[mode: StatisticsMode, suitable: string, unsuitable: string]>([
    [
      'SingleVariable',
      '0 | -1.5 | 5 1 | 5 1E12 | 5 2.9999999999998 | 5 3.0000000000002',
      '5 0 | 5 -1 | 5 2.5 | 5 2.9999999999997 | 5 3.0000000000003 | 5 1E-99',
    ],
    ['Linear', '0 0 | -1 -2 | 1 2 3', '1 2 0 | 1 2 0.5'],
    ['Quadratic', '0 0 | -1 -2 | 1 2 3', '1 2 0 | 1 2 0.5'],
    ['Exponential', '0 1 | -1 1E-99', '1 0 | 1 -1'],
    ['Logarithmic', '1 0 | 1E-99 -1', '0 1 | -1 1'],
    ['Power', '1 1', '0 1 | -1 1 | 1 0 | 1 -1'],
    ['Inverse', '-1 0 | 1 -1', '0 1'],
  ])('%s takes %s, but not %s', (mode, suitable, unsuitable) => {
    create(mode, suitable);
    for (const set of unsuitable.split('|')) {
      const statistics = new Statistics(mode);
      expect(statistics.enter(read(set)), set).toBe(DataError.Unsuitable);
      expect(statistics.setCount).toBe(0);
    }
  });

  /** Own choice: frequency; a value that is almost whole counts as whole. */
  test('an almost whole frequency becomes whole', () => {
    const statistics = create('SingleVariable', '5 2.9999999999998 | 5 3.0000000000002');
    expect(statistics.calculate('Count')).toEqual(number('6'));
  });

  /** Own choice: number of values; one and a frequency in SD, two and a frequency in the other modes. */
  test.each<[mode: StatisticsMode, tooFew: string, tooMany: string]>([
    ['SingleVariable', '', '1 2 3'],
    ['Linear', '1', '1 2 3 4'],
  ])('%s rejects the wrong number of values', (mode, tooFew, tooMany) => {
    const statistics = new Statistics(mode);
    expect(statistics.enter(read(tooFew))).toBe(DataError.WrongCount);
    expect(statistics.enter(read(tooMany))).toBe(DataError.WrongCount);
    expect(statistics.setCount).toBe(0);
  });

  /** M Data Entry: 100 items; own choice: a typed frequency counts, also by a correction. */
  test('a frequency by a correction counts as an item', () => {
    const statistics = create('SingleVariable', Array.from({ length: 99 }, () => '1').join('|'));
    expect(statistics.selectFirst()).toBe(true);
    expect(statistics.enter(read('2 1'))).toBeNull();
    expect(statistics.selectPrevious()).toBe(false);
    for (let i = 0; i < 3; i++) {
      expect(statistics.selectNext()).toBe(true);
    }

    expect(statistics.selected?.name).toBe('N2');
    expect(statistics.enter(read('1'))).toBe(DataError.TooMany);
    statistics.endSelection();
    expect(statistics.repeat()).toBe(DataError.TooMany);
    expect(statistics.enter(read('1'))).toBe(DataError.TooMany);
    expect(statistics.setCount).toBe(99);

    // The frequency that is there already can change.
    expect(statistics.selectFirst() && statistics.selectNext()).toBe(true);
    expect(statistics.enter(read('5'))).toBeNull();
    expect(statistics.calculate('Count')).toEqual(number('103'));
  });

  /**
   * Own choices: an error at DATA changes no data, also not by the valid values of a correction; more values than the set
   * has from the item on are Error 1.
   */
  test('a rejected correction changes nothing', () => {
    const statistics = create('Power', '1 2 3');
    expect(statistics.selectFirst()).toBe(true);
    expect(statistics.enter(read('5 0'))).toBe(DataError.Unsuitable);
    expect(statistics.enter(read('5 6 0'))).toBe(DataError.Unsuitable);
    expect(statistics.selected).toEqual(new DataItem('X', 1, number('1')));
    expect(statistics.selectNext()).toBe(true);
    expect(statistics.enter(read('1 2 3'))).toBe(DataError.WrongCount);
    expect(statistics.selected).toEqual(new DataItem('Y', 1, number('2')));
  });
});
