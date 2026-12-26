import { DisplaySigns, type DisplaySign, type El531thDisplay, numberMarks, numberPlaces } from './display';
import { columns, findDots, rows } from './dot-matrix';
import { ellipse, type Point, polygon, roundedRect } from './drawing';
import { arrow, type LabelPart, line, semibold, shape, text, textIn, transform } from './label-part';

/**
 * The LCD (el531th-look.md, Display): signs at the top, the equation in 12 places of dots, and the number in 11 places
 * of slanted segments with a small exponent or the sign of a number base. Unlit parts are invisible. The places count
 * from the upper left corner of the LCD.
 */

export const lit = '#0A0C0A';

// The upper line: the left edge of the first dot in the lowest row, and the distances from place to place.
const firstPlaceX = 43;
const placeDistance = 44.87;
const dotTop = 35;
const columnDistance = 7.28;
const rowDistance = 8.6;
const rowShift = 0.45;
const dotSize = { width: 7.2, height: 8.1 };
const characterWidth = (columns - 1) * columnDistance + dotSize.width;
const characterBottom = 94.7;

const triangleTop = 95;
const triangleBottom = 99;
const triangleWidth = 16;
const rectangleDistance = 3;
const cursorWidth = 2.5;

// The lower line: the middle of its digits.
const lastDigitX = 518;
const digitDistance = 49.83;
const digitMiddle = 151.5;
const markDistance = 27.5;

// A digit from its middle, before it is slanted: its outer edges, the thickness of a segment, and half of the horizontal
// gap between two of them.
const halfHeight = 42.5;
const halfWidth = 17;
const thickness = 10.5;
const halfGap = 0.9;

const exponentScale = 39.5 / (2 * halfHeight);
const lastExponentX = 605;
const exponentDistance = 25.5;
const exponentMiddle = 127.25;
const baseSignMiddle = 175;

/** For the marks of a time. */
const markWidth = 3;

/** The digits lean to the right by 6°. */
const slant = Math.tan((6 * Math.PI) / 180);

const sign = (letters: string, left: number, right: number): LabelPart => text(letters, semibold, left, right, 29, 13);

/** Light letters in a dark field. */
function cutOut(field: string, letters: LabelPart): LabelPart {
  return { d: `${field} ${letters.d}`, stroke: 0, isFilled: true, isEvenOdd: true };
}

/** The G of DEG is also the first letter of GRAD, as in the drawing of the manual. */
const signs: [DisplaySign, LabelPart[]][] = [
  ['SecondFunction', [sign('2ndF', 74, 116)]],
  ['Hyperbolic', [sign('HYP', 130, 164)]],
  ['Alpha', [sign('ALPHA', 165.5, 225)]],
  ['Fix', [sign('FIX', 239, 266)]],
  ['Sci', [sign('SCI', 268, 296)]],
  ['Eng', [sign('ENG', 299, 334)]],
  ['Deg', [sign('DE', 348, 370), sign('G', 372, 384)]],
  ['Rad', [sign('RAD', 386, 423)]],
  ['Grad', [sign('G', 372, 384), sign('RAD', 386, 423)]],
  [
    'Statistics',
    [cutOut(roundedRect({ x: 535, y: 12, width: 53, height: 18 }), text('STAT', semibold, 539, 584, 27.5, 13))],
  ],
  ['Memory', [text('M', semibold, 599, 617, 30, 18)]],
  ['MoreLeft', [arrow(36, 10, 43.5, 15, 5)]],
  ['MoreRight', [arrow(590, 616, 43.5, 15, 5)]],
  ['MoreAbove', [shape(polygon({ x: 23, y: 59 }, { x: 36, y: 69 }, { x: 10, y: 69 }))]],
  ['MoreBelow', [shape(polygon({ x: 23, y: 87 }, { x: 10, y: 77 }, { x: 36, y: 77 }))]],
];

const powerOfTen = textIn('×10', semibold, { x: 549, y: 156, width: 35, height: 20 });

