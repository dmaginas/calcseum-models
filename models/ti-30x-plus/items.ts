import * as Arithmetic from './arithmetic';
import * as ComplexNumbers from './complex-numbers';
import * as Constants from './constants';
import * as Logarithms from './logarithms';
import type { NumberBase } from './number-base';
import * as NumberFunctions from './number-functions';
import type { AngleUnit } from './number-format';
import { Statistics } from './statistics';
import * as Trigonometry from './trigonometry';
import * as UnitConversions from './unit-conversions';
import type { Value } from './value';

/** A part of a row of the entry: a symbol or a template. */
export abstract class Item {
  /** The row that holds the item. */
  container: Row | null = null;

  abstract clone(): Item;

  /** The text form for tests, as `shared-cases.ts` describes it. */
  abstract toText(): string;
}

/** The texts of the symbols, the constants of the class `Symbol` of the C# engine. */
export const Texts = {
  point: '.',
  exponent: 'E',
  add: '+',
  subtract: '−',
  multiply: '×',
  divide: '÷',
  negative: '⁻',
  open: '(',
  close: ')',
  percent: '%',
  square: '²',
  answer: 'ans',
  convert: '▸f◂▸d',
  pi: 'π',
  euler: 'e',
  imaginary: 'i',
  toggle: '◂▸',
  store: '→',

  /** The thick slash of n/d in Classic; `divide` has the thin one (p. 15). */
  fractionSlash: '⁄',

  /** The low open box between the parts of a mixed number in Classic (p. 5, 17). */
  mixedSpace: '␣',

  /** xⁿ in Classic (p. 5). */
  power: '^',

  /** √ in Classic, with the parenthesis that its key types (p. 6). */
  squareRoot: '√(',

  /** ⁿ√ in Classic (p. 6). */
  root: 'ˣ√',

  /** 1/x in Classic, after its argument. */
  reciprocal: '⁻¹',

  /** The eight variables in the order of the multi-tap of the x key and of RECALL VAR (p. 6, 12, D27). */
  variables: 'xyztabcd',

  /** Between two arguments of a function (p. 26). */
  comma: ',',
  degree: '°',
  minute: '′',
  second: '″',

  /** The raised r of the menu DMS: the angle before it is in radians (p. 23). */
  radian: 'ʳ',

  /** The raised g of the menu DMS: the angle before it is in grads (p. 23). */
  gradian: 'ᵍ',

  /** Shows an angle in degrees, minutes, and seconds, at the end of an entry (p. 10, 23). */
  convertToDms: '▸DMS',
  polarToX: 'P▸Rx(',
  polarToY: 'P▸Ry(',
  rectangularToR: 'R▸Pr(',
  rectangularToTheta: 'R▸Pθ(',
  naturalLogarithm: 'ln(',
  commonLogarithm: 'log(',

  /** The logarithm to any base in Classic, `logBASE(value,base)` (p. 29). */
  logarithmToBase: 'logBASE(',

  /** e□ in Classic (own choice). */
  powerOfE: 'e^(',

  /** 10□ in Classic, with the narrow 10 of p. 29 in one place (own choice). */
  powerOfTen: '⏨^(',

  /** Changes a result between improper fraction and mixed number, at the end of an entry (p. 10, 15). */
  convertToMixed: '▸n/d◂▸Un/d',

  /** Shows the prime factors of a result, at the end of an entry (p. 10, 20). */
  convertToFactors: '▸Pfactor',
  leastCommonMultiple: 'lcm(',
  greatestCommonDivisor: 'gcd(',

  /** In Classic, `sum(expression,variable,lower,upper)` (p. 21). */
  sum: 'sum(',

  /** In Classic, `prod(expression,variable,lower,upper)` (p. 21). */
  product: 'prod(',

  /** The variable that the templates of sum and prod count with (p. 21). */
  runningVariable: 'x',

  /** The absolute value in Classic (p. 21). */
  absolute: 'abs(',
  round: 'round(',
  wholePart: 'iPart(',
  fractionalPart: 'fPart(',
  floor: 'int(',
  minimum: 'min(',
  maximum: 'max(',
  modulo: 'mod(',

  /** ∠ between the absolute value and the angle of a complex number (p. 60), with the level of × and ÷ (own choice). */
  angle: '∠',

  /** The argument of a complex number (p. 60). */
  angleOf: 'angle(',
  conjugateOf: 'conj(',
  realOf: 'real(',
  imaginaryOf: 'imag(',

  /** Shows a result in polar form, at the end of an entry (p. 60). */
  convertToPolar: '▸r∠θ',

  /** Shows a result in Cartesian form, at the end of an entry (p. 60). */
  convertToRectangular: '▸a+bi',

  /**
   * The signs of TYPE behind a number: its base (p. 52). Their texts are raised letters, because b and d are also
   * variables; the screen shows them as h, b, d, and o.
   */
  hexSign: 'ʰ',
  binarySign: 'ᵇ',
  decimalSign: 'ᵈ',
  octalSign: 'ᵒ',

  /** The conversions of CONVR, which show a result in a base, at the end of an entry (p. 10, 52). */
  convertToHex: '▸Hex',
  convertToBinary: '▸Bin',
  convertToDecimal: '▸Dec',
  convertToOctal: '▸Oct',

  /** The operators of LOGIC, with the blanks that p. 53 shows. */
  and: ' and ',
  or: ' or ',
  xor: ' xor ',
  xnor: ' xnor ',
  nand: ' nand ',
  not: 'not(',
  twosComplement: "2's(",

  /** The factorial of the operand before it (p. 42). */
  factorial: '!',

  /** The number of combinations, with the blanks that p. 42 shows. */
  combinations: ' nCr ',

  /** The number of permutations, with the blanks that p. 43 shows. */
  permutations: ' nPr ',

  /** The next random number between 0 and 1; behind → the start of the sequence (p. 42, 43). */
  random: 'rand',

  /** `randint(A,B)`, a random whole number from A to B (p. 42). */
  randomInteger: 'randint(',

  /** Stands before the name of a value of StatVars, so that its a and b are not the variables a and b; no screen shows it. */
  statisticsMark: '\uE010',

  /**
   * Stands before the sign of a physical constant, so that c, a0, and e are not the variables c and a and not e of the key
   * π e i; no screen shows it.
   */
  constantMark: '\uE011',

  /**
   * The text of the digit A, which those of B to F follow, so that E is not the sign of EE; the font has bold letters
   * for them.
   */
  firstHexDigit: '\uE020',
} as const;

