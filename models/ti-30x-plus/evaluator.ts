import * as Arithmetic from './arithmetic';
import { countDigits } from './big-integer';
import * as BitwiseLogic from './bitwise-logic';
import * as ComplexNumbers from './complex-numbers';
import { Entry } from './entry';
import { Surd } from './forms';
import { Functions } from './functions';
import {
  AbsoluteTemplate, type Calculation, EntrySymbol, ExponentialTemplate, FractionTemplate, isText, type Item,
  LogarithmTemplate, MixedTemplate, PowerTemplate, ReciprocalTemplate, RootTemplate, Row, SeriesTemplate, Template, textOf,
  Texts,
} from './items';
import { lazy } from './lazy';
import * as Logarithms from './logarithms';
import type { ComplexFormat } from './mode-menu';
import * as NumberBases from './number-base';
import type { AngleUnit } from './number-format';
import * as NumberFunctions from './number-functions';
import * as Powers from './powers';
import * as Probability from './probability';
import { RandomSequence } from './random-sequence';
import { Rational } from './rational';
import * as Series from './series';
import { TermCount } from './series';
import { Statistics } from './statistics';
import { Ti30xException } from './ti30x-error';
import { Ti30xNumber } from './ti30x-number';
import { Ti30xResult } from './ti30x-result';
import * as Trigonometry from './trigonometry';
import { Value } from './value';

/** e with 40 places; 13 digits give 2.718281828459 (p. 29). */
const euler = Rational.create(27182818284590452353602874713526624977572n, 10n ** 40n);

/** Parentheses and functions nest up to here (own choice), so that no entry exhausts the stack. */
const largestNesting = 50;

/** The work of +, −, ×, ÷, and every other short step, see `TermCount`. */
const workOfStep = 4;

/** What a decimal result costs more than an exact one: it is rounded to 13 digits. */
const workOfRounding = 4;

/**
 * The work of a function, a power, or a root, that of the digits of one root, and that of a sum of roots as an
 * argument, see `TermCount`.
 */
const workOfFunction = 100;
const workOfRoot = 15;
const workOfRootArgument = 300;

/** The factors of a factorial that take one unit of work; each step of nCr and nPr takes one. */
const factorsOfFactorial = 8;

/** The work of two roots that are multiplied. */
const workOfPair = 3;

/** The digits of a coefficient that take one more unit for each pair, and the longest one of an exact power. */
const digitsOfPair = 20;
const longestCoefficient = 300n;

/**
 * The bits of a long exact fraction that take one unit of work in a step and in a power, and the longest power that is
 * calculated exactly.
 */
const bitsOfStep = 250;
const bitsOfPower = 20n;
const longestPower = 20_000n;

/** Below it, a number is so short that the length of a fraction takes no work of its own in a step. */
const shortNumber = 2n ** 100n;

/** The largest number of a radicand whose square factors are found fast. */
const largestShortRadicand = (2n ** 64n) - 1n;

/** expression, variable, lower bound, and upper bound (p. 21). */
const argumentsOfSeries = 4;

const one = lazy(() => Value.exact(Rational.one));
const two = lazy(() => Value.exact(Rational.fromInteger(2)));
const hundred = lazy(() => Value.exact(Rational.fromInteger(100)));

/** One term of a sum or a product while it is evaluated, for `TermCount`. */
type Term = NonNullable<Parameters<TermCount['take']>[1]>;

/** What all fields and arguments of one evaluation see. */
interface Surroundings {
  readonly answer: Value;

  /** The values of the variables; the running one of a sum hides the stored one. */
  readonly variables: (name: string) => Value;
  readonly unit: AngleUnit;

  /** The random numbers of the calculator; each rand and randint( takes the next one. */
  readonly random: RandomSequence;

  /** The values of the last statistics; null if there are none. */
  readonly statistics: Statistics | null;

  /** The terms of all sums and products of the evaluation. */
  readonly terms: TermCount;

  /** The element of each list in the row of a formula; null outside of a formula. */
  readonly elements: ((list: number) => Value) | null;

  /** Only the syntax is checked: every value is 1, and no function is calculated, so that no step fails. */
  readonly isCheck: boolean;

  /**
   * The texts of f(x) and g(x), already checked for all that the entry uses; null while only the syntax is checked.
   */
  readonly functions: Functions | null;

  /** The term of the innermost sum or product around the field, if there is one. */
  readonly term: Term | null;

  /** The set format of complex results: under REAL, √ of a negative number gives Domain. */
  readonly complex: ComplexFormat;

  /** The base in which a number without a sign of TYPE is read. */
  readonly base: NumberBases.NumberBase;
}

export interface Evaluation {
  readonly result: Ti30xResult;

  /** The variable or rand behind → at the end of the entry, which stores it, if there is one. */
  readonly store: EntrySymbol | null;
}

/** What the evaluator asks of each symbol again and again, for example in each term of a sum. */
interface Traits {
  readonly isDigit: boolean;
  readonly startsNumber: boolean;
  readonly isNumberPart: boolean;
  readonly isUnit: boolean;
  readonly isChoice: boolean;
  readonly isVariable: boolean;
  readonly startsOperand: boolean;
}

/** Of the end of a row. */
const noTraits: Traits = {
  isDigit: false,
  startsNumber: false,
  isNumberPart: false,
  isUnit: false,
  isChoice: false,
  isVariable: false,
  startsOperand: false,
};

/** Of a template: all but the exponent stand for an operand. */
const traitsOfTemplate: Traits = { ...noTraits, startsOperand: true };

/** By the text of the symbol; there are only as many as the calculator has symbols. */
const knownTraits = new Map<string, Traits>();

