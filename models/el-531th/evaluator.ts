import type { AngularUnit } from './angular-unit';
import { ArithmeticError, isArithmeticError } from './arithmetic-error';
import type { Ending } from './calculation';
import { El531thNumber } from './el531th-number';
import * as functions from './el531th-functions';
import { El531thValue } from './el531th-value';
import { Equation } from './equation';
import type { Memories } from './memories';
import type { NumberBase } from './number-base';
import { Sexagesimal } from './sexagesimal';
import type { Statistics } from './statistics';
import { Symbol, type SymbolKind } from './symbol';

/** Error 1 to 4 and the symbol of the equation where the cursor goes. */
export interface EquationError {
  readonly number: number;
  readonly place: number;
}

/** The operation that was calculated last, with the number that stays for the next calculation. */
export class Constant {
  readonly operation: SymbolKind;
  readonly number: El531thValue;

  constructor(operation: SymbolKind, number: El531thValue) {
    this.operation = operation;
    this.number = number;
  }

  /** Completes a number to an equation: × keeps its first number, the other operations their second one. */
  complete(number: Equation): Equation {
    const constant = new Symbol('Constant', { value: this.number });
    const operation = new Symbol(this.operation);
    return this.operation === 'Multiply'
      ? Equation.empty.append([constant, operation, ...number.symbols])
      : number.append([operation, constant]);
  }
}

/**
 * The result of an equation. `other` is only after a conversion of coordinates, θ or y, and with two values x' in QUAD, the
 * second one. `lastOperation` is null if + − × ÷ was not the last thing that was calculated. `data` is only with DATA: its
 * values. If `error` is not null, there is no value.
 */
export interface Evaluation {
  readonly value: El531thValue;
  readonly other: El531thValue | null;
  readonly lastOperation: Constant | null;
  readonly data: readonly El531thNumber[] | null;
  readonly error: EquationError | null;
}

const createEvaluation = (value: El531thValue, more: Partial<Omit<Evaluation, 'value'>> = {}): Evaluation =>
  ({ value, other: null, lastOperation: null, data: null, error: null, ...more });

const maxPendingNumbers = 10;
const maxPendingNumbersInStatistics = 5;

/** In QUAD, if the equation contains a, b, or c. */
const maxPendingNumbersWithCoefficients = 1;
const maxPendingOperations = 24;

/** The exponents of edited numbers can be longer than two digits. All above this are equally too large. */
const largestExponent = 9999n;

/** The levels of the priority; a higher one comes first. */
const Level = {
  Parenthesis: 0,
  /** OR, XOR, and XNOR. */
  Or: 1,
  And: 2,
  Sum: 3,
  Product: 4,
  /** nPr and nCr. */
  Selection: 5,
  /** A multiplication without × before a function. */
  ImpliedProductOfFunction: 6,
  /** A function before its argument, or a sign. */
  Prefix: 7,
  /** A multiplication without × before a value or a parenthesis. */
  ImpliedProduct: 8,
  /** yˣ and ˣ√. */
  Power: 9,
  SignOfExponent: 10,
  /** The sign `r`. */
  Fraction: 11,
} as const;

type Level = (typeof Level)[keyof typeof Level];

/**
 * An operation, a function, a sign, or an open parenthesis that is not finished. `hasWholePart` is only for a mixed
 * number, whose two signs `r` wait as one; the place is that of the second.
 */
interface Waiting {
  readonly kind: SymbolKind;
  readonly level: Level;
  readonly place: number;
  readonly hasWholePart?: boolean;
}

class EquationException extends Error {
  readonly error: EquationError;

  constructor(error: EquationError) {
    super(`Error ${error.number}`);
    this.error = error;
  }
}

const zero = new El531thValue(El531thNumber.zero);

/**
 * Calculates an equation with its ending from left to right in one pass. What has to wait for a parenthesis or a higher
 * level is pending; its number is limited. `unit` is the angular unit of the calculator, before a conversion; `base` its
 * base, before a conversion, null with decimal numbers; `statistics` is null in the normal mode.
 */
