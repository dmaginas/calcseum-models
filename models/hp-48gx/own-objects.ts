/** Objects that a test writes itself, as nibbles or as text (INV-1). */

/** The nibbles of a sequence such as `33920 100`, the lowest address first. */
export const parseNibbles = (nibbles: string): Uint8Array =>
  Uint8Array.from(nibbles.replaceAll(' ', ''), (digit) => Number.parseInt(digit, 16));

/** The text as the bytes of a file, one for each character. */
export const fromLatin1 = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.from(text, (character) => character.charCodeAt(0));

export const toLatin1 = (bytes: Uint8Array): string => Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