function traitsOf(item: Item | null): Traits {
  if (!(item instanceof EntrySymbol)) {
    return item === null || item instanceof PowerTemplate ? noTraits : traitsOfTemplate;
  }

  let traits = knownTraits.get(item.text);
  if (traits === undefined) {
    const { isDigit, startsNumber, isNumberPart, isUnit, isChoice, isVariable } = item;
    traits = {
      isDigit,
      startsNumber,
      isNumberPart,
      isUnit,
      isChoice,
      isVariable,
      startsOperand: startsNumber || item.isConstant || item.isOpen || item.text === Texts.negative,
    };
    knownTraits.set(item.text, traits);
  }

  return traits;
}

const isOpening = (item: Item): boolean => item instanceof EntrySymbol && item.isOpen;

/** How an item changes the number of open parentheses. */
const openedBy = (item: Item): number => (isOpening(item) ? 1 : isText(item, Texts.close) ? -1 : 0);

const syntaxError = () => new Ti30xException('Syntax');

/**
 * Evaluates the entry tree in the order of the section Order of operations of ti30x-behaviour.md: parentheses and
 * templates, functions, then x², xⁿ, %, !, and the unit signs of angles from left to right, negation, nCr and nPr, ×,
 * ÷, and implied multiplication, + and −, then the operators of LOGIC. The symbols of Classic have their own levels
 * (Own choices of story 12), whatever mode is set, because both kinds can stand in one entry. Each step keeps the exact
 * form where the section Exact results allows it (`Arithmetic`). Complex values go through the operations of Own
 * choices of story 5; every other function or power refuses them with Invalid data type.
 */
export class Evaluator {
  readonly #items: readonly Item[];
  readonly #surroundings: Surroundings;
  readonly #unit: AngleUnit;
  #place = 0;

  /** The item at the place with its text and its traits; null at the end of the row. */
  #next: Item | null = null;
  #text: string | null = null;
  #traits = noTraits;

  private constructor(items: readonly Item[], surroundings: Surroundings) {
    this.#items = items;
    this.#surroundings = surroundings;
    this.#unit = surroundings.unit;
    this.#moveTo(0);
  }

  /**
   * Evaluates the whole entry and chooses the form of its result.
   * @param variables The value of each variable, as its result gave it to `ans`.
   * @param unit The set unit, in which angles go in and come out (p. 23).
   * @param random The random numbers of the calculator. An error does not give them back (own choice).
   * @param isAnswerMixed The last result is shown as a mixed number, for ▸n/d◂▸Un/d.
   * @param isCell The entry is that of a cell of the data editor, which ignores ▸DMS, ▸Pfactor, and the conversions of
   * CONVR (p. 10).
   * @param statistics The values of the last statistics, which their names in the entry stand for; null if there are none.
   * @param elements For the formula of a list, the element of each list in the row; without it, a name of a list gives
   * Syntax.
   * @param terms Counts the terms of several evaluations together, as those of the rows of a formula.
   * @param functions The texts of f(x) and g(x); without them, f( and g( give Invalid function.
   * @param complex The set format of complex results, in which a complex result is shown (p. 4, 59).
   * @param base The set base, in which numbers are read and the result of the home screen is shown (p. 5, 53).
   * @throws Ti30xException The entry cannot be evaluated.
   */
  static evaluate(
    entry: Row, answer: Value, variables: (name: string) => Value, unit: AngleUnit, random: RandomSequence,
    isAnswerMixed = false, isCell = false, statistics: Statistics | null = null,
    elements: ((list: number) => Value) | null = null, terms: TermCount | null = null, functions: Functions | null = null,
    complex: ComplexFormat = 'Real', base: NumberBases.NumberBase = 'Decimal'): Evaluation {
    const surroundings: Surroundings = {
      answer,
      variables,
      unit,
      random,
      statistics,
      terms: terms ?? new TermCount(),
      elements,
      isCheck: false,
      functions: functions ?? new Functions(),
      term: null,
      complex,
      base,
    };
    return evaluateEntry(entry, surroundings, isAnswerMixed, isCell);
  }

  /**
   * Checks the formula of a list or a field of a sequence without its values, so that Syntax comes before all other
   * errors (own choices of the stories 18 and 20).
   * @throws Ti30xException Syntax, or Expression is too long.
   */
  static checkSyntax(formula: Row): void {
    const surroundings: Surroundings = {
      answer: one(),
      variables: one,
      unit: 'Degree',
      random: new RandomSequence(0n),
      statistics: null,
      terms: new TermCount(),
      elements: one,
      isCheck: true,
      functions: null,
      term: null,
      complex: 'Real',
      base: 'Decimal',
    };
    evaluateEntry(formula, surroundings, false, true);
  }

  /**
   * What is open in the text of f or g comes on top of what is open around its call, so that both together exhaust no
   * stack either (own choice). There is no circle, so each function needs at most the other one.
   * @throws Ti30xException Expression is too long.
   */
  static checkNesting(entry: Row, functions: Functions): void {
    // A long entry can call a function many times, but its text is searched only once.
    const known = new Map<number, number>();
    const ofText = (index: number): number => {
      let nesting = known.get(index);
      if (nesting === undefined) {
        nesting = nestingOf(functions.at(index), 0, ofText);
        known.set(index, nesting);
      }

      return nesting;
    };
    if (nestingOf(entry, 0, ofText) > largestNesting) {
      throw new Ti30xException('ExpressionTooLong');
    }
  }

  static evaluateRow(items: readonly Item[], surroundings: Surroundings): Value {
    const evaluator = new Evaluator(items, surroundings);
    const value = evaluator.#logic();
    if (evaluator.#next !== null) {
      throw syntaxError();
    }

    return value;
  }

  /** A field of a template; an empty one is a syntax error. */
  #field(row: Row): Value {
    return Evaluator.evaluateRow(row.items, this.#surroundings);
  }