export function evaluate(
  symbols: readonly Symbol[], ending: Ending, memories: Memories, unit: AngularUnit, base: NumberBase | null,
  statistics: Statistics | null,
): Evaluation {
  try {
    const evaluator = new Evaluator(symbols, ending, memories, unit, base, statistics);
    evaluator.run();
    return evaluator.finish();
  } catch (error) {
    if (error instanceof EquationException) {
      return createEvaluation(zero, { error: error.error });
    }

    throw error;
  }
}

class Evaluator {
  readonly #waiting: Waiting[] = [];
  readonly #numbers: El531thValue[] = [];
  #lastOperation: Constant | null = null;
  #place = 0;

  readonly #symbols: readonly Symbol[];
  readonly #ending: Ending;
  readonly #memories: Memories;
  readonly #unit: AngularUnit;
  readonly #base: NumberBase | null;
  readonly #statistics: Statistics | null;
  readonly #maxPendingNumbers: number;

  constructor(
    symbols: readonly Symbol[], ending: Ending, memories: Memories, unit: AngularUnit, base: NumberBase | null,
    statistics: Statistics | null,
  ) {
    this.#symbols = symbols;
    this.#ending = ending;
    this.#memories = memories;
    this.#unit = unit;
    this.#base = base;
    this.#statistics = statistics;
    this.#maxPendingNumbers = statistics === null ? maxPendingNumbers
      : statistics.mode === 'Quadratic' && symbols.some((symbol) => symbol.isCoefficient)
        ? maxPendingNumbersWithCoefficients
        : maxPendingNumbersInStatistics;
  }

  /** The keys enter logical operations, NOT, and NEG only in a base. */
  private get currentBase(): NumberBase {
    if (this.#base === null) {
      throw new Error('Decimal numbers have no bits.');
    }

    return this.#base;
  }

  /** The keys enter statistics values, x', and y' only in the statistics mode. */
  private get currentStatistics(): Statistics {
    if (this.#statistics === null) {
      throw new Error('There are no statistics.');
    }

    return this.#statistics;
  }

  /** A method and no property, so that its type is not narrowed after a comparison. */
  private current(): SymbolKind | null {
    return this.#place < this.#symbols.length ? this.#symbols[this.#place]!.kind : null;
  }

  private pop(): El531thValue {
    return this.#numbers.pop()!;
  }

  private get lastWaiting(): Waiting | undefined {
    return this.#waiting.at(-1);
  }