/** They stand at the right of the number, because a base needs no exponent. */
const baseSigns: [DisplaySign, string][] = [['Binary', 'b'], ['Pental', 'P'], ['Octal', 'o'], ['Hexadecimal', 'H']];

/** The high stroke, drawn as a comma around its middle. */
const highStroke =
  'M -3.5,-3.2 C -3.5,-5.3 -2,-6.5 0,-6.5 C 2.3,-6.5 3.5,-4.8 3.5,-2.6 C 3.5,1.8 1.2,5.2 -2.6,6.5 L -3.4,5 ' +
  'C -1.7,3.9 -0.8,2.3 -0.6,0.3 C -2.4,0.2 -3.5,-1.3 -3.5,-3.2 Z';

/** The segments a to f clockwise from the top, and g in the middle. Their ends are cut at an angle. */
const segments = createSegments();

function createSegments(): Record<string, Point[]> {
  const innerX = halfWidth - thickness;
  const innerY = halfHeight - thickness;
  const half = thickness / 2;
  const tipX = halfWidth - half;

  // The upper bar and the upper left segment; the others are their mirror images.
  const bar: [number, number][] = [
    [-halfWidth + halfGap, -halfHeight], [halfWidth - halfGap, -halfHeight], [innerX - halfGap, -innerY],
    [-innerX + halfGap, -innerY],
  ];
  const side: [number, number][] = [
    [-halfWidth, -halfHeight + halfGap], [-innerX, -innerY + halfGap], [-innerX, -half - halfGap], [-tipX, -halfGap],
    [-halfWidth, -halfGap],
  ];
  const middle: [number, number][] = [
    [-tipX + halfGap, 0], [-innerX + halfGap, -half], [innerX - halfGap, -half], [tipX - halfGap, 0],
    [innerX - halfGap, half], [-innerX + halfGap, half],
  ];
  const create = (corners: [number, number][], directionX: number, directionY: number) =>
    corners.map(([x, y]) => [x * directionX, y * directionY] as const).map(([x, y]) => ({ x: x - y * slant, y }));
  return {
    a: create(bar, 1, 1),
    b: create(side, -1, 1),
    c: create(side, -1, -1),
    d: create(bar, 1, -1),
    e: create(side, 1, -1),
    f: create(side, 1, 1),
    g: create(middle, 1, 1),
  };
}

const litSegments: Partial<Record<string, string>> = {
  '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abcf',
  '8': 'abcdefg', '9': 'abcdfg', A: 'abcefg', b: 'cdefg', C: 'adef', d: 'bcdeg', E: 'adefg', F: 'aefg', H: 'bcefg',
  P: 'abefg', o: 'cdeg', '-': 'g', r: 'eg', ' ': '',
};

/** Everything that is lit, in the colour `lit`. */
export function drawDisplay(content: El531thDisplay): LabelPart[] {
  const parts = signs.filter(([name]) => (content.signs & DisplaySigns[name]) !== 0).flatMap(([, sign]) => sign);
  const dots = Array.from(content.equation).flatMap((character, place) =>
    findDots(character).map(({ column, row }) => roundedRect({ ...findDot(place, column, row), ...dotSize })));
  if (dots.length > 0) {
    parts.push(shape(dots.join(' ')));
  }

  if (content.cursorPlace !== null) {
    parts.push(drawCursor(content.cursorPlace, content.cursorForm));
  }

  parts.push(...drawNumber(content.number));
  if (content.exponent.length > 0) {
    parts.push(...drawExponent(content.exponent));
  }

  for (const [name, character] of baseSigns) {
    if ((content.signs & DisplaySigns[name]) !== 0) {
      parts.push(drawDigit(character, { x: lastExponentX, y: baseSignMiddle }, exponentScale));
    }
  }

  return parts.filter(({ d }) => d !== '');
}

