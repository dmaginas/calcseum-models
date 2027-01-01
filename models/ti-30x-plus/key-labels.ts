import { colors } from './colors';
import { type Box, centerBox, polygon } from './drawing';
import type { Ti30xKey } from './key';
import type { KeyPlace } from './key-places';
import {
  arrow, bar, box, dot, italic, type Label, type LabelPart, light, line, pointer, regular, semibold, shape, textIn,
} from './label-part';

/** The labels on the keys (ti30x-look.md, On the keys). */

const operationStroke = 4.5;
const boxStroke = 3.2;
const digitHeight = 42;
const digitWidth = 26;

/** The digits and the small formulas are a little bolder than the fonts. */
const digitStroke = 1.2;
const formulaStroke = 0.5;

const label = (color: string, ...parts: LabelPart[]): Label => ({ color, parts });

const white = (...parts: LabelPart[]): Label => label(colors.label, ...parts);

const area = (left: number, right: number, top: number, bottom: number): Box =>
  ({ x: left, y: top, width: right - left, height: bottom - top });

const word = (letters: string, left: number, right: number, top: number, bottom: number): LabelPart =>
  textIn(letters, semibold, area(left, right, top, bottom));

const formula = (letters: string, left: number, right: number, top: number, bottom: number): LabelPart =>
  ({ ...textIn(letters, italic, area(left, right, top, bottom)), stroke: formulaStroke });

/** The empty box of a template. */
const field = (left: number, top: number): LabelPart => box({ x: left, y: top, width: 14, height: 14 }, boxStroke);

/** The raised −1 behind the lower of the two functions. */
const inverse = (right: number): LabelPart[] =>
  [bar(right - 13.5, right - 8, 1032, 2.6), word('1', right - 6.5, right, 1025, 1037)];

/** A line of the sign ≈. */
const wave = (middle: number): LabelPart => shape(
  `M 660,${middle + 2.5} C 665,${middle - 5} 669,${middle - 2} 673,${middle} S 681,${middle + 5} 686,${middle - 2.5}`, 4, false,
);

const byKey: Partial<Record<Ti30xKey, Label>> = {
  Second: label(colors.labelOfSecond, textIn('2nd', regular, area(124, 172, 713, 737))),
  Mode: white(word('mode', 239, 313, 712, 736)),
  Delete: white(word('delete', 361, 440, 712, 736)),
  Logarithm: white(word('ln log', 116, 183, 812, 842)),
  Math: white(word('math', 242, 307, 812, 836)),
  Data: white(word('data', 373, 428, 812, 836)),

  Left: label(colors.triangle, pointer(517.5, 504.5, 775, 20)),
  Right: label(colors.triangle, pointer(662.5, 675.5, 775, 20)),
  Up: label(colors.triangle, shape(polygon({ x: 590, y: 714.5 }, { x: 600, y: 727.5 }, { x: 580, y: 727.5 }))),
  Down: label(colors.triangle, shape(polygon({ x: 590, y: 834.5 }, { x: 580, y: 821.5 }, { x: 600, y: 821.5 }))),

  PowerOfE: white(word('e', 111, 124, 917, 934), field(125, 903), word('10', 145, 172, 913.5, 934), field(175, 903)),
  Exponent: white(word('EE', 260, 291, 912.5, 935)),
  Probability: white(
    { ...textIn('!', regular, area(370, 374, 910, 938)), stroke: formulaStroke }, word('nCr', 382, 426, 898, 920),
    word('nPr', 382, 426, 925, 947),
  ),
  Table: white(word('table', 494, 558, 911, 936)),
  Clear: white(word('clear', 621, 682, 911, 936)),

  Pi: white(formula('π', 125, 152, 1012, 1034), formula('e', 157, 169, 1002, 1016), formula('i', 154, 164, 1021, 1044)),
  Sine: white(word('sin', 252, 290, 999.5, 1020.5), word('sin', 252, 290, 1028, 1049), ...inverse(304)),
  Cosine: white(word('cos', 379, 419, 1002, 1020.5), word('cos', 379, 419, 1030.5, 1049), ...inverse(437)),
  Tangent: white(word('tan', 503, 544, 999.5, 1020.5), word('tan', 503, 544, 1028, 1049), ...inverse(560)),
  Divide: white(bar(635, 668, 1026.5, operationStroke), dot(651.5, 1013.5, 7), dot(651.5, 1039.5, 7)),

  Power: white(formula('x', 128, 152, 1115.5, 1137), field(155, 1104)),
  Fraction: white(field(267, 1104), bar(263, 285, 1125, boxStroke), field(267, 1132)),
  OpenParenthesis: white(word('(', 398, 404, 1110, 1140)),
  CloseParenthesis: white(word(')', 523, 530, 1110, 1140)),
  Multiply: white(
    line(operationStroke, { x: 639, y: 1115 }, { x: 664, y: 1140 }),
    line(operationStroke, { x: 664, y: 1115 }, { x: 639, y: 1140 }),
  ),

  Square: white(formula('x', 128, 152, 1215.5, 1237), formula('2', 156, 169, 1203, 1219)),
  Subtract: white(bar(635, 668, 1228.5, operationStroke)),
  Variable: white(
    formula('x', 109, 133, 1317, 1338), formula('yzt', 135, 175, 1305, 1326), formula('abcd', 132.5, 189, 1325, 1347),
  ),
  Add: white(bar(635, 668, 1329.5, operationStroke), line(operationStroke, { x: 651.5, y: 1313 }, { x: 651.5, y: 1346 })),
  Store: white(word('sto', 117, 155, 1418, 1438), arrow(160, 183, 1428.5, 14, 4.5)),
  Toggle: white(pointer(632, 615, 1428, 17), pointer(636, 653, 1428, 17), wave(1422.5), wave(1433.5)),
  On: white(word('on', 134, 167, 1519.5, 1538)),
  Enter: white(word('enter', 618, 684, 1517, 1538.5)),
  DecimalPoint: label(colors.labelOnWhiteKey, dot(401, 1578, 11)),
  Negative: label(
    colors.labelOnWhiteKey, textIn('(', regular, area(502, 509.5, 1550, 1581)), bar(515, 537, 1565.5, 3.2),
    textIn(')', regular, area(542.5, 550, 1550, 1581)),
  ),
};

/** The 1 of the font has a foot, that of the original has none. */
function createOne({ x, y, width, height }: Box): LabelPart {
  const [right, bottom] = [x + width, y + height];
  return shape(polygon(
    { x: right - 3, y }, { x: right, y }, { x: right, y: bottom }, { x: right - 4, y: bottom }, { x: right - 4, y: y + 5 },
    { x: x + 1.5, y: y + 10.5 }, { x, y: y + 7 },
  ));
}

function createDigit(place: KeyPlace): Label {
  if (place.key === 'Digit1') {
    return label(colors.labelOnWhiteKey, createOne(centerBox(place.area, 14, digitHeight)));
  }

  const edges = centerBox(place.area, digitWidth, digitHeight);
  const digit = { ...textIn(place.label, light, edges), stroke: digitStroke };
  return place.key === 'Digit7'
    ? label(colors.labelOnWhiteKey, digit, bar(edges.x + 2, edges.x + edges.width, edges.y + digitHeight * 0.47, 3.2))
    : label(colors.labelOnWhiteKey, digit);
}

export const findKeyLabel = (place: KeyPlace): Label => byKey[place.key] ?? createDigit(place);
