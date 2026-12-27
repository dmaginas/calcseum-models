/**
 * The nibbles of a register that an instruction changes: `count` of them from `low` up. Packed into one number, so that
 * a step creates no object: `low` in bits 5 to 8, `count` (1 to 16) in bits 0 to 4.
 */
export type SaturnField = number;

export const fieldOf = (low: number, count: number): SaturnField => (low << 5) | count;

export const lowOf = (field: SaturnField): number => field >> 5;

export const countOf = (field: SaturnField): number => field & 0x1f;

/** The field A: nibbles 0 to 4. */
export const addressField = fieldOf(0, 5);

/** The field W: the whole register. */
export const wholeField = fieldOf(0, 16);

/** The fields of the forms a and b, hp48gx-processor.md, section Fields. Only the lower three bits of the code count. */
export function findField(code: number, p: number): SaturnField {
  switch (code & 7) {
    case 0:
      return fieldOf(p, 1);
    case 1:
      return fieldOf(0, p + 1);
    case 2:
      return fieldOf(2, 1);
    case 3:
      return fieldOf(0, 3);
    case 4:
      return fieldOf(15, 1);
    case 5:
      return fieldOf(3, 12);
    case 6:
      return fieldOf(0, 2);
    default:
      return wholeField;
  }
}

/** The fields of the form f, which has the field A too. */
export const findFieldOrAddress = (code: number, p: number): SaturnField => (code === 0xf ? addressField : findField(code, p));
