import { type Box, type Point, polygon } from './drawing';

/**
 * The segments of one place of the LCD, as SegmentCharacter.cs of Calcseum (cfx400-look.md, Display), with ends cut at an
 * angle. The usual names: a at the top, b and c on the right, d at the bottom, e and f on the left, g in the middle. A place
 * of 14 segments splits g into a left half g and a right half h, and adds i above and l below in the middle, and the
 * diagonals j (upper left), k (upper right), m (lower left), and n (lower right): own choice, so that the letters of the
 * days and the modes can be read.
 */
export type SegmentCharacter = Readonly<Record<string, string>>;

const gap = 0.5;

export function createCharacter({ x, y, width, height }: Box, stroke: number, hasFourteen = false): SegmentCharacter {
  const [left, center, right] = [x + stroke / 2, x + width / 2, x + width - stroke / 2];
  const [top, middle, bottom] = [y + stroke / 2, y + height / 2, y + height - stroke / 2];
  const sides = {
    a: across(left, right, top, stroke),
    b: upright(right, top, middle, stroke),
    c: upright(right, middle, bottom, stroke),
    d: across(left, right, bottom, stroke),
    e: upright(left, middle, bottom, stroke),
    f: upright(left, top, middle, stroke),
  };
  if (!hasFourteen) {
    return { ...sides, g: across(left, right, middle, stroke) };
  }

  const thin = stroke * 0.8;
  const [inLeft, inRight] = [left + stroke, right - stroke];
  const [inTop, inBottom] = [top + stroke, bottom - stroke];
  const [nearLeft, nearRight] = [center - stroke, center + stroke];
  const [aboveMiddle, belowMiddle] = [middle - stroke, middle + stroke];
  return {
    ...sides,
    g: across(left, center, middle, stroke),
    h: across(center, right, middle, stroke),
    i: upright(center, top, middle, stroke),
    l: upright(center, middle, bottom, stroke),
    j: diagonal({ x: inLeft, y: inTop }, { x: nearLeft, y: aboveMiddle }, thin),
    k: diagonal({ x: inRight, y: inTop }, { x: nearRight, y: aboveMiddle }, thin),
    m: diagonal({ x: inLeft, y: inBottom }, { x: nearLeft, y: belowMiddle }, thin),
    n: diagonal({ x: inRight, y: inBottom }, { x: nearRight, y: belowMiddle }, thin),
  };
}

/** The segments of 7 places (cfx400-behaviour.md: the hex digits `A b C d E F`). */
const sevenSegments: Partial<Record<string, string>> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abdeg',
  '3': 'abcdg',
  '4': 'bcfg',
  '5': 'acdfg',
  '6': 'acdefg',
  '7': 'abcf', // With f, as on the MG-880 of Casio: own choice.
  '8': 'abcdefg',
  '9': 'abcdfg',
  A: 'abcefg',
  b: 'cdefg',
  C: 'adef',
  d: 'bcdeg',
  E: 'adefg',
  F: 'aefg',
};

/** The segments of 14 places: the days, the modes, and the digits of `C1` and `C2`. */
const fourteenSegments: Partial<Record<string, string>> = {
  A: 'abcefgh',
  C: 'adef',
  E: 'adefg',
  F: 'aefg',
  H: 'bcefgh',
  L: 'def',
  M: 'bcefjk',
  O: 'abcdef',
  R: 'abefghn',
  S: 'acdfgh',
  T: 'ail',
  U: 'bcdef',
  W: 'bcefmn',
  '1': 'bc',
  '2': 'abdegh',
};

export function findLitSegments(character: string, hasFourteen = false): string {
  const segments = (hasFourteen ? fourteenSegments : sevenSegments)[character];
  if (segments === undefined) {
    throw new Error(`The display cannot show ${JSON.stringify(character)}.`);
  }

  return segments;
}

/** A horizontal segment between the middles of the uprights, or a minus sign alone. */
export function across(left: number, right: number, y: number, stroke: number): string {
  const [half, start, end] = [stroke / 2, left + gap, right - gap];
  return polygon(
    { x: start, y }, { x: start + half, y: y - half }, { x: end - half, y: y - half }, { x: end, y },
    { x: end - half, y: y + half }, { x: start + half, y: y + half },
  );
}

function upright(x: number, top: number, bottom: number, stroke: number): string {
  const [half, start, end] = [stroke / 2, top + gap, bottom - gap];
  return polygon(
    { x, y: start }, { x: x + half, y: start + half }, { x: x + half, y: end - half }, { x, y: end },
    { x: x - half, y: end - half }, { x: x - half, y: start + half },
  );
}

function diagonal(from: Point, to: Point, width: number): string {
  const half = width / 2;
  return polygon(
    { x: from.x - half, y: from.y }, { x: from.x + half, y: from.y }, { x: to.x + half, y: to.y }, { x: to.x - half, y: to.y },
  );
}