const hexDigitCount = 6;
const functionTexts = ['f(', 'g('] as const;

/** Calculates a function from its arguments and the set angle unit. The caller checks their number. */
export type Calculation = (values: readonly Value[], unit: AngleUnit) => Value;

/** A calculation and the number of its arguments. */
export interface SymbolFunction {
  readonly calculate: Calculation;
  readonly arguments: number;
}

const ofAngle = (name: Trigonometry.AngleFunction, count = 1): SymbolFunction => ({
  calculate: (values, unit) => Trigonometry.evaluate(name, values, unit),
  arguments: count,
});

const ofOne = (calculate: (value: Value) => Value): SymbolFunction => ({
  calculate: (values) => calculate(values[0]!),
  arguments: 1,
});

const ofTwo = (calculate: (first: Value, second: Value) => Value): SymbolFunction => ({
  calculate: (values) => calculate(values[0]!, values[1]!),
  arguments: 2,
});

/**
 * The functions with their calculation and the number of their arguments; each is one symbol with its open parenthesis
 * (own choice). The other modules are read only when a function is calculated, because they use this one.
 */
const functions: ReadonlyMap<string, SymbolFunction> = new Map([
  ['sin(', ofAngle('Sin')],
  ['sin⁻¹(', ofAngle('ArcSin')],
  ['sinh(', ofAngle('Sinh')],
  ['sinh⁻¹(', ofAngle('ArSinh')],
  ['cos(', ofAngle('Cos')],
  ['cos⁻¹(', ofAngle('ArcCos')],
  ['cosh(', ofAngle('Cosh')],
  ['cosh⁻¹(', ofAngle('ArCosh')],
  ['tan(', ofAngle('Tan')],
  ['tan⁻¹(', ofAngle('ArcTan')],
  ['tanh(', ofAngle('Tanh')],
  ['tanh⁻¹(', ofAngle('ArTanh')],
  [Texts.polarToX, ofAngle('PolarToX', 2)],
  [Texts.polarToY, ofAngle('PolarToY', 2)],
  [Texts.rectangularToR, ofAngle('RectangularToR', 2)],
  [Texts.rectangularToTheta, ofAngle('RectangularToTheta', 2)],
  [Texts.naturalLogarithm, ofOne((value) => Logarithms.natural(value))],
  [Texts.commonLogarithm, ofOne((value) => Logarithms.common(value))],
  [Texts.logarithmToBase, ofTwo((value, base) => Logarithms.toBase(value, base))],
  [Texts.powerOfE, ofOne((value) => Logarithms.powerOfE(value))],
  [Texts.powerOfTen, ofOne((value) => Logarithms.powerOfTen(value))],
  [Texts.leastCommonMultiple, ofTwo((a, b) => NumberFunctions.leastCommonMultiple(a, b))],
  [Texts.greatestCommonDivisor, ofTwo((a, b) => NumberFunctions.greatestCommonDivisor(a, b))],
  [Texts.absolute, ofOne((value) => NumberFunctions.abs(value))],
  [Texts.round, ofTwo((value, places) => NumberFunctions.round(value, places))],
  [Texts.wholePart, ofOne((value) => NumberFunctions.wholePart(value))],
  [Texts.fractionalPart, ofOne((value) => NumberFunctions.fractionalPart(value))],
  [Texts.floor, ofOne((value) => NumberFunctions.floor(value))],
  [Texts.minimum, ofTwo((a, b) => NumberFunctions.minimum(a, b))],
  [Texts.maximum, ofTwo((a, b) => NumberFunctions.maximum(a, b))],
  [Texts.modulo, ofTwo((a, b) => NumberFunctions.modulo(a, b))],
  [Texts.angleOf, { calculate: (values, unit) => ComplexNumbers.angle(values[0]!, unit), arguments: 1 }],
  [Texts.conjugateOf, ofOne((value) => Arithmetic.conjugate(value))],
  [Texts.realOf, ofOne((value) => value.real)],
  [Texts.imaginaryOf, ofOne((value) => value.imaginaryValue)],
]);