  #moveTo(place: number): void {
    const next = this.#items[place] ?? null;
    this.#place = place;
    this.#next = next;
    this.#text = textOf(next);
    this.#traits = traitsOf(next);
  }

  #nextIs(text: string): boolean {
    return this.#text === text;
  }

  /** Passes the next item. */
  #pass(): void {
    this.#moveTo(this.#place + 1);
  }

  /** Level 11: or, xor, and xnor, from left to right. */
  #logic(): Value {
    let value = this.#conjunction();
    while (this.#text === Texts.or || this.#text === Texts.xor || this.#text === Texts.xnor) {
      const sign = this.#text;
      this.#pass();
      value = this.#combine(sign, value, this.#conjunction());
    }

    return value;
  }

  /** Level 10: and and nand, from left to right. */
  #conjunction(): Value {
    let value = this.#sum();
    while (this.#text === Texts.and || this.#text === Texts.nand) {
      const sign = this.#text;
      this.#pass();
      value = this.#combine(sign, value, this.#sum());
    }

    return value;
  }

  #combine(sign: string, left: Value, right: Value): Value {
    return this.#spend(BitwiseLogic.combine(sign, real(left), real(right), this.#isLogicLimited));
  }

  /** In DEC, LOGIC has the range of HEX; in the other bases, only the result of the entry has a range (own choice). */
  get #isLogicLimited(): boolean {
    return this.#surroundings.base === 'Decimal';
  }

  /** Level 9: + and −. */
  #sum(): Value {
    let value = this.#product();
    while (true) {
      if (this.#text === Texts.add) {
        this.#pass();
        value = this.#spend(Arithmetic.add(value, this.#product()));
      } else if (this.#text === Texts.subtract) {
        this.#pass();
        value = this.#spend(Arithmetic.subtract(value, this.#product()));
      } else {
        return value;
      }
    }
  }

  /** Level 8: ×, ÷, ∠, and implied multiplication, which have the level of ×. */
  #product(): Value {
    let value = this.#choice();
    while (true) {
      if (this.#text === Texts.multiply) {
        this.#pass();
        value = this.#multiply(value, this.#choice());
      } else if (this.#text === Texts.divide) {
        this.#pass();
        value = this.#divide(value, this.#choice());
      } else if (this.#text === Texts.angle) {
        // r∠θ (p. 60): 1+2∠0 is 3, and the angle takes the operands that follow it without a sign, so that 5∠3{π/2}
        // has the angle 3π/2 (own choices).
        this.#pass();
        let angle = this.#choice();
        while (this.#traits.startsOperand) {
          angle = this.#multiply(angle, this.#choice());
        }

        value = this.#spend(ComplexNumbers.polar(real(value), real(angle), this.#unit), workOfFunction);
      } else if (this.#traits.startsOperand) {
        value = this.#multiply(value, this.#choice());
      } else {
        return value;
      }
    }
  }

  /** Level 7: nCr and nPr, from left to right among each other (p. 10, own choice). */
  #choice(): Value {
    let value = this.#fraction();
    while (this.#traits.isChoice) {
      const sign = this.#text!;
      this.#pass();
      const chosen = real(this.#fraction());
      const all = real(value);
      value = this.#spend(
        sign === Texts.combinations ? Probability.combinations(all, chosen) : Probability.permutations(all, chosen),
        workOfStep + Probability.stepsOf(sign, all, chosen));
    }

    return value;
  }

  /**
   * Level 6, only for the symbols of Classic: `⁄` from left to right, or one mixed number `w␣n⁄d`. The sign before its
   * whole number belongs to the whole mixed number, also before 0 (own choice).
   */
  #fraction(): Value {
    const isNegative = this.#skipSigns();
    let value = this.#power();
    if (this.#text === Texts.mixedSpace) {
      this.#pass();
      const numerator = this.#negation();
      if (!this.#nextIs(Texts.fractionSlash)) {
        throw syntaxError();
      }

      this.#pass();
      value = this.#mixed(real(value), real(this.#divide(real(numerator), real(this.#negation()))));
      return isNegative ? Arithmetic.negate(value) : value;
    }

    value = isNegative ? Arithmetic.negate(value) : value;
    while (this.#text === Texts.fractionSlash) {
      this.#pass();
      value = this.#divide(value, this.#negation());
    }

    return value;
  }

  /** Level 5: the negative sign. */
  #negation(): Value {
    const isNegative = this.#skipSigns();
    const value = this.#power();
    return isNegative ? Arithmetic.negate(value) : value;
  }

  /**
   * Level 4, only for the symbols of Classic: `^` and `ˣ√` from left to right (p. 9). Their second operand may have a
   * negative sign (own choice).
   */
  #power(): Value {
    let value = this.#postfix();
    while (true) {
      if (this.#text === Texts.power) {
        this.#pass();
        value = this.#raise(value, this.#signedPostfix());
      } else if (this.#text === Texts.root) {
        this.#pass();
        value = this.#spend(Powers.root(real(value), real(this.#signedPostfix())), workOfFunction);
      } else {
        return value;
      }
    }
  }

  #signedPostfix(): Value {
    const isNegative = this.#skipSigns();
    const operand = this.#postfix();
    return isNegative ? Arithmetic.negate(operand) : operand;
  }

  /**
   * Passes the negative signs.
   * @returns True for an odd number of them.
   */
  #skipSigns(): boolean {
    let isNegative = false;
    while (this.#text === Texts.negative) {
      isNegative = !isNegative;
      this.#pass();
    }

    return isNegative && !this.#surroundings.isCheck;
  }

  /**
   * Level 3 and 4: x², xⁿ as a template, %, !, the unit signs of angles, and `⁻¹` of Classic after their argument, from
   * left to right.
   */
  #postfix(): Value {
    let value = this.#primary();
    while (true) {
      if (this.#next instanceof PowerTemplate) {
        const { exponent } = this.#next;
        this.#pass();
        value = this.#raise(value, this.#field(exponent));
        continue;
      }

      switch (this.#text) {
        case Texts.square:
          this.#pass();
          value = this.#raise(value, two());
          break;
        case Texts.reciprocal:
          this.#pass();
          value = this.#divide(one(), value);
          break;
        case Texts.percent:
          this.#pass();
          value = this.#divide(value, hundred());
          break;
        case Texts.factorial: {
          this.#pass();
          const factors = real(value);
          value = this.#spend(
            Probability.factorial(factors),
            workOfStep + Math.trunc(Number(factors.number.numerator) / factorsOfFactorial));
          break;
        }

        case Texts.radian:
          this.#pass();
          value = this.#spend(Trigonometry.convert(real(value), 'Radian', this.#unit));
          break;
        case Texts.gradian:
          this.#pass();
          value = this.#spend(Trigonometry.convert(real(value), 'Gradian', this.#unit));
          break;
        default:
          if (!this.#traits.isUnit) {
            return value;
          }

          value = this.#spend(Trigonometry.convert(this.#degrees(real(value)), 'Degree', this.#unit));
      }
    }
  }

  /**
   * The angle before °, ′, or ″ in degrees, together with the numbers behind it that go on with ′ and ″: 1°30′ is 1.5
   * (p. 24). Any other value behind the sign is multiplied (own choice).
   */
  #degrees(value: Value): Value {
    let sign = this.#text!;
    this.#pass();
    let degrees = inDegrees(value, sign);
    for (let next = this.#nextPartOfAngle(sign); next !== null; next = this.#nextPartOfAngle(sign)) {
      const part = real(this.#number());
      this.#pass();
      degrees = this.#spend(Arithmetic.add(degrees, inDegrees(part, next)));
      sign = next;
    }

    return degrees;
  }

  /** The sign behind a number that stands here and goes on with the angle, or null if there is none. */
  #nextPartOfAngle(sign: string): string | null {
    const end = this.#endOfNumber();
    const next = textOf(this.#items[end]);
    return end > this.#place && next !== null && Entry.continuesAngle(sign, next) ? next : null;
  }

  /** The place behind the number that stands here with its sign of TYPE, or this place if there is no number. */
  #endOfNumber(): number {
    const items = this.#items;
    let end = this.#place;
    while (end < items.length) {
      const part = items[end]!;
      if (!(part instanceof EntrySymbol) || !(traitsOf(part).isNumberPart
        || (part.text === Texts.negative && end > this.#place && textOf(items[end - 1]) === Texts.exponent))) {
        break;
      }

      end++;
      if (part.baseSign !== null) {
        break;
      }
    }

    return end;
  }

  /**
   * Level 1: numbers, ans, π and e, rand, the variables, the elements of the lists, the values of the statistics, the
   * physical constants, parentheses, functions, and the templates before their argument.
   */
  #primary(): Value {
    const item = this.#next;
    if (item === null) {
      throw syntaxError();
    }

    if (this.#traits.startsNumber) {
      return this.#number();
    }

    this.#pass();
    return item instanceof EntrySymbol ? this.#primarySymbol(item) : this.#template(item);
  }

  /** The symbol was already passed. */
  #primarySymbol(symbol: EntrySymbol): Value {
    const { text } = symbol;
    const surroundings = this.#surroundings;
    if (traitsOf(symbol).isVariable) {
      // A variable stands for its value (p. 13, 14).
      return surroundings.variables(text);
    }

    switch (text) {
      case Texts.answer:
        return surroundings.answer;
      case Texts.pi:
        return this.#spend(Value.ofPi(Rational.one));
      case Texts.imaginary:
        // i calculates from story 5 on (p. 59).
        return this.#spend(surroundings.isCheck ? one() : Value.i);
      case Texts.euler:
        // e is never exact (D25).
        return this.#spend(Value.decimal(euler));
      case Texts.random:
        return this.#spend(Probability.random(surroundings.random));
      case Texts.open:
        return this.#inParentheses();
      case Texts.squareRoot:
        return this.#squareRoot(this.#inParentheses());
      case Texts.randomInteger:
        return this.#function(
          symbol, (values) => Probability.randomInteger(values[0]!, values[1]!, surroundings.random), 2);
      case Texts.sum:
      case Texts.product:
        return this.#seriesOfClassic(text === Texts.product);
    }

    const known = symbol.function;
    if (known !== null) {
      return this.#function(symbol, known.calculate, known.arguments);
    }

    const { list, statisticsName, physicalConstant, tableFunction } = symbol;
    if (list !== null) {
      // Only a formula has the elements, so that a name can never work in another entry.
      if (surroundings.elements === null) {
        throw syntaxError();
      }

      return surroundings.elements(list);
    }

    if (statisticsName !== null) {
      return symbol.isEstimate
        ? this.#function(
          symbol, (values) => Statistics.estimate(surroundings.statistics, statisticsName, values[0]!), 1)
        : this.#spend(Statistics.valueOf(surroundings.statistics, statisticsName));
    }

    if (physicalConstant !== null) {
      return this.#spend(physicalConstant.value);
    }

    if (symbol.isComplement) {
      return this.#function(
        symbol, (values) => BitwiseLogic.complement(text, values[0]!, this.#isLogicLimited), 1);
    }

    if (tableFunction !== null) {
      return this.#function(symbol, (values) => this.#valueOf(tableFunction, values[0]!), 1);
    }

    throw syntaxError();
  }

  /** The template was already passed. */
  #template(template: Item): Value {
    if (template instanceof FractionTemplate) {
      return this.#divide(this.#field(template.numerator), this.#field(template.denominator));
    }

    if (template instanceof MixedTemplate) {
      return this.#mixed(
        real(this.#field(template.whole)),
        real(this.#divide(real(this.#field(template.numerator)), real(this.#field(template.denominator)))));
    }

    if (template instanceof RootTemplate) {
      return template.index === null
        ? this.#squareRoot(this.#field(template.radicand))
        : this.#spend(
          Powers.root(real(this.#field(template.index)), real(this.#field(template.radicand))), workOfFunction);
    }

    if (template instanceof ReciprocalTemplate) {
      return this.#divide(one(), this.#field(template.denominator));
    }

    if (template instanceof ExponentialTemplate) {
      const exponent = real(this.#field(template.exponent));
      return this.#spend(
        template.isTen ? Logarithms.powerOfTen(exponent) : Logarithms.powerOfE(exponent), workOfFunction);
    }

    if (template instanceof LogarithmTemplate) {
      // The value first, as in Classic, so that of two errors both show the same.
      const value = real(this.#field(template.value));
      const base = real(this.#field(template.base));
      return this.#spendOnLogarithm(Logarithms.toBase(value, base), base);
    }

    if (template instanceof AbsoluteTemplate) {
      return this.#spend(NumberFunctions.abs(this.#field(template.value)));
    }

    if (template instanceof SeriesTemplate) {
      return this.#evaluateSeries(
        template.isProduct, template.expression.items, Texts.runningVariable, template.lower.items, template.upper.items);
    }

    throw syntaxError();
  }

  /**
   * A function with its arguments up to its `)`. An empty argument is a syntax error (own choice).
   * @param count The number of arguments that it must have.
   * @throws Ti30xException Argument, Syntax, or what the function itself throws.
   */
  #function(symbol: EntrySymbol, calculate: Calculation, count: number): Value {
    const values = [this.#logic()];
    while (this.#text === Texts.comma) {
      this.#pass();
      values.push(this.#logic());
    }

    this.#close();
    if (this.#surroundings.isCheck) {
      return one();
    }

    if (values.length !== count) {
      throw new Ti30xException('Argument');
    }

    // The one place where every function refuses a complex argument, unless it is one of those that take it (p. 64).
    if (!symbol.takesComplex && values.some((value) => value.isComplex)) {
      throw new Ti30xException('InvalidDataType');
    }

    const value = calculate(values, this.#unit);
    if (symbol.text === Texts.logarithmToBase) {
      return this.#spendOnLogarithm(value, values[1]!);
    }

    let work = workOfFunction;
    for (const argument of values) {
      work += argument.form instanceof Surd ? workOfRootArgument : 0;
    }

    return this.#spend(value, work);
  }

  /**
   * The value of f or g as if its text stood here in parentheses, with the argument for x; all other variables are the
   * same as outside. Its numbers are read in DEC (own choice of story 24). Its steps count as those of a term, so that
   * a long calculation ends, but a call outside of a sum is no term itself: a sum in the text does not take its place.
   */
  #valueOf(index: number, x: Value): Value {
    const surroundings = this.#surroundings;
    return Evaluator.evaluateRow(surroundings.functions!.at(index).items, {
      ...surroundings,
      variables: (name) => (name === Texts.runningVariable ? x : surroundings.variables(name)),
      term: surroundings.term ?? { holdsLoop: true },
      base: 'Decimal',
    });
  }

  /**
   * `sum(` or `prod(` of Classic with its arguments up to its `)`. The expression stands first, but the bounds are
   * evaluated before it, so the commas are searched first.
   * @throws Ti30xException Syntax for an empty argument or another one than a variable in the second place, Argument for a
   * wrong number of them, or what the sum itself throws.
   */
  #seriesOfClassic(isProduct: boolean): Value {
    const parts: (readonly Item[])[] = [];
    const items = this.#items;
    let start = this.#place;
    let place = start;
    for (let open = 1; open > 0; place++) {
      const item = items[place];
      open += item === undefined ? 0 : openedBy(item);

      // enter closes open parentheses (D11).
      if (item === undefined || open === 0 || (open === 1 && isText(item, Texts.comma))) {
        parts.push(items.slice(start, place));
        start = place + 1;
        if (item === undefined) {
          break;
        }
      }
    }

    this.#moveTo(place);
    if (parts.some((part) => part.length === 0)) {
      throw syntaxError();
    }

    if (parts.length !== argumentsOfSeries) {
      if (!this.#surroundings.isCheck) {
        throw new Ti30xException('Argument');
      }

      // The wrong number is no matter of the syntax, but the arguments themselves are.
      for (const part of parts) {
        Evaluator.evaluateRow(part, this.#surroundings);
      }

      return one();
    }

    const [expression = [], names = [], lower = [], upper = []] = parts;
    const variable = names[0];
    if (names.length !== 1 || !(variable instanceof EntrySymbol) || !variable.isVariable) {
      throw syntaxError();
    }

    return this.#evaluateSeries(isProduct, expression, variable.text, lower, upper);
  }

  /**
   * The loop of the template and of the function of Classic. The variable stands for the running number in the
   * expression only; nothing is stored (own choice).
   */
  #evaluateSeries(
    isProduct: boolean, expression: readonly Item[], variable: string, lower: readonly Item[],
    upper: readonly Item[]): Value {
    if (expression.length === 0 || lower.length === 0 || upper.length === 0) {
      throw syntaxError();
    }

    // A sum or a product takes only real numbers, also as its terms (own choice of story 5).
    const surroundings = this.#surroundings;
    const first = real(Evaluator.evaluateRow(lower, surroundings));
    const last = real(Evaluator.evaluateRow(upper, surroundings));
    let running = first;
    const variables = (name: string) => (name === variable ? running : surroundings.variables(name));
    return Series.evaluate(
      isProduct, first, last, (terms) => surroundings.terms.take(terms, surroundings.term), (number) => {
        running = number;
        return real(Evaluator.evaluateRow(expression, { ...surroundings, variables, term: { holdsLoop: false } }));
      });
  }

  /**
   * A whole power is multiplied out; any other one takes a logarithm and a power of e. A complex base takes only the
   * exponent 2 or 3, and no exponent may be complex (own choice of story 5).
   */
  #raise(base: Value, exponent: Value): Value {
    if (base.isComplex) {
      return this.#spend(ComplexNumbers.power(base, exponent), workOfStep * 2);
    }

    exponent = real(exponent);
    return this.#spend(
      Powers.power(base, exponent),
      workOfStep + (exponent.form === null && exponent.number.isWhole
        ? this.#workOfPower(base, exponent.number)
        : workOfFunction));
  }

  /**
   * A long radicand takes many divisions in the search for its square factors. Under a+bi and r∠θ, √ of a negative real
   * number is imaginary (p. 6); a complex radicand is refused (own choice of story 5).
   */
  #squareRoot(radicand: Value): Value {
    radicand = real(radicand);
    if (this.#surroundings.complex !== 'Real' && radicand.number.sign < 0) {
      return Value.complex(Value.exact(Rational.zero), this.#squareRoot(Arithmetic.negate(radicand)));
    }

    const isLong = radicand.isRational
      && radicand.number.numerator * radicand.number.denominator > largestShortRadicand;
    return this.#spend(Powers.squareRoot(radicand), isLong ? 6 * workOfFunction : workOfFunction / 2);
  }

  /** The work of a power or a logarithm with this exponent, whose sign does not count; 0 where no work is counted. */
  #workOfPower(base: Value, exponent: Rational): number {
    return this.#surroundings.term === null ? 0 : workOfPower(base, exponent.abs());
  }

  /** A base with roots is raised to the logarithm to check whether it is whole. */
  #spendOnLogarithm(logarithm: Value, base: Value): Value {
    return this.#spend(logarithm, workOfFunction + this.#workOfPower(base, logarithm.number));
  }

  /**
   * Counts the work of a step, if it belongs to a term of a sum or a product: a result with roots or long numbers costs
   * their digits too.
   * @returns The value of the step; 1 while only the syntax is checked.
   * @throws Ti30xException Break.
   */
  #spend(value: Value, work = workOfStep): Value {
    const { isCheck, term, terms } = this.#surroundings;
    if (isCheck) {
      return one();
    }

    if (term !== null) {
      const { form } = value;
      terms.spend(work + (value.isDecimal ? workOfRounding : 0)
        + (form instanceof Surd ? form.terms.length * workOfRoot : workOfLength(value)));
    }

    return value;
  }

  /** The rest of a parenthesis that `(` or `√(` opened. A comma in it is a syntax error. */
  #inParentheses(): Value {
    const value = this.#logic();
    this.#close();
    return value;
  }

  #close(): void {
    // enter closes open parentheses (D11).
    if (this.#text === Texts.close) {
      this.#pass();
    } else if (this.#next !== null) {
      throw syntaxError();
    }
  }

  /** The sign of the whole number belongs to the whole mixed number (own choice). */
  #mixed(whole: Value, part: Value): Value {
    return this.#spend(whole.number.sign < 0 ? Arithmetic.subtract(whole, part) : Arithmetic.add(whole, part));
  }

  #divide(numerator: Value, denominator: Value): Value {
    return this.#spend(Arithmetic.divide(numerator, denominator));
  }

  /** Two sums of roots have a root for each pair of their terms. */
  #multiply(left: Value, right: Value): Value {
    return this.#spend(
      Arithmetic.multiply(left, right),
      workOfStep + (left.form instanceof Surd && right.form instanceof Surd
        ? left.form.terms.length * right.form.terms.length * workOfPair
        : 0));
  }

  /**
   * A number, read in the base of the sign of TYPE behind it, else in the set base (p. 52, 53). Nothing of a further
   * number may follow the sign (own choice).
   */
  #number(): Value {
    const end = this.#endOfNumber();
    const sign = (this.#items[end - 1] as EntrySymbol).baseSign;
    const base = sign ?? this.#surroundings.base;
    const value = base === 'Decimal' ? this.#decimalNumber() : this.#wholeNumber(base, sign === null ? end : end - 1);
    if (sign !== null) {
      this.#pass();
    }

    if (this.#traits.isNumberPart) {
      throw syntaxError();
    }

    return value;
  }

  /** A whole number in HEX, BIN, or OCT; a point or E gives Syntax there (own choice). */
  #wholeNumber(base: NumberBases.NumberBase, end: number): Value {
    let digits = '';
    for (; this.#place < end; this.#pass()) {
      const symbol = this.#next;
      if (!(symbol instanceof EntrySymbol) || !(symbol.isDigit || symbol.hexDigit !== null)) {
        throw syntaxError();
      }

      digits += symbol.toText();
    }

    if (this.#surroundings.isCheck) {
      // The range is no matter of the syntax.
      NumberBases.checkDigits(base, digits);
      return one();
    }

    return Value.exact(Rational.fromInteger(NumberBases.read(base, digits)));
  }

  /** A number of digits, a point, and an exponent after E with its negative sign. */
  #decimalNumber(): Value {
    let digits = '';
    let places = 0;
    let hasPoint = false;
    while (this.#traits.isDigit || this.#text === Texts.point) {
      if (this.#traits.isDigit) {
        digits += this.#text!;
        places += hasPoint ? 1 : 0;
      } else if (hasPoint) {
        throw syntaxError();
      } else {
        hasPoint = true;
      }

      this.#pass();
    }

    if (digits === '') {
      throw syntaxError();
    }

    let exponent = 0;
    if (this.#text === Texts.exponent) {
      this.#pass();
      const isNegative = this.#nextIs(Texts.negative);
      if (isNegative) {
        this.#pass();
      }

      if (!this.#traits.isDigit) {
        throw syntaxError();
      }

      for (; this.#traits.isDigit; this.#pass()) {
        // More digits cannot make a number in the range (own choice: they count as they stand).
        exponent = Math.min((exponent * 10) + Number(this.#text), 10_000);
      }

      exponent = isNegative ? -exponent : exponent;
    }

    if (this.#traits.isNumberPart && (this.#next as EntrySymbol).baseSign === null) {
      throw syntaxError();
    }

    if (this.#surroundings.isCheck) {
      return one();
    }

    const mantissa = BigInt(digits);
    if (mantissa === 0n) {
      return Value.of(Rational.zero, hasPoint);
    }

    const power = exponent - places;
    const length = power + countDigits(mantissa);
    if (length > Ti30xNumber.maxExponent + 1) {
      throw new Ti30xException('Overflow');
    }

    if (length < -Ti30xNumber.maxExponent - 1) {
      return Value.decimal(Rational.zero);
    }

    // A point makes the number decimal (section Fractions); E does not (D17).
    const whole = Rational.fromInteger(mantissa);
    return Value.of(power === 0 ? whole : whole.multiply(Rational.powerOfTen(power)), hasPoint);
  }
}

