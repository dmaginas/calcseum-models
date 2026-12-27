import type { AngularUnit } from './angular-unit';
import { El531thNumber } from './el531th-number';
import { El531thValue } from './el531th-value';
import { Equation } from './equation';
import type { Memory } from './memories';
import type { NumberBase } from './number-base';

/**
 * The keys that end a calculation. `ConvertAngle` is DRG▶; `ConvertTime` is ↔DEG during an entry, which ends the
 * equation like = before the result gets its other form; `ToPolar` is →rθ and `ToRectangular` →xy. `ConvertBase` is ▶BIN,
 * ▶PEN, ▶OCT, ▶HEX, or ▶DEC; `EstimateX` is x' and `EstimateY` y', only in a regression mode; `Data` is DATA, only in the
 * statistics mode.
 */
export type EndingKind =
  | 'Equals' | 'Percent' | 'Store' | 'MemoryAdd' | 'MemorySubtract' | 'ConvertAngle' | 'ConvertTime' | 'ToPolar'
  | 'ToRectangular' | 'ConvertBase' | 'EstimateX' | 'EstimateY' | 'Data';

/**
 * How a calculation ends. It stands behind the equation, but is not a part of it. `memory` is only for STO, `unit` only
 * for DRG▶: the new angular unit. `base` is only for a conversion of bases: the new one, or null for decimal numbers.
 * `dataValues` is only for DATA: the most values that it takes.
 */
export class Ending {
  readonly kind: EndingKind;
  readonly memory: Memory;
  readonly unit: AngularUnit;
  readonly base: NumberBase | null;
  readonly dataValues: number;

  constructor(
    kind: EndingKind,
    { memory = 'A', unit = 'Deg', base = null, dataValues = 0 }:
      { memory?: Memory; unit?: AngularUnit; base?: NumberBase | null; dataValues?: number } = {},
  ) {
    this.kind = kind;
    this.memory = memory;
    this.unit = unit;
    this.base = base;
    this.dataValues = dataValues;
  }

  /** The most values that are separated by a comma. */
  get maxValues(): number {
    return this.takesPair ? 2 : this.kind === 'Data' ? this.dataValues : 1;
  }

  /** The coordinates that are converted, separated by a comma. */
  get takesPair(): boolean {
    return this.kind === 'ToPolar' || this.kind === 'ToRectangular';
  }

  /** The others convert or store a value, which clears the stored equations. */
  get keepsStoredEquations(): boolean {
    return this.kind === 'Equals' || this.kind === 'Percent' || this.kind === 'ConvertTime';
  }

  /** With a cleared display, these take 0, the others the last result. */
  get takesZero(): boolean {
    return this.kind === 'Store' || this.kind === 'MemoryAdd' || this.kind === 'MemorySubtract';
  }

  /** The number of places behind the equation. */
  get length(): number {
    return this.text.length;
  }

  get text(): string {
    switch (this.kind) {
      case 'Equals':
      case 'ConvertTime':
      case 'ToPolar':
      case 'ToRectangular':
      case 'Data':
        return '=';
      case 'Percent':
        return '%';
      case 'Store':
        return `⇒${this.memory}`;
      case 'MemoryAdd':
        return 'M+';
      case 'MemorySubtract':
        return 'M-';
      case 'ConvertAngle':
        return `▶${this.unit.toUpperCase()}`;
      case 'EstimateX':
        return "x'";
      case 'EstimateY':
        return "y'";
      case 'ConvertBase':
        return `▶${this.base?.name ?? 'DEC'}`;
    }
  }
}

/**
 * A finished calculation, as the display shows it. `value` is the value in the lower line, in the form that is shown;
 * `other` the other one of two coordinates or of two values x', null after all other calculations; `isSecondShown` only
 * with coordinates: the value is θ or y. `label` is the text before the ending if it is not the equation. After a
 * conversion of bases, the equation holds the new number, because the old digits can be invalid in the new base. For the
 * data of the statistics, it is empty.
 */
export class Calculation {
  readonly equation: Equation;
  readonly ending: Ending;
  readonly value: El531thValue;
  readonly other: El531thValue | null;
  readonly isSecondShown: boolean;
  readonly label: string | null;

  constructor(
    equation: Equation, ending: Ending, value: El531thValue, other: El531thValue | null = null, isSecondShown = false,
    label: string | null = null,
  ) {
    this.equation = equation;
    this.ending = ending;
    this.value = value;
    this.other = other;
    this.isSecondShown = isSecondShown;
    this.label = label;
  }

  static readonly empty = new Calculation(Equation.empty, new Ending('Equals'), new El531thValue(El531thNumber.zero));

  withValue(value: El531thValue): Calculation {
    return new Calculation(this.equation, this.ending, value, this.other, this.isSecondShown, this.label);
  }

  /** The upper line. After a conversion of coordinates it names the value. */
  get text(): string {
    if (this.ending.kind === 'ToPolar') {
      return this.isSecondShown ? 'θ=' : 'r=';
    }

    if (this.ending.kind === 'ToRectangular') {
      return this.isSecondShown ? 'y=' : 'x=';
    }

    return (this.label ?? this.equation.text) + this.ending.text;
  }

  /** ←,→ */
  exchange(): Calculation {
    return this.other !== null
      ? new Calculation(this.equation, this.ending, this.other, this.value, !this.isSecondShown, this.label)
      : this;
  }
}
