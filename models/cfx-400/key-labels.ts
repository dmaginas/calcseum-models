import { circle, type Point } from './drawing';
import { digitOf } from './key';
import { findCorner, type KeyPlace } from './key-places';
import { arrow, bar, dot, type Label, type LabelPart, type LetterStyle, line, root, type Run, sans, serif, shape, write } from './label-part';
import { colors } from './colors';

/**
 * The labels printed in a key (cfx400-look.md, Keys), as KeyLabels.cs of Calcseum: F1 at the upper left, F2 at the upper
 * right, or one label for both in the middle above; the main label at the lower left and the base-n label at the lower
 * right. The places are measured from the upper left corner of the key; the widths come from the font, narrower where the
 * room is small.
 */
const smallHeight = 7;
const mainHeight = 12;
const upperY = 10;
const lowerY = 26;
const f1X = 22;
const f2X = 52;
const bothX = 36;
const mainX = 24;
const baseNX = 50;

/** Own choice: the room of a small label, so that F1 and F2 do not touch. */
const smallRoom = 26;

/** Wide plain letters, as on the front; the outline makes them a little bolder (own choice). */
const plainStyle: LetterStyle = { font: sans, stroke: 0.35, wide: 1.1 };
const digitStyle: LetterStyle = { font: sans, stroke: 0.6 };
const italicStyle: LetterStyle = { font: serif, stroke: 0.35 };

const plain = (text: string): Run => ({ text, style: plainStyle });
const formula = (text: string): Run => ({ text, style: italicStyle });

/** A small raised piece, as in 10ˣ and x²: own choice. */
const raised = (text: string, style = plainStyle): Run => ({ text, style, size: 0.65, rise: 0.55 });

export type LabelName = 'f1' | 'f2' | 'both' | 'main' | 'base-n';

/** The labels of a key, in the units of cfx400-look.md. The buttons have none. */
export function findKeyLabels(place: KeyPlace): (Label & { name: LabelName })[] {
  const { x, y } = findCorner(place);
  const small = (centerX: number, centerY: number, ...runs: Run[]) =>
    write(x + centerX, y + centerY + smallHeight / 2, smallHeight, smallRoom, ...runs);
  const f1 = (parts: LabelPart[]) => ({ name: 'f1', color: colors.f1Label, parts }) as const;
  const f2 = (parts: LabelPart[]) => ({ name: 'f2', color: colors.f2Label, parts }) as const;
  const f1Text = (...runs: Run[]) => f1(small(f1X, upperY, ...runs));
  const f2Text = (...runs: Run[]) => f2(small(f2X, upperY, ...runs));
  const [left, right] = [{ x: x + f1X, y: y + upperY }, { x: x + f2X, y: y + upperY }];

  const above = (): (Label & { name: LabelName })[] => {
    switch (place.key) {
      case 'Digit7':
        // One label for F1 and F2, printed +/_ with its minus low; in the colour of F1 (own choice).
        return [{ name: 'both', color: colors.f1Label, parts: small(bothX, upperY, plain('+/_')) }];
      case 'Digit8': return [f1Text(plain('1/'), formula('x')), f2Text(formula('x'), plain('!'))];
      case 'Digit9':
        return [f1([root({ x: left.x - 5, y: left.y - 3.5, width: 10, height: 7 }, 4.5, 0.9)]), f2Text(formula('x'), raised('2'))];
      case 'Digit4': return [f1Text(plain('log')), f2Text(plain('10'), raised('x', italicStyle))];
      case 'Digit5': return [f1Text(plain('ln')), f2Text(formula('e'), raised('x', italicStyle))];
      case 'Digit6':
        return [f1Text(formula('x'), raised('y', italicStyle)), f2Text(formula('x'), raised('1/'), raised('y', italicStyle))];
      case 'Digit1': case 'Digit2': case 'Digit3':
        return [f1Text(plain(place.f1)), f2Text(raised('-1'))]; // Only −1, raised.
      case 'Digit0': return [f1(degrees(left)), f2([arrow(right.x + 6, right.x - 2.5, right.x - 6, right.y, 5, 1.2)])];
      case 'Point': return [f1Text(plain('EXP')), f2Text(formula('π'))];
      default: return [f1Text(plain(place.f1)), f2Text(plain(place.f2))];
    }
  };

  const labels = [...above(), { name: 'main', color: colors.mainLabel, parts: findMainLabel(place, { x: x + mainX, y: y + lowerY }) } as const];
  return place.baseN
    ? [...labels, { name: 'base-n', color: colors.baseNLabel, parts: small(baseNX, lowerY, plain(place.baseN)) }]
    : labels;
}

/** The digit, or the sign of the main label, about 10 wide around its place: own choice. */
function findMainLabel({ key, label }: KeyPlace, { x, y }: Point): LabelPart[] {
  const half = 5;
  const thin = 0.8;
  const minus = bar(x - half, x + half, y - thin, y + thin);
  switch (key) {
    case 'Divide': return [minus, dot(x, y - 3.6, 2.2), dot(x, y + 3.6, 2.2)];
    case 'Multiply':
      return [
        line(1.6, { x: x - 3.8, y: y - 3.8 }, { x: x + 3.8, y: y + 3.8 }),
        line(1.6, { x: x + 3.8, y: y - 3.8 }, { x: x - 3.8, y: y + 3.8 }),
      ];
    case 'Subtract': return [minus];
    case 'Add': return [minus, bar(x - thin, x + thin, y - half, y + half)];
    case 'Point': return [dot(x, y + 4.5, 3)];
    case 'Equals': return [bar(x - half, x + half, y - 2.6, y - 1), bar(x - half, x + half, y + 1, y + 2.6)];
    default:
      if (digitOf(key) === undefined) {
        throw new Error(`The button ${key} has no labels.`);
      }

      return write(x, y + mainHeight / 2, mainHeight, smallRoom, { text: label, style: digitStyle });
  }
}

/** The marks ° ′ ″ as a small ring and ticks, 7 high around the centre (cfx400-look.md, Keys). */
function degrees({ x, y }: Point): LabelPart[] {
  const [top, bottom] = [y - 3.5, y - 0.5];
  const tick = (at: number) => line(0.9, { x: x + at, y: top }, { x: x + at - 1, y: bottom });
  return [shape(circle({ x: x - 6.5, y: top + 1.5 }, 1.5), 0.8, false), tick(0.6), tick(4.6), tick(6.6)];
}
