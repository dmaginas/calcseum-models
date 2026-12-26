/**
 * The letters of the small labels of the front and of the signs of the LCD, drawn as lines with an even stroke
 * (mg880-look.md, Front labels), so the model needs no font. They are our own drawing.
 */
interface Letter {
  /** The middle of the lines: x from 0, y from 0 at the top of a capital to 10 at the baseline. */
  path: string;
  width: number;
}

const letterHeight = 10;
const spaceWidth = 5;

const letters: Partial<Record<string, Letter>> = {
  A: { width: 11, path: 'M 0,10 L 5.5,0 L 11,10 M 2,6.5 H 9' },
  C: { width: 9.7, path: 'M 9.7,2.6 C 8.8,0.8 7.2,0 5.2,0 C 2,0 0,2 0,5 C 0,8 2,10 5.2,10 C 7.2,10 8.8,9.2 9.7,7.4' },
  D: { width: 9.5, path: 'M 0,0 H 4.5 C 8,0 9.5,2 9.5,5 C 9.5,8 8,10 4.5,10 H 0 Z' },
  E: { width: 8, path: 'M 8,0 H 0 V 10 H 8 M 0,5 H 7.5' },
  F: { width: 8, path: 'M 8,0 H 0 V 10 M 0,5 H 7' },
  G: { width: 10.2, path: 'M 9.8,2.4 C 8.8,0.8 7.2,0 5.2,0 C 2,0 0,2 0,5 C 0,8 2,10 5.2,10 C 8,10 10,8.5 10.2,5.5 H 5.8' },
  I: { width: 0, path: 'M 0,0 V 10' },
  K: { width: 9, path: 'M 0,0 V 10 M 9,0 L 0,6 M 3.4,3.8 L 9,10' },
  L: { width: 7.5, path: 'M 0,0 V 10 H 7.5' },
  M: { width: 11.5, path: 'M 0,10 V 0 L 5.75,9 L 11.5,0 V 10' },
  N: { width: 9.5, path: 'M 0,10 V 0 L 9.5,10 V 0' },
  O: { width: 11, path: 'M 5.5,0 C 2,0 0,2 0,5 C 0,8 2,10 5.5,10 C 9,10 11,8 11,5 C 11,2 9,0 5.5,0 Z' },
  P: { width: 8.5, path: 'M 0,10 V 0 H 5.5 C 7.5,0 8.5,1.2 8.5,2.9 C 8.5,4.6 7.5,5.8 5.5,5.8 H 0' },
  R: { width: 9, path: 'M 0,10 V 0 H 6 C 8,0 9,1 9,2.7 C 9,4.4 8,5.4 6,5.4 H 0 M 5,5.4 L 9,10' },
  S: {
    width: 9,
    path:
      'M 8.6,2.4 C 8,0.7 6.6,0 4.5,0 C 2,0 0.3,0.9 0.3,2.6 C 0.3,4.3 2,4.7 4.5,5 ' +
      'C 7.4,5.3 9,5.8 9,7.4 C 9,9.2 7,10 4.5,10 C 2,10 0.6,9.2 0,7.4',
  },
  T: { width: 9.5, path: 'M 0,0 H 9.5 M 4.75,0 V 10' },
  U: { width: 9, path: 'M 0,0 V 6 C 0,8.8 1.8,10 4.5,10 C 7.2,10 9,8.8 9,6 V 0' },
  V: { width: 10.5, path: 'M 0,0 L 5.25,10 L 10.5,0' },
  W: { width: 15, path: 'M 0,0 L 3.75,10 L 7.5,0 L 11.25,10 L 15,0' },
  Y: { width: 10, path: 'M 0,0 L 5,5.4 L 10,0 M 5,5.4 V 10' },
  '0': { width: 8, path: 'M 4,0 C 1.2,0 0,2 0,5 C 0,8 1.2,10 4,10 C 6.8,10 8,8 8,5 C 8,2 6.8,0 4,0 Z' },
  '8': {
    width: 8.5,
    path:
      'M 4.25,4.6 C 2,4.6 0.5,3.9 0.5,2.3 C 0.5,0.8 2,0 4.25,0 C 6.5,0 8,0.8 8,2.3 C 8,3.9 6.5,4.6 4.25,4.6 ' +
      'C 1.6,4.6 0,5.6 0,7.3 C 0,9 1.6,10 4.25,10 C 6.9,10 8.5,9 8.5,7.3 C 8.5,5.6 6.9,4.6 4.25,4.6 Z',
  },
  '-': { width: 3.5, path: 'M 0,5.2 H 3.5' },
  a: {
    width: 7,
    path:
      'M 0.5,4.3 C 1.3,3.3 2.4,3 3.6,3 C 5.8,3 7,3.9 7,5.6 V 10 ' +
      'M 7,6.3 H 3.4 C 1,6.3 0,7 0,8.2 C 0,9.4 1.2,10 2.8,10 C 5,10 7,9.3 7,7.3',
  },
  c: { width: 7, path: 'M 7,4.6 C 6.2,3.5 5.1,3 3.8,3 C 1.4,3 0,4.4 0,6.5 C 0,8.6 1.4,10 3.8,10 C 5.1,10 6.2,9.5 7,8.4' },
  e: {
    width: 7.5,
    path: 'M 0,6.5 H 7.5 C 7.5,4.2 6.1,3 3.8,3 C 1.4,3 0,4.4 0,6.5 C 0,8.6 1.4,10 3.9,10 C 5.4,10 6.5,9.5 7.2,8.5',
  },
  i: { width: 0, path: 'M 0,3.6 V 10 M 0,0 V 0.3' },
  l: { width: 0, path: 'M 0,0 V 10' },
  m: {
    width: 11.5,
    path:
      'M 0,10 V 3 M 0,5.6 C 0,4 1.2,3 2.9,3 C 4.8,3 5.75,4 5.75,5.8 V 10 ' +
      'M 5.75,5.6 C 5.75,4 7,3 8.6,3 C 10.6,3 11.5,4 11.5,5.8 V 10',
  },
  o: { width: 7.5, path: 'M 3.75,3 C 1.4,3 0,4.4 0,6.5 C 0,8.6 1.4,10 3.75,10 C 6.1,10 7.5,8.6 7.5,6.5 C 7.5,4.4 6.1,3 3.75,3 Z' },
  s: {
    width: 6.5,
    path:
      'M 6.1,4.6 C 5.5,3.5 4.5,3 3.2,3 C 1.4,3 0.3,3.7 0.3,4.8 C 0.3,6 1.6,6.2 3.2,6.5 ' +
      'C 5.2,6.8 6.5,7.1 6.5,8.3 C 6.5,9.4 5.2,10 3.3,10 C 1.7,10 0.6,9.4 0,8.3',
  },
  u: { width: 7, path: 'M 0,3 V 7 C 0,9 1,10 3,10 C 5.3,10 7,8.9 7,7 M 7,3 V 10' },
};