function evaluateEntry(entry: Row, surroundings: Surroundings, isAnswerMixed: boolean, isCell: boolean): Evaluation {
  if (nestingOf(entry, 0, () => 0) > largestNesting) {
    throw new Ti30xException('ExpressionTooLong');
  }

  const all = entry.descendants();
  const store = findStore(entry, all);
  const items = store === null ? entry.items : entry.items.slice(0, -2);

  let conversion: EntrySymbol | null = null;
  for (const item of all) {
    if (!(item instanceof EntrySymbol) || !item.isConversion) {
      continue;
    }

    // A conversion stands only at the end of the entry (section Order of operations, level 12), before →v if there is
    // one (own choice: level 12 before 13); typed inside a root, ▸f◂▸d and ◂▸ are syntax errors (D19, D24), and so are
    // the others (own choice; p. 21 for ▸Pfactor).
    if (item !== items.at(-1) || conversion !== null) {
      throw syntaxError();
    }

    conversion = item;
  }

  // The functions are checked before anything is evaluated, so that a circle needs no limit of its own.
  let counted = all;
  const { functions } = surroundings;
  const used = functions?.usedBy(all) ?? [];
  if (functions !== null && used.length > 0) {
    functions.check(used);
    Evaluator.checkNesting(entry, functions);

    // The form is chosen as if the texts stood in the entry: f(2) of x÷4 is no fraction.
    counted = [...all, ...used.flatMap((index) => functions.at(index).descendants())];
  }

  const row = new Row(...items.slice(0, items.length - (conversion === null ? 0 : 1)).map((item) => item.clone()));
  let value = Evaluator.evaluateRow(row.items, surroundings);

  // Of the conversions, only ◂▸, ▸r∠θ, and ▸a+bi take a complex value (Own choices of story 5); those that a cell
  // ignores do not count there.
  const baseOfConversion = conversion?.baseConversion ?? null;
  if (value.isComplex && conversion !== null
    && !isText(conversion, Texts.toggle, Texts.convertToPolar, Texts.convertToRectangular)
    && !(isCell && (isText(conversion, Texts.convertToDms, Texts.convertToFactors) || baseOfConversion !== null))) {
    throw new Ti30xException('InvalidDataType');
  }

  const units = conversion?.unitConversion ?? null;
  if (units !== null) {
    // The value of the whole entry (p. 10, 56), which is decimal from here on.
    value = units.convert(value);
  }

  // Only here the result takes the form of a base, so that all steps keep their values. Any other conversion has no
  // effect on this form; ▸Dec in DEC shows the result as it is (Own choices of story 24).
  const shownBase = baseOfConversion ?? surroundings.base;
  if (!isCell && (shownBase !== 'Decimal' || surroundings.base !== 'Decimal')) {
    return { result: Ti30xResult.inBase(value, shownBase), store };
  }

  // ′ and ″ count like ÷ (own choice): 1°30′ gives 1.5.
  const hasDivision = counted.some((item) => isText(item, Texts.divide, Texts.percent, Texts.minute, Texts.second));
  const hasFraction = counted.some((item) => item instanceof FractionTemplate || item instanceof MixedTemplate
    || item instanceof ReciprocalTemplate || isText(item, Texts.fractionSlash, Texts.mixedSpace, Texts.reciprocal));

  // ▸r∠θ and ▸a+bi count only on the home screen (p. 8, 60); else a complex result takes the set format.
  const text = conversion?.text ?? null;
  const format = isCell ? surroundings.complex
    : text === Texts.convertToPolar ? 'Polar'
      : text === Texts.convertToRectangular ? 'Rectangular' : surroundings.complex;
  const result = !isCell && text === Texts.convertToPolar
    ? Ti30xResult.polar(value, surroundings.unit)
    : Ti30xResult.choose(value, !hasDivision || hasFraction, text === Texts.convert, format, surroundings.unit);
  switch (text) {
    case Texts.toggle:
      return { result: Ti30xResult.toggle(result), store };
    case Texts.convertToDms:
      return { result: isCell ? result : result.toDms(surroundings.unit), store };
    case Texts.convertToMixed:
      return { result: isShownMixed(row, isAnswerMixed) ? result : result.toMixed(), store };
    case Texts.convertToFactors:
      return { result: isCell ? result : result.toFactors(), store };
    default:
      return { result, store };
  }
}

