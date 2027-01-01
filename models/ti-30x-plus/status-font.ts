import type { Dots } from './screen';

/** The signs of the status line, drawn by us: bold letters of 5 dots, 3 or 4 wide (ti30x-look.md, Display). */
export const letterHeight = 5;

const letters: Partial<Record<string, string[]>> = {
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['##.', '..#', '.#.', '#..', '###'],
  '3': ['##.', '..#', '.#.', '..#', '##.'],
  A: ['.##.', '#..#', '####', '#..#', '#..#'],
  B: ['###.', '#..#', '###.', '#..#', '###.'],
  C: ['.##', '#..', '#..', '#..', '.##'],
  D: ['###.', '#..#', '#..#', '#..#', '###.'],
  E: ['###', '#..', '##.', '#..', '###'],
  F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.###', '#...', '#.##', '#..#', '.###'],
  H: ['#..#', '#..#', '####', '#..#', '#..#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  L: ['#.', '#.', '#.', '#.', '##'],
  N: ['#..#', '##.#', '#.##', '#..#', '#..#'],
  O: ['.##.', '#..#', '#..#', '#..#', '.##.'],
  R: ['###.', '#..#', '###.', '#.#.', '#..#'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
  X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  '▸': ['#..', '##.', '###', '##.', '#..'],
  '▲': ['..#..', '.###.', '#####', '.....', '.....'],
  '▼': ['.....', '.....', '#####', '.###.', '..#..'],
};

/** The D of DEG, whose place is one dot narrower than those of the other signs. */
const narrowD = ['##.', '#.#', '#.#', '#.#', '##.'];

/** The dots of a sign: rows, then columns. The letters of a word are one dot apart. */
export function drawSign(label: string): Dots {
  const word = Array.from(label, (letter) => {
    const rows = label === 'DEG' && letter === 'D' ? narrowD : letters[letter];
    if (!rows) {
      throw new Error(`There is no sign ${letter}.`);
    }

    return rows;
  });
  return Array.from({ length: letterHeight }, (_, row) =>
    Array.from(word.map((rows) => rows[row]!).join('.'), (sign) => sign === '#'));
}
