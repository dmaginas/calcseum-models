/**
 * What the opcode map of hp48gx-processor.md says about the first five nibbles of a code, as
 * tests/Calcseum.Saturn.Tests/OpcodeMap.cs of Calcseum. A code is a number with the first nibble in the highest place.
 */

export const nibble = (code: number, index: number): number => (code >> (4 * (4 - index))) & 0xf;

function getLengthOfSystem(code: number): number {
  switch (nibble(code, 2)) {
    case 0x8:
      switch (nibble(code, 3)) {
        case 0x1: case 0x4: case 0x5: case 0x8: case 0x9:
          return 5;
        case 0x2:
          return nibble(code, 4) + 6;
        case 0x6: case 0x7: case 0xa: case 0xb:
          return 7;
        default:
          return 4;
      }
    case 0xc: case 0xd: case 0xf:
      return 4;
    default:
      return 3;
  }
}

/** The number of nibbles of the instruction, also of an undefined one. */
export function getLength(code: number): number {
  const second = nibble(code, 1);
  switch (nibble(code, 0)) {
    case 0x0:
      return second === 0xe ? 4 : 2;
    case 0x1:
      switch (second) {
        case 0x5: case 0x9: case 0xd:
          return 4;
        case 0xa: case 0xe:
          return 6;
        case 0xb: case 0xf:
          return 7;
        default:
          return 3;
      }
    case 0x2:
      return 2;
    case 0x3:
      return second + 3;
    case 0x4: case 0x5:
      return 3;
    case 0x6: case 0x7:
      return 4;
    case 0x8:
      switch (second) {
        case 0x0:
          return getLengthOfSystem(code);
        case 0x1:
          switch (nibble(code, 2)) {
            case 0x8: return 6;
            case 0x9: return 5;
            case 0xa: return 6;
            case 0xb: return 4;
            default: return 3;
          }
        case 0x2: case 0x4: case 0x5:
          return 3;
        case 0xc: case 0xe:
          return 6;
        case 0xd: case 0xf:
          return 7;
        default:
          return 5;
      }
    case 0x9:
      return 5;
    case 0xa: case 0xb:
      return 3;
    default:
      return 2;
  }
}

/** The codes of the section "Undefined codes". */
export function isUndefined(code: number): boolean {
  switch (code >> 8) {
    case 0x808:
      return nibble(code, 3) === 0x1 && nibble(code, 4) !== 0;
    case 0x81a:
      return nibble(code, 4) >= 0x3;
    case 0x81b:
      return nibble(code, 3) <= 0x1 || nibble(code, 3) >= 0x8;
    default:
      return false;
  }
}

/** Whether the instruction can set PC to something else than the address after it. */
export function canJump(code: number): boolean {
  const first = nibble(code, 0);
  if (first === 0x0) {
    return nibble(code, 1) <= 0x3 || nibble(code, 1) === 0xf;
  }

  if ((first >= 0x4 && first <= 0x7) || first === 0x9) {
    return true;
  }

  if (first !== 0x8) {
    return false;
  }

  switch (nibble(code, 1)) {
    case 0x0:
      return nibble(code, 2) === 0x8 && [0x6, 0x7, 0xa, 0xb, 0xc, 0xe].includes(nibble(code, 3));
    case 0x1:
      return nibble(code, 2) === 0xb && [0x2, 0x3, 0x6, 0x7].includes(nibble(code, 3));
    case 0x2: case 0x4: case 0x5:
      return false;
    default:
      return true;
  }
}
