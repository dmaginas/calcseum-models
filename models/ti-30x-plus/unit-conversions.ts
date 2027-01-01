import { lazy } from './lazy';
import { Rational } from './rational';
import * as Trigonometry from './trigonometry';
import { Value } from './value';

/**
 * The 40 conversions with their pages (section Conversions of units of ti30x-behaviour.md). The factors come from NIST SP
 * 811, Appendix B, with all digits of the definitions.
 */

/** Two units, which one row converts in both directions: `to = (from + offset) × factor`. */
export class UnitPair {
  readonly from: string;
  readonly to: string;
  readonly factor: Rational;

  /** What is added before the factor; 0 for all but the temperatures. */
  readonly offset: Rational;
  readonly forward: UnitConversion;
  readonly back: UnitConversion;

  constructor(from: string, to: string, factor: Rational | string, offset = '0') {
    this.from = from;
    this.to = to;
    this.factor = typeof factor === 'string' ? Rational.parse(factor) : factor;
    this.offset = Rational.parse(offset);
    this.forward = new UnitConversion(this, false);
    this.back = new UnitConversion(this, true);
  }
}

/** One direction of a pair, for example `in▸cm`. */
export class UnitConversion {
  readonly pair: UnitPair;
  readonly isBack: boolean;

  /** The text of its symbol, without the free place before it. */
  readonly text: string;

  constructor(pair: UnitPair, isBack: boolean) {
    this.pair = pair;
    this.isBack = isBack;
    this.text = isBack ? `${pair.to}▸${pair.from}` : `${pair.from}▸${pair.to}`;
  }

  /**
   * Converts all digits of the value and rounds once; the result is always decimal (own choice Value).
   * @throws Ti30xException Overflow.
   */
  convert(value: Value): Value {
    const number = Trigonometry.approximate(value);
    const { factor, offset } = this.pair;
    return Value.decimal(this.isBack ? number.divide(factor).subtract(offset) : number.add(offset).multiply(factor));
  }
}

/** A page of 2nd [convert]; each pair is a row with both directions. */
export class ConversionPage {
  readonly title: string;
  readonly pairs: readonly UnitPair[];

  constructor(title: string, pairs: readonly UnitPair[]) {
    this.title = title;
    this.pairs = pairs;
  }

  /** The conversion in a row, at the left the one there and at the right the one back. */
  at(row: number, column: number): UnitConversion {
    const pair = this.pairs[row]!;
    return column === 0 ? pair.forward : pair.back;
  }
}

const quotient = (numerator: bigint, denominator: bigint) => Rational.create(numerator, denominator);

export const pages = lazy((): readonly ConversionPage[] => [
  new ConversionPage('English-Metric', [
    new UnitPair('in', 'cm', '2.54'),
    new UnitPair('ft', 'm', '0.3048'),
    new UnitPair('yd', 'm', '0.9144'),
    new UnitPair('mile', 'km', '1.609344'),
    new UnitPair('acre', 'm²', '4046.8564224'),
    new UnitPair('gal US', 'L', '3.785411784'),
    new UnitPair('gal UK', 'L', '4.54609'),
    new UnitPair('oz', 'gm', '28.349523125'),
    new UnitPair('lb', 'kg', '0.45359237'),
  ]),
  new ConversionPage('Temperature', [
    new UnitPair('°F', '°C', quotient(5n, 9n), '-32'),
    new UnitPair('°C', 'K', Rational.one, '273.15'),
  ]),
  new ConversionPage('Speed, Length', [
    new UnitPair('km/h', 'm/s', quotient(1000n, 3600n)),
    new UnitPair('LitYr', 'm', '9460730472580800'),
    new UnitPair('pc', 'm', Rational.fromInteger(648_000n * 149_597_870_700n).divide(Trigonometry.pi)),
    new UnitPair('Ang', 'm', '1E-10'),
  ]),
  new ConversionPage('Pressure', [
    new UnitPair('atm', 'Pa', '101325'),
    new UnitPair('mmHg', 'Pa', '133.322387415'),
  ]),
  new ConversionPage('Power, Energy', [
    new UnitPair('J', 'kWh', quotient(1n, 3_600_000n)),
    new UnitPair('J', 'cal', Rational.one.divide(Rational.parse('4.1868'))),

    // 550 pounds of force by a foot in a second.
    new UnitPair('hp', 'kW', ['0.45359237', '9.80665', '0.3048', '0.55']
      .map((factor) => Rational.parse(factor))
      .reduce((product, factor) => product.multiply(factor))),
  ]),
]);

const byText = lazy(() => new Map(
  pages().flatMap((page) => page.pairs).flatMap((pair) => [pair.forward, pair.back])
    .map((conversion) => [conversion.text, conversion])));

/** The conversion with this text; null for the text of any other symbol. */
export const find = (text: string): UnitConversion | null => byText().get(text) ?? null;

/**
 * The chosen conversion of a page, and the first row that it shows. The cursor stops at the edges (own choice).
 */
export class ConversionChoice {
  static readonly first = new ConversionChoice(0, 0, 0);

  /** The rows that fit below the title. */
  static readonly rowsShown = 4;

  readonly row: number;
  readonly column: number;
  readonly top: number;

  constructor(row: number, column: number, top: number) {
    this.row = row;
    this.column = column;
    this.top = top;
  }

  /** ▲ keeps the column. */
  up(): ConversionChoice {
    return this.row === 0 ? this : new ConversionChoice(this.row - 1, this.column, Math.min(this.top, this.row - 1));
  }

  /**
   * ▼ keeps the column.
   * @param count The rows of the page.
   */
  down(count: number): ConversionChoice {
    return this.row === count - 1
      ? this
      : new ConversionChoice(
        this.row + 1, this.column, Math.max(this.top, this.row + 1 - (ConversionChoice.rowsShown - 1)));
  }

  left(): ConversionChoice {
    return new ConversionChoice(this.row, 0, this.top);
  }

  right(): ConversionChoice {
    return new ConversionChoice(this.row, 1, this.top);
  }
}