/**
 * The functions that take a complex argument (Own choices of story 5: Operations with complex numbers); every other one,
 * also one added later, gives Invalid data type for it.
 */
const complexFunctions: ReadonlySet<string> = new Set([
  Texts.absolute, Texts.angleOf, Texts.conjugateOf, Texts.realOf, Texts.imaginaryOf]);

const isOneOf = (text: string, ...texts: readonly string[]): boolean => texts.includes(text);

const baseSigns = new Map<string, NumberBase>([
  [Texts.hexSign, 'Hexadecimal'], [Texts.binarySign, 'Binary'], [Texts.decimalSign, 'Decimal'], [Texts.octalSign, 'Octal'],
]);

const baseConversions = new Map<string, NumberBase>([
  [Texts.convertToHex, 'Hexadecimal'], [Texts.convertToBinary, 'Binary'], [Texts.convertToDecimal, 'Decimal'],
  [Texts.convertToOctal, 'Octal'],
]);

const conversions: ReadonlySet<string> = new Set([
  Texts.convert, Texts.toggle, Texts.convertToDms, Texts.convertToMixed, Texts.convertToFactors, Texts.convertToPolar,
  Texts.convertToRectangular]);

/**
 * One character or word of the entry, the class `Symbol` of the C# engine. `text` is one of `Texts`, a digit, a variable, or
 * the name of a function, a list, a value of the statistics, a physical constant, or a conversion of units; the symbols
 * of Classic stand for the templates of MathPrint.
 */
export class EntrySymbol extends Item {
  readonly text: string;

  constructor(text: string) {
    super();
    this.text = text;
  }

  /**
   * `f(` and `g(`: the text of the function stands for them, with the argument for x (p. 49, 51).
   * @param index f or g, counted from 0.
   */
  static ofFunction(index: number): string {
    return functionTexts[index]!;
  }

  /** The name of a list in a formula, `L1` to `L3`: it stands for its element in the row (p. 46, 47). */
  static ofList(list: number): string {
    return `L${list + 1}`;
  }

