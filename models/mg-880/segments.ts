/**
 * The segments a to f clockwise from the top, and g in the middle, around the centre of an upright digit that is 27.4 wide
 * and 61 high (mg880-look.md, Display). The ends are cut at an angle, and g only fills the space between the uprights.
 */
const segments: Record<string, string> = {
  a: 'M -12.7,-30.5 H 12.7 L 5.7,-23.5 H -5.7 Z',
  b: 'M 13.7,-29.5 V -0.8 H 8.5 L 6.7,-3.4 V -22.5 Z',
  c: 'M 13.7,29.5 V 0.8 H 8.5 L 6.7,3.4 V 22.5 Z',
  d: 'M -12.7,30.5 H 12.7 L 5.7,23.5 H -5.7 Z',
  e: 'M -13.7,29.5 V 0.8 H -8.5 L -6.7,3.4 V 22.5 Z',
  f: 'M -13.7,-29.5 V -0.8 H -8.5 L -6.7,-3.4 V -22.5 Z',
  g: 'M -7.4,0 L -5.2,-3.5 H 5.2 L 7.4,0 L 5.2,3.5 H -5.2 Z',
};

const litSegments: Partial<Record<string, string>> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abged',
  '3': 'abgcd',
  '4': 'fgbc',
  '5': 'afgcd',
  '6': 'afgedc',
  '7': 'abcf',
  '8': 'abcdefg',
  '9': 'abcdfg',
  E: 'adefg', // An error.
  n: 'ceg',
  '≡': 'agd', // Three lives.
  '=': 'gd', // Two lives: the middle and the lower bar (video B).
  '-': 'g', // One life, the line in a score, and the minus sign.
  ' ': '',
};

/** The digits lean to the right by 8°: what is higher stands further to the right. For `transform` in SVG. */
export const slant = -Math.tan((8 * Math.PI) / 180);

/** The path of an upright character other than the decimal point, from the centre of its position. */
export function createCharacter(character: string): string {
  const lit = litSegments[character];
  if (lit === undefined) {
    throw new Error(`The display cannot show ${JSON.stringify(character)}.`);
  }

  return Array.from(lit, (segment) => segments[segment]).join(' ');
}

/** What a position shows. A decimal point stands in the position of the digit before it. */
export interface Position {
  character: string;
  hasPoint: boolean;
}

export function splitPositions(text: string): Position[] {
  return Array.from(text.matchAll(/([^.])(\.?)/g), ([, character, point]) => ({ character: character!, hasPoint: point !== '' }));
}
