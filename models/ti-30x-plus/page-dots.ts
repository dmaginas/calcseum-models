import { expect } from 'vitest';
import { DotFont } from './dot-font';
import { type Dots, screenHeight, screenWidth, type Ti30xScreen } from './screen';
import { press } from './shared-cases';
import { Ti30xCalculator } from './ti30x-calculator';

/*
 * Draws the dots that a page of OPS or of DISTR, or a screen of the function table, must have, from the measures of
 * ti30x-behaviour.md.
 */

/** Presses the keys on a new calculator and compares all dots. */
export function expectDots(expected: Dots, keys: string): Ti30xScreen {
  const { screen } = press(new Ti30xCalculator(), keys);
  expect(drawDots(screen.dots)).toBe(drawDots(expected));
  return screen;
}

/** A screen without dark dots. */
export const newDots = (): Dots => Array.from({ length: screenHeight }, () => Array<boolean>(screenWidth).fill(false));

/** STORE with No and the eight variables (Measures of OPS). */
export function drawStore(picture: Dots): void {
  drawNarrow(picture, 'STORE:', 4, 26);
  const items = [
    ['No', 52], ['x', 76], ['y', 92], ['z', 106], ['t', 120], ['a', 135], ['b', 149], ['c', 164], ['d', 178]] as const;
  for (const [name, left] of items) {
    drawNarrow(picture, name, left, 26);
  }
}

/** Characters of the normal font, each dot as 2 × 2 in a place of 12 × 16. */
export function drawLarge(picture: Dots, text: string, left: number, top: number): void {
  for (let i = 0; i < text.length; i++) {
    for (let row = 0; row < 2 * DotFont.glyphRows; row++) {
      for (let column = 0; column < 2 * DotFont.glyphColumns; column++) {
        setDot(
          picture, left + (i * 12) + 1 + column, top + 1 + row,
          DotFont.isSet(text[i]!, Math.floor(column / 2), Math.floor(row / 2)));
      }
    }
  }
}

/** Characters in places of 8 × 12; a blank takes 5 dots, a colon and a point 4. */
export function drawNarrow(picture: Dots, text: string, left: number, top: number): void {
  for (const character of text) {
    const isPoint = character === '.' || character === ':';
    drawGlyph(picture, character, left + (isPoint ? 0 : 1), top + 2);
    left += isPoint ? 4 : character === ' ' ? 5 : 8;
  }
}

/** The dark dots of a character of 5 × 7 dots, with its upper left corner given. */
export function drawGlyph(picture: Dots, character: string, left: number, top: number): void {
  for (let row = 0; row < DotFont.glyphRows; row++) {
    for (let column = 0; column < DotFont.glyphColumns; column++) {
      if (DotFont.isSet(character, column, row)) {
        setDot(picture, left + column, top + row, true);
      }
    }
  }
}

export function invert(picture: Dots, left: number, top: number, width: number, height: number): void {
  for (let y = top; y < top + height; y++) {
    for (let x = left; x < left + width; x++) {
      setDot(picture, x, y, !picture[y]![x]!);
    }
  }
}

export function underline(picture: Dots, left: number, top: number, width: number): void {
  for (let x = left; x < left + width; x++) {
    setDot(picture, x, top, true);
  }
}

/** The dots of these rows as text, a row in each line. */
export const drawDots = (picture: Dots, from = 0, to = picture.length): string =>
  picture.slice(from, to).map((row) => row.map((dot) => (dot ? '#' : '.')).join('')).join('\n');

/** An expected dot outside of the screen is an error of the test. */
function setDot(picture: Dots, x: number, y: number, isSet: boolean): void {
  if (picture[y]?.[x] === undefined) {
    throw new RangeError(`The screen has no dot ${x}, ${y}`);
  }

  picture[y][x] = isSet;
}