/**
 * Whether the entry before ▸n/d◂▸Un/d is nothing but a mixed number, which then becomes an improper fraction, or
 * nothing but `ans` after a result shown as one (own choice). The sign belongs to the mixed number, and the
 * parentheses that enter puts around it do not count.
 */
function isShownMixed(row: Row, isAnswerMixed: boolean): boolean {
  let start = 0;
  let end = row.count;
  const placeOfClose = (open: number): number => {
    let depth = 0;
    for (let place = open; place < end; place++) {
      depth += openedBy(row.at(place));
      if (depth === 0) {
        return place;
      }
    }

    return end;
  };
  while (start < end) {
    if (isText(row.at(start), Texts.negative)) {
      start++;
      continue;
    }

    const close = isText(row.at(start), Texts.open) ? placeOfClose(start) : -1;
    if (close < end - 1) {
      break;
    }

    // The parenthesis encloses the rest, or enter closes it at the end.
    start++;
    end = close;
  }

  const parts = new Row(...row.items.slice(start, end).map((item) => item.clone()));
  if (parts.count === 1 && parts.at(0) instanceof MixedTemplate) {
    return true;
  }

  if (start === 0 && parts.count === 1 && isText(parts.at(0), Texts.answer)) {
    return isAnswerMixed;
  }

  // Only outside of parentheses: 4␣(1⁄2)⁄2 has one ⁄.
  const placeOf = (text: string): number => {
    let depth = 0;
    for (const [place, item] of parts.items.entries()) {
      if (depth === 0 && isText(item, text)) {
        return place;
      }

      depth += openedBy(item);
    }

    return -1;
  };
  const isOperand = (from: number, to: number): boolean => {
    while (from > 0 && from < to && isText(parts.at(from), Texts.negative)) {
      from++;
    }

    return to > from && Entry.countOperand(parts, to) === to - from;
  };

  // w␣n⁄d of Classic, each part one operand.
  const space = placeOf(Texts.mixedSpace);
  const slash = placeOf(Texts.fractionSlash);
  return space > 0 && slash > space && isOperand(0, space) && isOperand(space + 1, slash)
    && isOperand(slash + 1, parts.count);
}