  /** The text of the symbol for a value of StatVars, or for its function x′( or y′(. */
  static ofStatistics(name: string): string {
    return `${Texts.statisticsMark}${name}`;
  }

  /** The text of the symbol for a physical constant. */
  static ofConstant(constant: Constants.Constant): string {
    return `${Texts.constantMark}${constant.sign}`;
  }

  /** A digit 0 to 9, or the symbol of a hexadecimal digit A to F. */
  static ofDigit(digit: string): EntrySymbol {
    return new EntrySymbol(digit >= '0' && digit <= '9'
      ? digit
      : String.fromCharCode(Texts.firstHexDigit.charCodeAt(0) + digit.charCodeAt(0) - 'A'.charCodeAt(0)));
  }

  /** The sign of TYPE for a base. */
  static signOf(base: NumberBase): string {
    return [...baseSigns].find(([, other]) => other === base)![0];
  }

  /** The name of a value of StatVars, or of x′( or y′(; null for any other symbol. */
  get statisticsName(): string | null {
    return this.text[0] === Texts.statisticsMark ? this.text.slice(1) : null;
  }

  /** The physical constant of 2nd [constants] that the symbol stands for; null for any other symbol. */
  get physicalConstant(): Constants.Constant | null {
    return this.text[0] === Texts.constantMark ? Constants.of(this.text.slice(1)) : null;
  }

  /** The conversion of 2nd [convert]; null for any other symbol. */
  get unitConversion(): UnitConversions.UnitConversion | null {
    return UnitConversions.find(this.text);
  }

  /** A to F for a hexadecimal digit; null for any other symbol, also for 0 to 9. */
  get hexDigit(): string | null {
    const place = this.text.charCodeAt(0) - Texts.firstHexDigit.charCodeAt(0);
    return place >= 0 && place < hexDigitCount ? 'ABCDEF'[place]! : null;
  }

  /** The base that a sign of TYPE gives to the digits before it; null for any other symbol. */
  get baseSign(): NumberBase | null {
    return baseSigns.get(this.text) ?? null;
  }

  /** The base of a conversion of CONVR; null for any other symbol. */
  get baseConversion(): NumberBase | null {
    return baseConversions.get(this.text) ?? null;
  }

  /** and, nand, or, xor, or xnor between two operands, below + and − (p. 10). */
  get isLogic(): boolean {
    return isOneOf(this.text, Texts.and, Texts.nand, Texts.or, Texts.xor, Texts.xnor);
  }

  /** not( or 2's(. */
  get isComplement(): boolean {
    return isOneOf(this.text, Texts.not, Texts.twosComplement);
  }

  /** x′( or y′( of the statistics. */
  get isEstimate(): boolean {
    const name = this.statisticsName;
    return name !== null && isOneOf(name, Statistics.estimateX, Statistics.estimateY);
  }

  /** The list whose name the symbol is, counted from 0; null for any other symbol. */
  get list(): number | null {
    return /^L[1-3]$/.test(this.text) ? Number(this.text[1]) - 1 : null;
  }

  /** The function of the table that `f(` or `g(` evaluates, counted from 0; null for any other symbol. */
  get tableFunction(): number | null {
    return this.text === functionTexts[0] ? 0 : this.text === functionTexts[1] ? 1 : null;
  }

  get isDigit(): boolean {
    return this.text.length === 1 && this.text >= '0' && this.text <= '9';
  }

  /** A digit, also A to F, or the point: a number begins with it. */
  get startsNumber(): boolean {
    return this.isDigit || this.hexDigit !== null || this.text === Texts.point;
  }

  /** A digit, also A to F, the point, E, or a sign of TYPE: a part of a number. */
  get isNumberPart(): boolean {
    return this.startsNumber || this.text === Texts.exponent || this.baseSign !== null;
  }

  /** A symbol that opens a parenthesis: `(`, `√(`, or a function. */
  get isOpen(): boolean {
    return this.text === Texts.open || this.text === Texts.squareRoot || this.isFunction;
  }

  /** A function such as `sin(`; `sum(`, `prod(`, `randint(`, `x′(`, `y′(`, `f(`, `g(`, `not(`, and `2's(` among them. */
  get isFunction(): boolean {
    return functions.has(this.text) || this.isSeries || this.text === Texts.randomInteger || this.isEstimate
      || this.isComplement || this.tableFunction !== null;
  }

