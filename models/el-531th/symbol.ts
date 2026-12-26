import { El531thNumber } from './el531th-number';
import { El531thValue } from './el531th-value';
import type { Memory } from './memories';

/** The kinds of symbols, in the order of the C# engine. */
export const symbolKinds = [
  'Digit', 'Point', 'Exponent',
  /** The minus sign from +/−; the operation − is another symbol. */
  'Sign',
  /** The ° behind degrees, minutes, and seconds. */
  'Sexagesimal',
  /** The `r` between the parts of a fraction. */
  'Fraction',
  'Add', 'Subtract', 'Multiply', 'Divide', 'Open', 'Close',
  /** Between two coordinates, or between the values of DATA. */
  'Comma',
  'Pi',
  /** One of the memories, also ANS. */
  'Memory',
  /** A value of the statistics, only in their mode (story 7). */
  'Statistics',
  /** The number of a constant calculation. */
  'Constant',
  // Functions between two values.
  'Power',
  /** ˣ√ */
  'Root',
  'Permutations', 'Combinations',
  // Logical operations, only in a number base (story 7).
  'And', 'Or', 'Xor', 'Xnor',
  // Functions after their argument.
  'Factorial', 'Square', 'Cube', 'Reciprocal',
  // Functions before their argument, from here to the end.
  'SquareRoot', 'CubeRoot', 'CommonLogarithm', 'NaturalLogarithm', 'PowerOfTen', 'Exponential', 'Sine', 'Cosine',
  'Tangent', 'ArcSine', 'ArcCosine', 'ArcTangent', 'HyperbolicSine', 'HyperbolicCosine', 'HyperbolicTangent',
  'ArcHyperbolicSine', 'ArcHyperbolicCosine', 'ArcHyperbolicTangent',
  /** NOT, only in a number base (story 7). */
  'Not',
  /** NEG, only in a number base (story 7); with decimal numbers, `Sign` stands for the key. */
  'Negate',
] as const;

export type SymbolKind = (typeof symbolKinds)[number];

const firstFunctionBeforeArgument = symbolKinds.indexOf('SquareRoot');

const texts: Partial<Record<SymbolKind, string>> = {
  Point: '.', Exponent: 'E', Sign: '-', Sexagesimal: '°', Fraction: 'r', Add: '+', Subtract: '−', Multiply: '×',
  Divide: '÷', Open: '(', Close: ')', Comma: ',', Pi: 'π', Constant: 'K', Power: '^', Root: 'x√', Permutations: 'P',
  Combinations: 'C', And: 'AND', Or: 'OR', Xor: 'XOR', Xnor: 'XNOR', Factorial: '!', Square: '²', Cube: '³',
  Reciprocal: '⁻', SquareRoot: '√', CubeRoot: '³√', CommonLogarithm: 'log', NaturalLogarithm: 'ln', PowerOfTen: '10^',
  Exponential: 'e^', Sine: 'sin', Cosine: 'cos', Tangent: 'tan', ArcSine: 'sin⁻', ArcCosine: 'cos⁻', ArcTangent: 'tan⁻',
  HyperbolicSine: 'sinh', HyperbolicCosine: 'cosh', HyperbolicTangent: 'tanh', ArcHyperbolicSine: 'sinh⁻',
  ArcHyperbolicCosine: 'cosh⁻', ArcHyperbolicTangent: 'tanh⁻', Not: 'NOT', Negate: 'NEG',
};

const zero = new El531thValue(El531thNumber.zero);

/**
 * What the cursor steps over in the equation. `digit` is only for a digit, from 10 to 15 for A to F; `memory` only for a
 * memory; `value` only for K: it carries its number, so that a recalled equation gives the same answer.
 */
export class Symbol {
  readonly kind: SymbolKind;
  readonly digit: number;
  readonly memory: Memory;
  readonly value: El531thValue;

  constructor(
    kind: SymbolKind,
    { digit = 0, memory = 'A', value = zero }: { digit?: number; memory?: Memory; value?: El531thValue } = {},
  ) {
    this.kind = kind;
    this.digit = digit;
    this.memory = memory;
    this.value = value;
  }

  equals(other: Symbol): boolean {
    return this.kind === other.kind && this.digit === other.digit && this.memory === other.memory
      && this.value.equals(other.value);
  }

  /** + − × ÷, which a constant can repeat. */
  get isArithmeticOperation(): boolean {
    return this.kind === 'Add' || this.kind === 'Subtract' || this.kind === 'Multiply' || this.kind === 'Divide';
  }

  /** Of two operations in a row, the later one replaces the earlier one. */
  get isOperation(): boolean {
    return this.isArithmeticOperation || this.kind === 'And' || this.kind === 'Or' || this.kind === 'Xor'
      || this.kind === 'Xnor';
  }

  /** A fraction is made of several numbers. */
  get isPartOfNumber(): boolean {
    return this.kind === 'Digit' || this.kind === 'Point' || this.kind === 'Exponent' || this.kind === 'Sign'
      || this.kind === 'Sexagesimal';
  }

  get isFunctionAfterArgument(): boolean {
    return this.kind === 'Factorial' || this.kind === 'Square' || this.kind === 'Cube' || this.kind === 'Reciprocal';
  }

  get isFunctionBeforeArgument(): boolean {
    return symbolKinds.indexOf(this.kind) >= firstFunctionBeforeArgument;
  }

  /** With an empty display, these symbols continue with the last result. */
  get needsValueBefore(): boolean {
    return this.isOperation || this.isFunctionAfterArgument || this.kind === 'Power' || this.kind === 'Root'
      || this.kind === 'Permutations' || this.kind === 'Combinations' || this.kind === 'Comma';
  }

  /** Its characters in the upper line. `⁻` stands for ⁻¹ and `ẋ` for x̄, which take only one place. */
  get text(): string {
    switch (this.kind) {
      case 'Digit':
        return '0123456789ABCDEF'[this.digit]!;
      case 'Memory':
        return this.memory === 'Answer' ? 'ANS' : this.memory;
      case 'Statistics':
        throw new Error('The statistics come with story 7.');
      default:
        return texts[this.kind]!;
    }
  }
}