/** The upper left corner of a dot. Each row stands a little further left than the one above. */
const findDot = (place: number, column: number, row: number): Point => ({
  x: firstPlaceX + place * placeDistance + column * columnDistance + (rows - 1 - row) * rowShift,
  y: dotTop + row * rowDistance,
});

/** The triangle points to one place from below, the rectangle surrounds it. */
function drawCursor(place: number, form: El531thDisplay['cursorForm']): LabelPart {
  const upperLeft = findDot(place, 0, 0);
  const lowerLeft = findDot(place, 0, rows - 1).x;
  if (form === 'Overwrite') {
    const top = upperLeft.y - rectangleDistance;
    const bottom = characterBottom + rectangleDistance;
    return shape(
      polygon(
        { x: upperLeft.x - rectangleDistance, y: top }, { x: upperLeft.x + characterWidth + rectangleDistance, y: top },
        { x: lowerLeft + characterWidth + rectangleDistance, y: bottom }, { x: lowerLeft - rectangleDistance, y: bottom },
      ),
      cursorWidth,
      false,
    );
  }

  const middle = lowerLeft + characterWidth / 2;
  return shape(polygon(
    { x: middle, y: triangleTop }, { x: middle + triangleWidth / 2, y: triangleBottom },
    { x: middle - triangleWidth / 2, y: triangleBottom },
  ));
}

const findMiddle = (place: number) => lastDigitX - (numberPlaces - 1 - place) * digitDistance;

/** The number ends at the last place. The marks stand behind their digit. */
function drawNumber(number: string): LabelPart[] {
  const characters = Array.from(number);
  let place = numberPlaces - characters.filter((character) => !numberMarks.includes(character)).length;
  const parts: LabelPart[] = [];
  for (const character of characters) {
    if (numberMarks.includes(character)) {
      parts.push(...drawMark(character, findMiddle(place - 1)));
      continue;
    }

    if (place === 0 && character === '-') {
      parts.push(shape(roundedRect({ x: 10, y: 146, width: 27, height: 8 }))); // The sign before 10 digits
    } else {
      parts.push(drawDigit(character, { x: findMiddle(place), y: digitMiddle }, 1));
    }

    place++;
  }

  return parts;
}

/**
 * Draws a character without a place of its own between two digits. The marks of a time are longer than the high
 * stroke, so that a time does not look like a number.
 * @param digit The middle of the digit before it.
 */
function drawMark(mark: string, digit: number): LabelPart[] {
  const x = digit + markDistance;
  const stroke = (distance: number) =>
    line(markWidth, { x: x + distance + 1.5, y: 101 }, { x: x + distance - 1.5, y: 123 });
  switch (mark) {
    case '.':
      return [shape(roundedRect({ x: digit + 21.5 - 3.5, y: 189, width: 7, height: 10 }))];
    case "'":
      return [shape(transform(highStroke, 1, x, 1, 107.5))];
    case '°':
      return [shape(ellipse({ x, y: 107 }, 4.5, 5), markWidth, false)];
    case '′':
      return [stroke(0)];
    case '"':
      return [stroke(-3.5), stroke(3.5)];
    default:
      return [];
  }
}

function drawExponent(exponent: string): LabelPart[] {
  const parts = Array.from(exponent, (character, i) =>
    character === '-'
      ? shape(roundedRect({ x: 551, y: 124, width: 12, height: 5 }))
      : drawDigit(
        character, { x: lastExponentX - (exponent.length - 1 - i) * exponentDistance, y: exponentMiddle }, exponentScale,
      ));
  return [...parts, powerOfTen];
}

function drawDigit(character: string, middle: Point, scale: number): LabelPart {
  const lit = litSegments[character];
  if (lit === undefined) {
    throw new Error(`The display cannot show the character ${JSON.stringify(character)}.`);
  }

  const paths = Array.from(lit, (name) =>
    polygon(...segments[name]!.map(({ x, y }) => ({ x: middle.x + x * scale, y: middle.y + y * scale }))));
  return shape(paths.join(' '));
}
