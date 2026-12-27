import { El531thNumber } from './el531th-number';

/** Helpers for the tests of the arithmetic without keys. */

/** A number written as `1.5E-3`. */
export function number(text: string): El531thNumber {
  const [mantissa = '', exponent] = text.split('E');
  const [whole = '', places = ''] = mantissa.split('.');
  return El531thNumber.create(BigInt(whole + places), (exponent === undefined ? 0 : Number(exponent)) - places.length);
}

/** Numbers with spaces between them. */
export const read = (numbers: string): El531thNumber[] => numbers.split(' ').filter((text) => text !== '').map(number);