/**
 * The most parentheses and functions that are open at one place, those around a template counted in it.
 * @param ofText How many are open in the text of f or g, which stands for its call.
 */
function nestingOf(row: Row, open: number, ofText: (index: number) => number): number {
  let deepest = open;
  for (const item of row.items) {
    open += openedBy(item);
    const index = item instanceof EntrySymbol ? item.tableFunction : null;
    deepest = Math.max(deepest, open + (index === null ? 0 : ofText(index)));
    if (item instanceof Template) {
      for (const field of item.fields) {
        deepest = Math.max(deepest, nestingOf(field, open, ofText));
      }
    }
  }

  return deepest;
}

/**
 * sto→ has level 13, after all operations: → and one variable, or rand (p. 43), end the entry, outside of parentheses
 * and templates, and only once (p. 10, 12, D30).
 * @returns The variable or rand, or null if the entry has no →.
 * @throws Ti30xException Syntax: → stands anywhere else.
 */
function findStore(entry: Row, all: readonly Item[]): EntrySymbol | null {
  const arrows = all.filter((item) => isText(item, Texts.store)).length;
  if (arrows === 0) {
    return null;
  }

  const before = entry.items.slice(0, -2);
  const last = entry.items.at(-1);
  if (arrows === 1 && isText(entry.items.at(-2), Texts.store) && last instanceof EntrySymbol
    && (last.isVariable || last.text === Texts.random)
    && before.reduce((open, item) => open + openedBy(item), 0) === 0) {
    return last;
  }

  throw syntaxError();
}

