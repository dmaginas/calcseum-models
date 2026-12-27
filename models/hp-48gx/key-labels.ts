import { type Box, centerBox, type Point, roundedRect } from './drawing';
import type { Hp48gxKey } from './key';
import {
  arrow, bar, corners, dot, type Label, type LabelPart, type LetterStyle, line, root, sans, serif, shape, text, textIn,
} from './label-part';
import type { KeyPlace } from './key-places';

/** The labels on the keys (hp48gx-look.md, On the keys), as KeyLabels.cs of Calcseum, with its names and numbers. */

const capitalHeight = 22;
const digitHeight = 31;
const arrowStroke = 5.7;

const capital: LetterStyle = { font: sans, stroke: 1.5, spacing: 0.12 };
const digit: LetterStyle = { font: sans, stroke: 1.2 };
const formula: LetterStyle = { font: serif, stroke: 0.9 };

const white = '#DDD6CD';
const menuField = '#E9E1D6';
const purple = '#B5ABD4';
const turquoise = '#8EC7C9';

/** The colour of a cap, which the arrows of the shift keys have too. */
export const capColor = '#3A3A3E';

const box = (x: number, y: number, width: number, height: number): Box => ({ x, y, width, height });
const point = (x: number, y: number): Point => ({ x, y });

const sign = (...parts: LabelPart[]): Label[] => [{ color: white, parts }];

const word = (letters: string, left: number, right: number, baseline: number): Label[] =>
  sign(text(letters, capital, left, right, baseline, capitalHeight));

const number = (letters: string, left: number, right: number, baseline: number): Label[] =>
  sign(text(letters, digit, left, right, baseline, digitHeight, '7'));

/** A coloured field with an arrow in the colour of the key; the stem of the arrow leaves the field at the bottom. */
function shift(color: string, field: Box, tip: Point, upperEnd: Point, lowerEnd: Point, stem: number): Label[] {
  const radius = 5.5;
  const turn = stem - Math.sign(stem - tip.x) * radius;
  const shaft = `M ${tip.x},${tip.y} L ${turn},${tip.y} Q ${stem},${tip.y} ${stem},${tip.y + radius} L ${stem},${field.y + field.height + 0.5}`;
  return [
    { color, parts: [shape(roundedRect(field, 6))] },
    { color: capColor, parts: [shape(shaft, 7, false), { ...line(arrowStroke, upperEnd, tip, lowerEnd), hasRoundEnds: true }] },
  ];
}

const byKey: Partial<Record<Hp48gxKey, Label[]>> = {
  Mth: word('MTH', 88, 144.5, 851),
  Prg: word('PRG', 210, 260, 851),
  Cst: word('CST', 328, 381, 851),
  Var: word('VAR', 446.5, 498.5, 851),
  Up: sign(corners(point(590.5, 823.5), point(604.5, 855), point(575.5, 855))),
  Nxt: word('NXT', 684, 737, 851),

  Tick: sign(corners(point(114, 946), point(118.5, 946), point(117.8, 959.5), point(114.7, 959.5))),
  Sto: word('STO', 210, 260, 967),
  Eval: word('EVAL', 325.5, 383.5, 967),
  Left: sign(corners(point(455.5, 956), point(487.5, 942.5), point(487.5, 970.5))),
  Down: sign(corners(point(578, 941), point(606.5, 941), point(590.5, 973))),
  Right: sign(corners(point(726.5, 955.5), point(693.5, 969.5), point(693.5, 941.5))),

  Sin: word('SIN', 94, 137, 1082),
  Cos: word('COS', 208, 262.5, 1082),
  Tan: word('TAN', 328.5, 377.5, 1082),
  SquareRoot: sign(root(box(451.5, 1059, 41, 23.5), 13, 2.8, 6.5), textIn('x', formula, box(466, 1065, 19, 17.5))),
  Power: sign(textIn('y', formula, box(572, 1061, 19.5, 24)), textIn('x', formula, box(593, 1054.5, 19, 17.5))),
  Reciprocal: sign(
    textIn('1', digit, box(689, 1055, 8.5, 20)), line(4, point(716, 1055.3), point(698.5, 1086.3)),
    textIn('x', formula, box(711, 1069, 19, 17.5)),
  ),

  Enter: sign(text('ENTER', capital, 116, 235.5, 1199.5, 25)),
  ChangeSign: sign(
    bar(328.5, 345.5, 1181.5, 1186), bar(335, 339.5, 1175, 1192.5), line(4.2, point(361.6, 1176.2), point(346, 1198.8)),
    bar(362, 379, 1189.5, 1194),
  ),
  EnterExponent: word('EEX', 448.5, 498.5, 1197),
  Delete: word('DEL', 569, 616.5, 1197),
  Backspace: sign(arrow(724, 711, 692.5, 1186, 25.5, 12.5)),

  Alpha: sign(textIn('α', formula, box(107, 1291.5, 22, 21))),
  Digit7: number('7', 253.5, 275.5, 1317.5),
  Digit8: number('8', 396.5, 420.5, 1317.5),
  Digit9: number('9', 541.5, 564, 1317.5),
  Divide: sign(bar(682.5, 711, 1298, 1305), dot(697, 1290.3, 6.7), dot(697, 1313.2, 6.7)),

  LeftShift: shift(purple, box(88, 1398.5, 58, 39), point(97.3, 1418.3), point(110, 1406), point(110, 1430.6), 132.5),
  Digit4: number('4', 250, 277.5, 1432.5),
  Digit5: number('5', 396.5, 419.5, 1432.5),
  Digit6: number('6', 542.5, 565, 1432.5),
  Multiply: sign(line(5.5, point(684.5, 1406), point(709, 1428.5)), line(5.5, point(709, 1406), point(684.5, 1428.5))),

  RightShift: shift(turquoise, box(87, 1512.5, 59, 40), point(136.7, 1532.7), point(124, 1520.5), point(124, 1544.9), 101.3),
  Digit1: number('1', 257, 268, 1547.5),
  Digit2: number('2', 397, 420.5, 1547.5),
  Digit3: number('3', 541, 564, 1547.5),
  Subtract: sign(bar(682.5, 711, 1527.5, 1534)),

  On: word('ON', 96.5, 135, 1659.5),
  Digit0: number('0', 252, 276, 1663.5),
  Point: sign(dot(409, 1648, 10)),
  Space: word('SPC', 526, 579.5, 1659.5),
  Add: sign(bar(680.5, 711.5, 1644, 1650.5), bar(693, 699.5, 1632, 1663.5)),
};

const menuKeys: readonly Hp48gxKey[] = ['A', 'B', 'C', 'D', 'E', 'F'];

/** The labels of a key in the order in which they are drawn. The menu keys have a light field in the middle of the cap. */
export function findKeyLabels(place: KeyPlace): Label[] {
  return menuKeys.includes(place.key)
    ? [{ color: menuField, parts: [shape(roundedRect(centerBox(place.cap, 60, 30), 5))] }]
    : byKey[place.key]!;
}
