import { lazy } from './lazy';
import { Rational } from './rational';
import { Regression } from './regression';
import { type StatValue, Statistics } from './statistics';

/**
 * One of the calculations of STAT-REG with a sample of it: its values have the names and the order of every other one, so
 * that kept numbers find their places again.
 */
export class StatisticsKind {
  static readonly all = lazy(createAll);

  readonly sample: Statistics;
  readonly #title: RegExp;
  readonly #canMissLine: boolean;

  constructor(title: string, lists: number, sample: Statistics, canMissLine = false) {
    // The lists and then the frequencies, 1 for ONE, as the setup screen writes them.
    const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    this.#title = new RegExp(`^${escaped}:${'L[1-3],'.repeat(lists)}(1|L[1-3])$`);
    this.sample = sample;
    this.#canMissLine = canMissLine;
  }

  hasTitle(title: string): boolean {
    return this.#title.test(title);
  }

  /**
   * The value may have no number: the functions never have one, S has none for a single value, and a correlation none for
   * equal values. Only 2-VAR STATS can have no line.
   */
  canMiss(value: StatValue): boolean {
    return value.isFunction || value.name === 'Sx' || value.name === 'Sy' || Regression.isCorrelation(value.name)
      || (this.#canMissLine && Regression.linear().coefficients.includes(value.name));
  }
}

function createAll(): readonly StatisticsKind[] {
  // Points that determine every equation.
  const x = [1, 2, 3, 4, 5].map((number) => Rational.fromInteger(number));
  const y = [2, 3, 7, 5, 11].map((number) => Rational.fromInteger(number));
  return [
    new StatisticsKind('1-Var', 1, Statistics.ofOne(x)),
    new StatisticsKind('2-Var', 2, Statistics.ofTwo(x, y), true),
    ...Regression.all().map((regression) =>
      new StatisticsKind(regression.title, 2, Statistics.ofRegression(regression, x, y))),
  ];
}
