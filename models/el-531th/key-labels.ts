import { centerBox, polygon, type Box } from './drawing';
import { digitOf, type El531thKey } from './key';
import type { KeyPlace } from './key-places';
import {
  bar, dot, italic, type Label, type LabelPart, line, regular, root, semibold, shape, text, textIn,
} from './label-part';

/** The labels on the keys (el531th-look.md, On the keys). */

const operationStroke = 6;

/** The formulas are a little bolder than the font. */
const formulaStroke = 0.7;

const functionColor = '#D2D1CF';
const digitColor = '#FFFFFF';
const orange = '#D58725';
const green = '#6DC99C';
const onClear = '#FF66AA';
const triangle = '#686868';

const capitals = (letters: string, left: number, right: number, baseline: number, height: number): LabelPart =>
  text(letters, semibold, left, right, baseline, height);

const small = (letters: string, left: number, right: number, baseline: number, height: number): LabelPart =>
  text(letters, semibold, left, right, baseline, height, 'x');

const formula = (letters: string, left: number, right: number, baseline: number, height: number): LabelPart =>
  ({ ...text(letters, italic, left, right, baseline, height, 'x'), stroke: formulaStroke });

const raised = (digit: string, left: number): LabelPart => textIn(digit, italic, { x: left, y: 948, width: 11.5, height: 16 });

const pointer = (...corners: [number, number][]): Label =>
  ({ color: triangle, parts: [shape(polygon(...corners.map(([x, y]) => ({ x, y }))))] });

const label = (color: string, ...parts: LabelPart[]): Label => ({ color, parts });

const box = (x: number, y: number, width: number, height: number): Box => ({ x, y, width, height });

const byKey: Partial<Record<El531thKey, Label>> = {
  Home: label(functionColor, capitals('HOME', 89, 161, 547, 20)),
  OnClear: label(
    onClear, capitals('ON', 641, 675, 547, 17.5), textIn('/', semibold, box(679, 525, 12, 24)),
    capitals('C', 692.5, 708, 548, 22.5),
  ),
  SecondFunction: label(orange, capitals('2nd F', 95, 155, 716.5, 19)),
  Mode: label(functionColor, capitals('MODE', 639, 711, 717, 20.3)),
  Alpha: label(green, capitals('ALPHA', 227, 298, 788, 19)),
  SetUp: label(functionColor, capitals('SET UP', 364, 436, 788.7, 20.3)),
  Delete: label(functionColor, capitals('DEL', 513, 562, 788.7, 20.3)),

  Up: pointer([401, 554], [410, 564], [392, 564]),
  Down: pointer([401, 690], [392, 680], [410, 680]),
  Left: pointer([170, 622], [180, 614], [180, 630]),
  Right: pointer([632, 622], [622, 630], [622, 614]),

  Hyperbolic: label(functionColor, capitals('hyp', 100, 150, 877, 21.5)),
  Sine: label(functionColor, capitals('sin', 214, 256, 878, 21.5)),
  Cosine: label(functionColor, capitals('cos', 321, 369, 878, 21.5)),
  Tangent: label(functionColor, capitals('tan', 431, 479, 878, 21.5)),
  Pi: label(
    functionColor, shape('M 554,866 Q 556,861.7 561,861.7 H 578', 3.4, false),
    shape('M 563.5,862 Q 562.5,872 557,879', 3.4, false), shape('M 572,862 L 570,874 Q 569.5,878.5 576,878.2', 3.4, false),
  ),
  AngularUnit: label(functionColor, capitals('DRG', 648, 702, 880, 20)),

  Power: label(functionColor, formula('y', 107, 129.5, 971.5, 20), formula('x', 129, 145, 960.3, 14.5)),
  SquareRoot: label(functionColor, root(box(218, 952, 34, 20), 3)),
  Square: label(functionColor, formula('x', 327, 350.3, 972, 20.7), raised('2', 350.6)),
  Cube: label(functionColor, formula('x', 436, 459.3, 972, 20.7), raised('3', 459.6)),
  Logarithm: label(functionColor, text('log', semibold, 545, 585, 969.5, 22.5, 'l')),
  NaturalLogarithm: label(functionColor, text('ln', semibold, 664, 686, 972.8, 22.5, 'l')),

  Exponent: label(
    functionColor, { ...textIn('E', semibold, box(100.2, 1040.2, 16.6, 19.6)), stroke: 2.4 },
    formula('xp', 120, 151, 1060.8, 14.6),
  ),
  Fraction: label(
    functionColor, small('a', 208, 226, 1064, 20.7), text('b', semibold, 231, 244, 1059.5, 19.3, 'b'),
    line(2.4, { x: 242.5, y: 1065 }, { x: 254.5, y: 1043.5 }), small('c', 251, 262, 1066.8, 14),
  ),
  Sexagesimal: label(functionColor, capitals('D°M′S', 315, 375, 1063.7, 20.3)),
  Recall: label(green, capitals('RCL', 432, 478, 1063.7, 20.3)),
  Store: label(green, capitals('STO', 540, 590, 1063.7, 20.3)),
  MemoryAdd: label(green, capitals('M+', 655, 695, 1063.7, 20.3)),

  OpenParenthesis: label(digitColor, textIn('(', semibold, box(548, 1143, 13, 41))),
  CloseParenthesis: label(digitColor, textIn(')', semibold, box(665, 1143, 13, 41))),
  Multiply: label(
    digitColor, line(operationStroke, { x: 538, y: 1262 }, { x: 571, y: 1293 }),
    line(operationStroke, { x: 571, y: 1262 }, { x: 538, y: 1293 }),
  ),
  Divide: label(digitColor, bar(651, 693, 1277.5, operationStroke), dot(672, 1263, 10), dot(672, 1292, 10)),
  Add: label(digitColor, bar(533, 575, 1391, operationStroke), line(operationStroke, { x: 554, y: 1370 }, { x: 554, y: 1412 })),
  Subtract: label(digitColor, bar(651, 693, 1391, operationStroke)),
  Equals: label(digitColor, bar(592, 634, 1496, operationStroke), bar(592, 634, 1513, operationStroke)),
  DecimalPoint: label(digitColor, dot(279, 1505, 16)),
  ChangeSign: label(
    digitColor, bar(381, 412, 1498.5, 4.5), line(4.5, { x: 396.5, y: 1483 }, { x: 396.5, y: 1514 }),
    line(4.5, { x: 405, y: 1527 }, { x: 432.5, y: 1488 }), bar(426, 457, 1518, 4.5),
  ),
};

/** The 1 of the font has a foot, that of the original has none. */
function createOne({ x, y, width, height }: Box): LabelPart {
  const [right, bottom] = [x + width, y + height];
  return shape(polygon(
    { x: right - 4.5, y }, { x: right, y }, { x: right, y: bottom }, { x: right - 5.5, y: bottom },
    { x: right - 5.5, y: y + 6.5 }, { x: x + 1.2, y: y + 11 }, { x, y: y + 6.5 },
  ));
}

function createDigit(place: KeyPlace): Label {
  const isOne = place.key === 'Digit1';
  const area = centerBox(place.area, isOne ? 16 : 33, 50);
  return label(digitColor, isOne ? createOne(area) : textIn(place.label, regular, area));
}

/** The label of a key; RESET has none on it. */
export function findKeyLabel(place: KeyPlace): Label | undefined {
  if (digitOf(place.key) !== undefined) {
    return createDigit(place);
  }

  return place.key === 'Reset' ? undefined : byKey[place.key];
}