  /** Reads all symbols. Afterwards, some operations can still wait. */
  run(): void {
    this.readValue();
    for (let kind = this.current(); kind !== null; kind = this.current()) {
      const symbol = this.#symbols[this.#place]!;
      switch (kind) {
        case 'Add':
        case 'Subtract':
          this.readOperation(kind, Level.Sum);
          continue;
        case 'Multiply':
        case 'Divide':
          this.readOperation(kind, Level.Product);
          continue;
        case 'And':
          this.readOperation(kind, Level.And);
          continue;
        case 'Or':
        case 'Xor':
        case 'Xnor':
          this.readOperation(kind, Level.Or);
          continue;
        case 'Permutations':
        case 'Combinations':
          this.readOperation(kind, Level.Selection);
          continue;
        case 'Power':
        case 'Root':
          this.readOperation(kind, Level.Power);
          continue;
        case 'Fraction':
          this.readFractionSign();
          continue;
        case 'Close':
          this.closeParenthesis();
          continue;
        case 'Comma':
          this.readComma();
          continue;
      }

      if (symbol.isFunctionAfterArgument) {
        this.calculateDownTo(Level.Fraction);
        this.checkPending(this.#waiting.length);
        this.calculateFunction(kind, this.#place);
        this.#place++;
      } else if (symbol.isFunctionBeforeArgument) {
        this.push({ kind: 'Multiply', level: Level.ImpliedProductOfFunction, place: this.#place });
        this.readValue();
      } else if (
        kind === 'Open' || kind === 'Memory' || kind === 'Statistics' || kind === 'Pi' || kind === 'Constant'
        || ((kind === 'Digit' || kind === 'Point') && !this.#symbols[this.#place - 1]!.isPartOfNumber)
      ) {
        this.push({ kind: 'Multiply', level: Level.ImpliedProduct, place: this.#place });
        this.readValue();
      } else {
        throw this.invalid();
      }
    }
  }

  /** Calculates what still waits, and then the ending. Parentheses that are still open end here. */
  finish(): Evaluation {
    if (this.#ending.kind === 'Percent') {
      return createEvaluation(new El531thValue(this.calculatePercent()));
    }

    this.calculateDownTo(Level.Parenthesis);
    if (this.#ending.kind === 'Data') {
      return createEvaluation(zero, { data: this.#numbers.map((number) => number.number) });
    }

    const result = this.pop();
    const value = result.number;
    const base = this.#base;
    if (base !== null) {
      const converted = this.checkRange(() => base.convert(value), this.#place);
      return createEvaluation(new El531thValue(converted), { lastOperation: this.#lastOperation });
    }

    if (this.#ending.kind === 'ConvertAngle') {
      const converted = this.checkRange(() => functions.convertToNextUnit(value, this.#unit), this.#place);
      return createEvaluation(new El531thValue(converted));
    }

    if (this.#ending.kind === 'EstimateX') {
      const [shown, second] = this.checkRange(() => this.currentStatistics.estimateX(value), this.#place);
      return createEvaluation(new El531thValue(shown), { other: second === null ? null : new El531thValue(second) });
    }

    if (this.#ending.kind === 'EstimateY') {
      return createEvaluation(
        new El531thValue(this.checkRange(() => this.currentStatistics.estimateY(value), this.#place)));
    }

    if (!this.#ending.takesPair) {
      return createEvaluation(result.toResult(), { lastOperation: this.#lastOperation });
    }

    const x = this.#numbers.pop();
    if (x === undefined) { // There was no comma.
      throw this.invalid();
    }

    const first = x.number;
    const [left, right] = this.checkRange(
      () => this.#ending.kind === 'ToPolar'
        ? functions.toPolar(first, value, this.#unit)
        : functions.toRectangular(first, value, this.#unit),
      this.#place);
    return createEvaluation(new El531thValue(left), { other: new El531thValue(right) });
  }

  /** The percentage belongs to the last operation + − × ÷ outside all parentheses. */
  private calculatePercent(): El531thNumber {
    while (this.#waiting.some((operation) => operation.kind === 'Open')) {
      this.calculateDownTo(Level.Sum);
      this.#waiting.pop();
    }

    this.calculateDownTo(Level.Selection);
    const percentage = this.pop().number;
    const last = this.#waiting.pop();
    if (last === undefined) {
      return functions.takePercent(El531thNumber.create(1, 0), percentage);
    }

    const value = this.pop().number;
    this.#numbers.push(new El531thValue(this.checkRange(
      () => {
        switch (last.kind) {
          case 'Add':
            return functions.addPercent(value, percentage);
          case 'Subtract':
            return functions.addPercent(value, percentage.negate());
          case 'Multiply':
            return functions.takePercent(value, percentage);
          case 'Divide':
            return functions.divideByPercent(value, percentage);
          default:
            throw new Error(`${last.kind} takes no percentage.`);
        }
      },
      last.place)));
    this.calculateDownTo(Level.Sum);
    return this.pop().number;
  }

  /** Outside all parentheses, a comma separates two coordinates or the values of DATA. The earlier ones stay below. */
  private readComma(): void {
    this.calculateDownTo(Level.Sum);
    if (this.#waiting.length > 0 || this.#numbers.length >= this.#ending.maxValues) {
      throw this.invalid();
    }

    this.#place++;
    this.readValue();
  }

  private readOperation(kind: SymbolKind, level: Level): void {
    this.push({ kind, level, place: this.#place });
    this.#place++;
    this.readValue();
  }

  /**
   * Reads the `r` of a fraction and the value after it. The parts wait together until something else follows, so that a
   * second `r` can make a mixed number of them.
   */
  private readFractionSign(): void {
    if (this.#symbols[this.#place - 1]!.isFunctionAfterArgument) {
      throw this.invalid();
    }

    const last = this.lastWaiting;
    if (last === undefined || last.kind !== 'Fraction') {
      this.push({ kind: 'Fraction', level: Level.Fraction, place: this.#place });
    } else if (!last.hasWholePart) {
      this.#waiting[this.#waiting.length - 1] = { ...last, place: this.#place, hasWholePart: true };
    } else {
      throw this.invalid();
    }

    this.#place++;
    const current = this.current();
    if (!(current === 'Digit' || current === 'Point' || current === 'Memory' || current === 'Statistics'
      || current === 'Pi' || current === 'Constant' || current === 'Open')) {
      throw this.invalid();
    }

    this.readValue();
  }

  /** Reads a number, π, a memory, a statistics value, or K, with all parentheses, signs, and functions before it. */
  private readValue(): void {
    for (;;) {
      if (this.current() === 'Sign') {
        const before = this.#place > 0 ? this.#symbols[this.#place - 1]!.kind : null;
        const isInExponent = before === 'Power' || before === 'Root';
        this.#waiting.push({ kind: 'Sign', level: isInExponent ? Level.SignOfExponent : Level.Prefix, place: this.#place });
        this.#place++;
      }

      const current = this.current();
      switch (current) {
        case 'Digit':
        case 'Point':
          this.#numbers.push(this.readNumber());
          return;
        case 'Memory':
        case 'Statistics':
        case 'Pi':
        case 'Constant': {
          const symbol = this.#symbols[this.#place]!;
          this.#numbers.push(
            current === 'Memory' ? this.#memories.get(symbol.memory).toOperand()
            : current === 'Statistics' ? this.checkRange(
              () => new El531thValue(this.currentStatistics.calculate(symbol.statistic)).toOperand(), this.#place)
            : current === 'Pi' ? new El531thValue(functions.pi)
            : symbol.value); // K is still the operand that it was, with its exact fraction.
          this.#place++;
          return;
        }
        case 'Open':
          this.#waiting.push({ kind: 'Open', level: Level.Parenthesis, place: this.#place });
          this.checkPending(this.#waiting.length);
          this.#place++;
          break;
        default:
          if (current !== null && this.#symbols[this.#place]!.isFunctionBeforeArgument) {
            this.checkPending(this.#waiting.length); // The function itself does not wait yet.
            this.#waiting.push({ kind: current, level: Level.Prefix, place: this.#place });
            this.#place++;
            break;
          }

          throw this.invalid();
      }
    }
  }

  private readNumber(): El531thValue {
    const start = this.#place;
    const base = this.#base;
    if (base !== null) {
      const digits = this.readDigits();
      return this.checkRange(() => new El531thValue(base.read(digits)).toOperand(), start);
    }

    const [significand, places] = this.readDecimal();
    if (this.current() === 'Sexagesimal') {
      return this.readTime(start, significand, places);
    }

    let exponent = 0;
    if (this.current() === 'Exponent') {
      this.#place++;
      const isNegative = this.current() === 'Sign';
      if (isNegative) {
        this.#place++;
      }

      const digits = this.readDigits();
      if (digits.length === 0) {
        throw this.invalid();
      }

      const parsed = BigInt(digits);
      exponent = Number(parsed < largestExponent ? parsed : largestExponent);
      exponent = isNegative ? -exponent : exponent;
    }

    return this.checkRange(
      () => new El531thValue(El531thNumber.create(significand, exponent - (places ?? 0))).toOperand(), start);
  }

  /**
   * Reads the rest of a time. Behind a number with a decimal point, only the seconds can have a °. `start` is the place
   * of the degrees, which are read already.
   */
  private readTime(start: number, degrees: bigint, places: number | null): El531thValue {
    let [sum, power, unit] = [degrees, 0, 1];
    const createTime = () => this.checkRange(
      () => {
        const number = El531thNumber.fromRatio(sum, BigInt(unit), -power);
        if (!Sexagesimal.isInRange(number)) {
          throw new ArithmeticError('The time is outside the range.');
        }

        return new El531thValue(number, 'Time');
      },
      start);
    for (; this.current() === 'Sexagesimal' && unit < 3600; unit *= 60) {
      if (places !== null) {
        throw this.invalid();
      }

      this.#place++;
      if (!(this.current() === 'Digit' || this.current() === 'Point')) {
        return createTime();
      }

      let part: bigint;
      [part, places] = this.readDecimal();
      power = places ?? 0;
      sum = sum * 60n * 10n ** BigInt(power) + part;
    }

    if (this.current() === 'Sexagesimal') {
      this.#place++;
    }

    return createTime();
  }

  /** Reads digits with or without a decimal point: all digits, and the number of those behind the point; null without one. */
  private readDecimal(): [significand: bigint, places: number | null] {
    let digits = this.readDigits();
    let places: number | null = null;
    if (this.current() === 'Point') {
      this.#place++;
      const rest = this.readDigits();
      digits += rest;
      places = rest.length;
    }

    if (digits.length === 0) {
      throw this.invalid();
    }

    return [BigInt(digits), places];
  }

  private readDigits(): string {
    let digits = '';
    for (; this.current() === 'Digit'; this.#place++) {
      digits += this.#symbols[this.#place]!.text;
    }

    return digits;
  }

  private closeParenthesis(): void {
    this.calculateDownTo(Level.Or);
    if (this.#waiting.length === 0) {
      throw this.invalid();
    }

    this.#waiting.pop();
    this.#place++;
  }

  /** Equal levels are calculated from left to right. The new operation itself does not wait yet. */
  private push(operation: Waiting): void {
    this.calculateDownTo(operation.level);
    this.#waiting.push(operation);
    this.checkPending(this.#waiting.length - 1);
  }

  /** Calculates the last operations as long as they have at least this level. */
  private calculateDownTo(level: Level): void {
    while (this.#waiting.length > 0 && this.lastWaiting!.level >= level) {
      const operation = this.#waiting.pop()!;
      if (operation.kind === 'Sign') {
        this.#numbers.push(this.pop().negate());
      } else if (operation.level === Level.Prefix) {
        this.calculateFunction(operation.kind, operation.place);
      } else if (operation.kind === 'Fraction') {
        this.calculateFraction(operation);
      } else if (operation.kind !== 'Open') {
        this.calculate(operation);
      }
    }
  }

  private calculateFraction(sign: Waiting): void {
    const denominator = this.pop();
    const numerator = this.pop();
    const whole = sign.hasWholePart ? this.pop() : null;
    this.#numbers.push(this.checkRange(() => El531thValue.createFraction(whole, numerator, denominator), sign.place));
    this.#lastOperation = null;
  }

  private calculate(operation: Waiting): void {
    const right = this.pop();
    const left = this.pop();
    this.#numbers.push(this.checkRange(
      () => {
        switch (operation.kind) {
          case 'Add':
            return left.add(right);
          case 'Subtract':
            return left.subtract(right);
          case 'Multiply':
            return left.multiply(right);
          case 'Divide':
            return left.divide(right);
          case 'Power':
            return El531thValue.power(left, right);
          case 'Root':
            return El531thValue.root(left, right);
          case 'Permutations':
            return new El531thValue(functions.permutations(left.number, right.number));
          case 'Combinations':
            return new El531thValue(functions.combinations(left.number, right.number));
          default:
            return new El531thValue(this.currentBase.combine(operation.kind, left.number, right.number));
        }
      },
      operation.place));
    this.#lastOperation = new Symbol(operation.kind).isArithmeticOperation
      ? new Constant(operation.kind, operation.kind === 'Multiply' ? left : right)
      : null;
  }

  /** Calculates a function of one argument. */
  private calculateFunction(kind: SymbolKind, place: number): void {
    const value = this.pop();
    this.#numbers.push(this.checkRange(
      () => {
        switch (kind) {
          case 'Square':
            return value.square();
          case 'Cube':
            return value.cube();
          case 'Reciprocal':
            return value.reciprocal();
          case 'SquareRoot':
            return value.squareRoot();
          case 'CubeRoot':
            return value.cubeRoot();
          case 'Not':
            return new El531thValue(this.currentBase.not(value.number));
          case 'Negate':
            return new El531thValue(this.currentBase.negate(value.number));
          default:
            return new El531thValue(this.calculateDecimalFunction(kind, value.number));
        }
      },
      place));
    this.#lastOperation = null;
  }

  /** These functions take no fraction and give none. */
  private calculateDecimalFunction(kind: SymbolKind, x: El531thNumber): El531thNumber {
    switch (kind) {
      case 'Factorial':
        return functions.factorial(x);
      case 'CommonLogarithm':
        return functions.commonLogarithm(x);
      case 'NaturalLogarithm':
        return functions.naturalLogarithm(x);
      case 'PowerOfTen':
        return functions.powerOfTenOf(x);
      case 'Exponential':
        return functions.exponential(x);
      case 'Sine':
        return functions.sine(x, this.#unit);
      case 'Cosine':
        return functions.cosine(x, this.#unit);
      case 'Tangent':
        return functions.tangent(x, this.#unit);
      case 'ArcSine':
        return functions.arcSine(x, this.#unit);
      case 'ArcCosine':
        return functions.arcCosine(x, this.#unit);
      case 'ArcTangent':
        return functions.arcTangent(x, this.#unit);
      case 'HyperbolicSine':
        return functions.hyperbolicSine(x);
      case 'HyperbolicCosine':
        return functions.hyperbolicCosine(x);
      case 'HyperbolicTangent':
        return functions.hyperbolicTangent(x);
      case 'ArcHyperbolicSine':
        return functions.arcHyperbolicSine(x);
      case 'ArcHyperbolicCosine':
        return functions.arcHyperbolicCosine(x);
      case 'ArcHyperbolicTangent':
        return functions.arcHyperbolicTangent(x);
      default:
        throw new Error(`${kind} is not a function of one argument.`);
    }
  }

  /**
   * Error 3 points to the first operation that is too many. A number waits together with its operation. `count`
   * operations are pending, from the first one on.
   */
  private checkPending(count: number): void {
    let numbers = 0;
    for (let i = 0; i < count; i++) {
      const level = this.#waiting[i]!.level;
      if (level !== Level.Parenthesis && level !== Level.Prefix && level !== Level.SignOfExponent) {
        numbers++;
      }

      if (i >= maxPendingOperations || numbers > this.#maxPendingNumbers) {
        throw new EquationException({ number: 3, place: this.#waiting[i]!.place });
      }
    }
  }

  /** A result from 10^100 on, a division by zero, and an argument outside its range are Error 2. */
  private checkRange<T>(calculate: () => T, place: number): T {
    try {
      return calculate();
    } catch (error) {
      if (isArithmeticError(error)) {
        throw new EquationException({ number: 2, place });
      }

      throw error;
    }
  }

  /** Error 1: the current symbol, or the end of the equation, does not fit. */
  private invalid(): EquationException {
    return new EquationException({ number: 1, place: this.#place });
  }
}