/** The place of a label. */
export interface LabelBounds {
  /** The centre, at the height of a capital. */
  x: number;
  y: number;

  /** The width of the label and the height of a capital, both with the stroke. */
  width: number;
  height: number;
}

/**
 * The path of each letter. The letters are stretched to the measured size; the stroke and the gaps are not.
 * @param gap The free space between two letters.
 */
export function renderText(text: string, { x, y, width, height }: LabelBounds, stroke: number, gap: number): string[] {
  const characters = Array.from(text, (character) => (character === ' ' ? undefined : findLetter(character)));
  const widths = characters.map((letter) => letter?.width ?? spaceWidth);
  const distance = stroke + gap;
  const sum = widths.reduce((before, next) => before + next, 0);
  const scaleX = (width - stroke - (text.length - 1) * distance) / sum;
  const scaleY = (height - stroke) / letterHeight;
  const top = y - (height - stroke) / 2;
  let left = x - (width - stroke) / 2;
  const paths: string[] = [];
  characters.forEach((letter, i) => {
    if (letter) {
      paths.push(transform(letter.path, scaleX, scaleY, left, top));
    }

    left += widths[i]! * scaleX + distance;
  });
  return paths;
}

function findLetter(character: string): Letter {
  const letter = letters[character];
  if (!letter) {
    throw new Error(`There is no letter ${JSON.stringify(character)}.`);
  }

  return letter;
}

/** Moves the points and not the drawing, because that would stretch the stroke too. */
function transform(path: string, scaleX: number, scaleY: number, left: number, top: number): string {
  const moveX = (x: number) => (left + x * scaleX).toFixed(2);
  const moveY = (y: number) => (top + y * scaleY).toFixed(2);
  return path.replace(/([A-Z])([^A-Z]*)/g, (_, command: string, text: string) => {
    const numbers = (text.match(/[\d.]+/g) ?? []).map(Number);
    const isX = (i: number) => (command === 'V' ? false : command === 'H' || i % 2 === 0);
    return `${command}${numbers.map((number, i) => (isX(i) ? moveX(number) : moveY(number))).join(' ')}`;
  });
}