  /** `sum(` or `prod(`, whose expression is evaluated once for each term. */
  get isSeries(): boolean {
    return this.text === Texts.sum || this.text === Texts.product;
  }

  /**
   * The calculation of the function and the number of its arguments, if the symbol is one that is calculated from the
   * values of its arguments alone; null for `sum(`, `prod(`, `randint(`, `x′(`, `y′(`, `f(`, `g(`, `not(`, and `2's(`.
   */
  get function(): SymbolFunction | null {
    return functions.get(this.text) ?? null;
  }

  /** The function takes a complex argument: abs(, angle(, conj(, real(, imag(, and f( and g(, whose text decides. */
  get takesComplex(): boolean {
    return complexFunctions.has(this.text) || this.tableFunction !== null;
  }

  /** nCr or nPr between two operands, with a level of their own (p. 10). */
  get isChoice(): boolean {
    return this.text === Texts.combinations || this.text === Texts.permutations;
  }

  /** °, ′, ″, ʳ, or ᵍ behind an angle. */
  get isUnit(): boolean {
    return isOneOf(this.text, Texts.degree, Texts.minute, Texts.second, Texts.radian, Texts.gradian);
  }

  /**
   * ▸f◂▸d, ◂▸, ▸DMS, ▸n/d◂▸Un/d, ▸Pfactor, ▸r∠θ, ▸a+bi, a conversion of CONVR, or a conversion of units, which stands only at
   * the end of an entry.
   */
  get isConversion(): boolean {
    return conversions.has(this.text) || this.baseConversion !== null || this.unitConversion !== null;
  }

  /** One of the eight variables x, y, z, t, a, b, c, d. */
  get isVariable(): boolean {
    return this.text.length === 1 && Texts.variables.includes(this.text);
  }

  /**
   * π, e, or i of the multi-tap key, ans, rand, a variable, the name of a list, a value of the statistics, or a physical
   * constant: a value of one symbol.
   */
  get isConstant(): boolean {
    return isOneOf(this.text, Texts.pi, Texts.euler, Texts.imaginary, Texts.answer, Texts.random) || this.isVariable
      || this.list !== null || (this.statisticsName !== null && !this.isEstimate) || this.text[0] === Texts.constantMark;
  }

  /** One of the symbols that a key, a menu, or a result can give; no for any other text, also an empty one. */
  get isKnown(): boolean {
    const text = this.text;
    if (text === '') {
      return false;
    }

    if (text[0] === Texts.constantMark) {
      return Constants.signs().includes(text.slice(1));
    }

    if (text[0] === Texts.statisticsMark) {
      return Statistics.isName(text.slice(1));
    }

    if (this.hexDigit !== null) {
      return text.length === 1;
    }

    return this.isNumberPart || this.isOpen || this.isUnit || this.isConversion || this.isChoice || this.isLogic
      || this.isConstant
      || isOneOf(
        text, Texts.add, Texts.subtract, Texts.multiply, Texts.divide, Texts.negative, Texts.close, Texts.percent,
        Texts.square, Texts.store, Texts.comma, Texts.angle, Texts.factorial, Texts.fractionSlash, Texts.mixedSpace,
        Texts.power, Texts.root, Texts.reciprocal);
  }

  clone(): EntrySymbol {
    return new EntrySymbol(this.text);
  }

  /**
   * × is shown as `*`, ÷ as `/`, and − as `-` (section Display); a name of the statistics and a physical constant have no
   * mark, a conversion of units has its free place, and a hexadecimal digit is its letter.
   */
  toText(): string {
    switch (this.text) {
      case Texts.multiply: return '*';
      case Texts.divide: return '/';
      case Texts.subtract: return '-';
      default: return this.unitConversion !== null
        ? ` ${this.text}`
        : this.hexDigit ?? this.statisticsName ?? this.physicalConstant?.sign ?? this.text;
    }
  }
}

/** The text of a symbol; null for a template and for no item. */
export const textOf = (item: Item | null | undefined): string | null => (item instanceof EntrySymbol ? item.text : null);

