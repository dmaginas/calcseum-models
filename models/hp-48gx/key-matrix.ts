import type { Hp48gxKey } from './key';

/** The bits of IN without ON. */
export const keyLines = 0x01ff;

const onLine = 0x8000;

/** The key at each bit of OUT, for the bits 0 to 5 of IN (hp48gx-hardware.md, 4.1). */
const rows: readonly (readonly Hp48gxKey[])[] = [
  ['Add', 'Space', 'Point', 'Digit0', 'Tick'],
  ['Subtract', 'Digit3', 'Digit2', 'Digit1', 'A', 'RightShift'],
  ['Multiply', 'Digit6', 'Digit5', 'Digit4', 'Mth', 'LeftShift'],
  ['Divide', 'Digit9', 'Digit8', 'Digit7', 'Sin', 'Alpha'],
  ['Backspace', 'Delete', 'EnterExponent', 'ChangeSign', 'Enter'],
  ['Reciprocal', 'Power', 'SquareRoot', 'Tan', 'Cos'],
  ['Right', 'Down', 'Left', 'Eval', 'Sto'],
  ['Nxt', 'Up', 'Var', 'Cst', 'Prg'],
  ['F', 'E', 'D', 'C', 'B'],
];

/** The keys that are down, and how the processor sees them (hp48gx-hardware.md, section 4). */
export class KeyMatrix {
  /** The columns that are down in each row. */
  readonly #columns = new Array<number>(rows.length).fill(0);

  #isOnDown = false;

  set(key: Hp48gxKey, isDown: boolean): void {
    if (key === 'On') {
      this.#isOnDown = isDown;
      return;
    }

    const { row, column } = find(key);
    this.#columns[row] = isDown ? this.#columns[row]! | column : this.#columns[row]! & ~column;
  }

  /** IN for this OUT. */
  read(output: number): number {
    let input = this.#isOnDown ? onLine : 0;
    for (let row = 0; row < this.#columns.length; row++) {
      if ((output & (1 << row)) !== 0) {
        input |= this.#columns[row]!;
      }
    }

    return input;
  }

  /** Whether the program looks at the key with this OUT. ON does not need it. */
  static isSelected(key: Hp48gxKey, output: number): boolean {
    return key === 'On' || (output & (1 << find(key).row)) !== 0;
  }
}

function find(key: Hp48gxKey): { row: number; column: number } {
  for (let row = 0; row < rows.length; row++) {
    const bit = rows[row]!.indexOf(key);
    if (bit >= 0) {
      return { row, column: 1 << bit };
    }
  }

  throw new RangeError(`The HP 48GX has no key ${key}.`);
}