/**
 * The value itself if it is real.
 * @throws Ti30xException Invalid data type for a complex value (p. 64).
 */
const real = (value: Value): Value => ComplexNumbers.realOnly(value);

const inDegrees = (value: Value, sign: string): Value => (sign === Texts.degree
  ? value
  : Arithmetic.divide(value, Value.exact(Rational.fromInteger(sign === Texts.minute ? 60 : 3600))));

const lengthOf = ({ number, imaginary }: Value): number =>
  Powers.bitLength(number.numerator) + Powers.bitLength(number.denominator) + (imaginary === null ? 0 : lengthOf(imaginary));

/** The work of the length of an exact fraction or a decimal number in a step. */
function workOfLength(value: Value): number {
  const { numerator, denominator } = value.number;
  const isShort = value.imaginary === null && numerator < shortNumber && numerator > -shortNumber
    && denominator < shortNumber;
  return isShort ? 0 : Math.floor(lengthOf(value) / bitsOfStep);
}

/**
 * An exact fraction gets as many times longer as the exponent says. A sum of roots is multiplied out as often, and gets
 * more roots by it.
 */
function workOfPower(base: Value, exponent: Rational): number {
  const largestExponent = 1000;
  if (base.form === null) {
    const length = BigInt(lengthOf(base)) * Trigonometry.nearest(exponent);
    return length > longestPower ? workOfFunction : Number(length / bitsOfPower);
  }

  if (!(base.form instanceof Surd) || exponent.isGreater(Rational.fromInteger(largestExponent))) {
    return 0;
  }

  // Each squaring multiplies every root with every other one, and the coefficients get as long as the exponent says.
  const { terms } = base.form;
  const times = Trigonometry.nearest(exponent);
  const roots = Math.min(2 ** Math.min(terms.filter((term) => term.radicand !== 1n).length, 10), Surd.mostRoots);
  const digits = Math.max(...terms.map(({ coefficient }) =>
    countDigits(coefficient.numerator) + countDigits(coefficient.denominator) - 1));
  const length = BigInt(digits) * times;
  const pairs = Math.floor(Number(length < longestCoefficient ? length : longestCoefficient) / digitsOfPair);
  return Powers.bitLength(times) * roots * roots * (workOfPair + pairs);
}
