import { registerDigits } from './processor';

/** Reads the 15 positions of the display from the registers A and B (hp35-processor.md, Display). */

const mantissaSign = 13;
const lowestMantissaDigit = 3;
const exponentSign = 2;

const dark = 9;
const withPoint = 2;
const minus = 9;

export const allDark = ' '.repeat(registerDigits + 1);

/**
 * @param digits The register A.
 * @param mask The register B.
 */
export function formatRegisters(digits: readonly number[], mask: readonly number[]): string {
  let text = '';
  let hasPoint = false;
  for (let i = registerDigits - 1; i >= 0; i--) {
    // Without a point, its place stays free behind the mantissa.
    if (i === exponentSign && !hasPoint) {
      text += ' ';
    }

    text += readDigit(i, digits[i]!, mask[i]!);

    // The display has one place for a point, so only the first one counts; that is our own choice.
    if (mask[i] === withPoint && i >= lowestMantissaDigit && !hasPoint) {
      text += '.';
      hasPoint = true;
    }
  }

  return text;
}

function readDigit(position: number, digit: number, mask: number): string {
  if (mask === dark) {
    return ' ';
  }

  if (position === mantissaSign || position === exponentSign) {
    return digit === minus ? '-' : ' ';
  }

  return digit <= 9 ? String(digit) : ' '; // A program can load a digit above 9.
}