/** The item is a symbol with one of these texts. */
export function isText(item: Item | null | undefined, ...texts: readonly string[]): boolean {
  const text = textOf(item);
  return text !== null && texts.includes(text);
}

/** A row: a list of items, the whole entry or a field of a template. */
export class Row {
  /** The template whose field this row is; null for the entry itself. */
  owner: Template | null = null;

  readonly #items: Item[] = [];

  constructor(...items: readonly Item[]) {
    for (const item of items) {
      this.add(item);
    }
  }

  get items(): readonly Item[] {
    return this.#items;
  }

  get count(): number {
    return this.#items.length;
  }

  /** 0 for the entry, 1 for a field of a template in it, and so on (section Entry: four levels). */
  get level(): number {
    return this.owner === null ? 0 : (this.owner.container?.level ?? 0) + 1;
  }

  /** The number of symbols and templates in the row and in all its fields. */
  get size(): number {
    return this.#items.reduce(
      (sum, item) => sum + 1 + (item instanceof Template ? item.fields.reduce((part, field) => part + field.size, 0) : 0), 0);
  }

  /** The deepest level below this row: 0 without templates. */
  get depth(): number {
    return Math.max(
      0, ...this.#items.map((item) => (item instanceof Template ? 1 + Math.max(...item.fields.map((field) => field.depth)) : 0)));
  }

  /** The item at a place; an error for a place outside of the row, as in C#. */
  at(index: number): Item {
    const item = this.#items[index];
    if (item === undefined) {
      throw new RangeError(`The row has no place ${index}`);
    }

    return item;
  }

  add(item: Item): void {
    this.insert(this.count, item);
  }

  insert(index: number, item: Item): void {
    item.container = this;
    this.#items.splice(index, 0, item);
  }

  removeAt(index: number): void {
    this.at(index).container = null;
    this.#items.splice(index, 1);
  }

  replace(index: number, item: Item): void {
    this.removeAt(index);
    this.insert(index, item);
  }

  /** Takes the items out of the row. */
  cut(start: number, count: number): Item[] {
    const cut = this.#items.splice(start, count);
    for (const item of cut) {
      item.container = null;
    }

    return cut;
  }

  indexOf(item: Item): number {
    return this.#items.indexOf(item);
  }

  clone(): Row {
    return new Row(...this.#items.map((item) => item.clone()));
  }

  toText(): string {
    return this.#items.map((item) => item.toText()).join('');
  }

  /** All items of the row and its fields; a template stands before the items of its fields. */
  descendants(): Item[] {
    return this.#items.flatMap((item) => (item instanceof Template
      ? [item, ...item.fields.flatMap((field) => field.descendants())]
      : [item]));
  }
}

/** A template of MathPrint with its fields. */
export abstract class Template extends Item {
  /** The fields in the order of ▶. */
  readonly fields: readonly Row[];

  constructor(...fields: readonly Row[]) {
    super();
    this.fields = fields;
    for (const field of fields) {
      field.owner = this;
    }
  }

  abstract override clone(): Template;
}

/** n/d: a fraction, `{a/b}`. */
export class FractionTemplate extends Template {
  readonly numerator: Row;
  readonly denominator: Row;

  constructor(numerator: Row, denominator: Row) {
    super(numerator, denominator);
    this.numerator = numerator;
    this.denominator = denominator;
  }

  clone(): FractionTemplate {
    return new FractionTemplate(this.numerator.clone(), this.denominator.clone());
  }

  toText(): string {
    return `{${this.numerator.toText()}/${this.denominator.toText()}}`;
  }
}

/** U n/d: a mixed number, `w{a/b}`. */
export class MixedTemplate extends Template {
  readonly whole: Row;
  readonly numerator: Row;
  readonly denominator: Row;

  constructor(whole: Row, numerator: Row, denominator: Row) {
    super(whole, numerator, denominator);
    this.whole = whole;
    this.numerator = numerator;
    this.denominator = denominator;
  }

  clone(): MixedTemplate {
    return new MixedTemplate(this.whole.clone(), this.numerator.clone(), this.denominator.clone());
  }

  toText(): string {
    return `${this.whole.toText()}{${this.numerator.toText()}/${this.denominator.toText()}}`;
  }
}

