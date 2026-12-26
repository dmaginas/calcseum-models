import { expect } from 'vitest';
import { type Hp35Key, hp35Keys } from './key';

/** Helpers for the tests that read the shared cases in the folder `cases`. */

export interface SharedCase {
  group: string;
  source: string;
  /** Separated by spaces; the digits and the point of a number stand together: `15.6 EEX CHS 12 ↑`. */
  keys: string;
  /** The displays after the last keys. `*` means blinking, and `|` stands before the exponent. */
  displays?: string;
  /** Instead of `displays`: all 15 positions after the last key. */
  display?: string;
}

export function parse(keys: string): Hp35Key[] {
  const names: readonly string[] = hp35Keys;
  return keys
    .split(' ')
    .flatMap((word) => (names.includes(word) ? [word] : Array.from(word)))
    .map((key) => {
      expect(names, 'unknown key').toContain(key);
      return key as Hp35Key;
    });
}

/** The 15 positions of a display in the form of the shared cases, without the dark ones. */
export function shorten(display: string, isBlinking: boolean): string {
  expect(display).toHaveLength(15);
  const exponent = display.slice(12).trim();
  return (isBlinking ? '*' : '') + display.slice(0, 12).trim() + (exponent && `|${exponent}`);
}
