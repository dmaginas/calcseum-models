import { DotFont } from './dot-font';
import type { Rational } from './rational';
import type { Dots } from './screen';
import { StatValue, Statistics } from './statistics';
import { parseDecimal } from './test-values';
import { Ti30xNumber } from './ti30x-number';
import { Ti30xResult } from './ti30x-result';

/** What the tests of the statistics and of the regressions share. */

/** A value with its name and its 13 digits, `n=4`, `Sx=Error`, or `y′(`. */
export const shown = (value: StatValue): string => (value.isFunction
  ? value.name
  : `${value.name}=${value.number === null ? 'Error' : Ti30xResult.formatFixed(Ti30xNumber.fromRational(value.number))}`);

export const allShown = (statistics: Statistics): string[] => statistics.values.map(shown);

export const numbers = (text: string): Rational[] => text.split(' ').filter((part) => part !== '').map(parseDecimal);

/** Characters of 5 × 7 dots, one column and two rows inside their places of 8 × 12. */
export function drawText(dots: Dots, text: string, left: number, top: number): void {
  for (let i = 0; i < text.length; i++) {
    for (let row = 0; row < DotFont.glyphRows; row++) {
      for (let column = 0; column < DotFont.glyphColumns; column++) {
        if (DotFont.isSet(text[i]!, column, row)) {
          dots[top + 2 + row]![left + (8 * i) + 1 + column] = true;
        }
      }
    }
  }
}