/** √ or ⁿ√: `√{x}` or `{n}√{x}`. */
export class RootTemplate extends Template {
  /** Null for the square root. */
  readonly index: Row | null;
  readonly radicand: Row;

  constructor(index: Row | null, radicand: Row) {
    super(...(index === null ? [radicand] : [index, radicand]));
    this.index = index;
    this.radicand = radicand;
  }

  clone(): RootTemplate {
    return new RootTemplate(this.index?.clone() ?? null, this.radicand.clone());
  }

  toText(): string {
    return `${this.index === null ? '' : `{${this.index.toText()}}`}√{${this.radicand.toText()}}`;
  }
}

/** xⁿ: the raised exponent after its base, `^{n}`. */
export class PowerTemplate extends Template {
  readonly exponent: Row;

  constructor(exponent: Row) {
    super(exponent);
    this.exponent = exponent;
  }

  clone(): PowerTemplate {
    return new PowerTemplate(this.exponent.clone());
  }

  toText(): string {
    return `^{${this.exponent.toText()}}`;
  }
}

/** 1/x: shown as a fraction with 1 above, `{1/x}`. */
export class ReciprocalTemplate extends Template {
  readonly denominator: Row;

  constructor(denominator: Row) {
    super(denominator);
    this.denominator = denominator;
  }

  clone(): ReciprocalTemplate {
    return new ReciprocalTemplate(this.denominator.clone());
  }

  toText(): string {
    return `{1/${this.denominator.toText()}}`;
  }
}

/** e□ or 10□: a power of e or 10 with its raised exponent, `e^{n}` or `⏨^{n}`. */
export class ExponentialTemplate extends Template {
  readonly isTen: boolean;
  readonly exponent: Row;

  constructor(isTen: boolean, exponent: Row) {
    super(exponent);
    this.isTen = isTen;
    this.exponent = exponent;
  }

  /** The base in one place of the font: e, or the narrow 10 (p. 29). */
  get base(): string {
    return this.isTen ? '⏨' : 'e';
  }

  clone(): ExponentialTemplate {
    return new ExponentialTemplate(this.isTen, this.exponent.clone());
  }

  toText(): string {
    return `${this.base}^{${this.exponent.toText()}}`;
  }
}

/** logBASE: the low base, then the value in the parentheses of the template, `log_{b}(x)`. */
export class LogarithmTemplate extends Template {
  readonly base: Row;
  readonly value: Row;

  constructor(base: Row, value: Row) {
    super(base, value);
    this.base = base;
    this.value = value;
  }

  clone(): LogarithmTemplate {
    return new LogarithmTemplate(this.base.clone(), this.value.clone());
  }

  toText(): string {
    return `log_{${this.base.toText()}}(${this.value.toText()})`;
  }
}

/** abs: the value between two bars, `|x|`. */
export class AbsoluteTemplate extends Template {
  readonly value: Row;

  constructor(value: Row) {
    super(value);
    this.value = value;
  }

  clone(): AbsoluteTemplate {
    return new AbsoluteTemplate(this.value.clone());
  }

  toText(): string {
    return `|${this.value.toText()}|`;
  }
}

/**
 * sum or prod: Σ or Π with x= and the lower bound below it and the upper one above it, then the expression in the
 * parentheses of the template, `Σ_{1}^{4}(x*2)` or `Π_{1}^{5}({1/x})`.
 */
export class SeriesTemplate extends Template {
  readonly isProduct: boolean;
  readonly lower: Row;
  readonly upper: Row;
  readonly expression: Row;

  constructor(isProduct: boolean, lower: Row, upper: Row, expression: Row) {
    super(lower, upper, expression);
    this.isProduct = isProduct;
    this.lower = lower;
    this.upper = upper;
    this.expression = expression;
  }

  /** The sign in one place of the font. */
  get sign(): string {
    return this.isProduct ? 'Π' : 'Σ';
  }

  clone(): SeriesTemplate {
    return new SeriesTemplate(this.isProduct, this.lower.clone(), this.upper.clone(), this.expression.clone());
  }

  toText(): string {
    return `${this.sign}_{${this.lower.toText()}}^{${this.upper.toText()}}(${this.expression.toText()})`;
  }
}
