import { type Box, type Point } from './drawing';
import {
  arrow, bar, corners, type Label, type LabelPart, type LetterStyle, line, root, sans, serif, shape, text, textIn,
} from './label-part';

/**
 * The labels of the front and beside the keys (hp48gx-look.md, Front and Beside the keys), as FrontLabels.cs of
 * Calcseum, with its names and numbers.
 */

const capitalHeight = 18;
const letterHeight = 17.5;

/** Tinos has only an italic here; the Greek letters of the original stand upright. */
const upright = -0.29;

const bold: LetterStyle = { font: sans, stroke: 1.5, spacing: 0.02 };
const bracket: LetterStyle = { font: sans, stroke: 1.1 };
const formula: LetterStyle = { font: serif, stroke: 1.2 };
const greek: LetterStyle = { font: serif, stroke: 1.2, slant: upright };

const silver = '#E6EAEB';
const cream = '#E2D7CB';
const white = '#D8CEC2';
const purple = '#C0B3DD';
const turquoise = '#8FD5D7';

const box = (x: number, y: number, width: number, height: number): Box => ({ x, y, width, height });
const point = (x: number, y: number): Point => ({ x, y });

const letter = (letters: string, left: number, right: number, baseline: number): Label =>
  ({ color: white, parts: [text(letters, bold, left, right, baseline, letterHeight)] });

const word = (letters: string, left: number, right: number, baseline: number, height = capitalHeight): LabelPart =>
  text(letters, bold, left, right, baseline, height);

const sign = (letters: string, left: number, right: number, top: number, bottom: number): LabelPart =>
  textIn(letters, bracket, box(left, top, right - left, bottom - top));

const curve = (path: string, thickness: number): LabelPart => shape(path, thickness, false, true);

/** One half of « or »: it opens on the side of `open`. */
function angle(open: number, tip: number): LabelPart {
  const side = Math.sign(tip - open);
  return corners(
    point(open, 1473), point(tip, 1478), point(tip, 1481), point(open, 1486), point(open, 1482.3),
    point(tip - side * 4.5, 1479.5), point(open, 1476.7),
  );
}

/** "Calcseum" stands in place of the logo and of the name of the manufacturer; the picture above 128K RAM is left out. */
const names: Label[] = [
  { color: silver, parts: [textIn('Calcseum', { font: sans, stroke: 1 }, box(87, 66, 192, 31))] },
  { color: silver, parts: [textIn('48GX', { font: sans, stroke: 1.9, spacing: 0.04, slant: 0.22 }, box(301, 69.5, 79, 28))] },
  { color: cream, parts: [textIn('128K RAM', { font: sans, stroke: 1.3, spacing: 0.04, slant: 0.22 }, box(635, 124, 98, 17.5))] },
];

const whiteLabels: Label[] = [
  letter('A', 165.5, 177.5, 749.5), letter('B', 283.5, 294, 749.5), letter('C', 401.5, 412, 749.5),
  letter('D', 519, 530, 749.5), letter('E', 636, 645, 749.5), letter('F', 752.5, 762, 749.5),
  letter('G', 164.5, 175.5, 874.5), letter('H', 283, 294, 874.5), letter('I', 402, 405, 874.5),
  letter('J', 517.5, 526, 874.5), letter('K', 634, 644.5, 874.5), letter('L', 750.5, 760, 874.5),
  letter('M', 164, 179, 989.5), letter('N', 283, 294, 989.5), letter('O', 400.5, 412, 989.5),
  letter('P', 518, 528.5, 989.5), letter('Q', 634, 646, 989.5), letter('R', 750.5, 762, 989.5),
  letter('S', 165, 175.5, 1104.5), letter('T', 282.5, 293, 1104.5), letter('U', 400.5, 411.5, 1104.5),
  letter('V', 518, 529, 1104.5), letter('W', 634.5, 652, 1104.5), letter('X', 751.5, 762.5, 1104.5),
  letter('Y', 401, 412, 1220.5), letter('Z', 518, 528, 1220.5),
  { color: white, parts: [text('CANCEL', bold, 78, 155, 1701.5, 18.5)] },
];

/** For the left shift key. */
const purpleLabels: Label = {
  color: purple,
  parts: [
    word('RAD', 59.5, 98.5, 796.5), word('PREV', 646.5, 696, 796.5),
    word('UP', 70.5, 94.5, 912), word('DEF', 192.5, 229, 912),
    arrow(289.5, 296, 303.5, 903.3, 14, 5), word('NUM', 305, 347.5, 912),
    word('PICTURE', 428, 512, 912), word('VIEW', 563.5, 610.5, 912), word('SWAP', 676.5, 730.5, 912),
    word('ASIN', 80, 124.5, 1026.5), word('ACOS', 196, 248, 1026.5), word('ATAN', 313.5, 362.5, 1026.5),
    textIn('x', formula, box(426.5, 1010, 18.5, 16.5)), textIn('2', bold, box(446, 998, 8.5, 11.8)),
    word('10', 542, 565, 1026.5, 16.5), textIn('x', formula, box(566, 998, 14.5, 12)),
    textIn('e', formula, box(674, 1010.5, 15, 16.5)), textIn('x', formula, box(687.5, 998, 14.5, 12)),
    word('EQUATION', 82, 181.5, 1142), word('EDIT', 304.5, 347, 1142), word('PURG', 418.5, 472, 1142),
    word('CLEAR', 555, 620, 1142), word('DROP', 678.5, 730, 1142),
    word('USER', 61, 110, 1257.5), sign('(', 654, 661.5, 1235, 1258), sign(')', 689.5, 697.5, 1235, 1258),
    sign('[', 651.5, 660.5, 1349, 1373.5), sign(']', 674, 683, 1349, 1373.5),
    angle(649.5, 637.5), angle(662, 650), angle(671.5, 683.5), angle(684, 696),
    word('CONT', 66.5, 121, 1603), bar(232.5, 249.5, 1590, 1593.7), bar(232.5, 249.5, 1597.3, 1601),
    sign(',', 375.5, 382, 1591.5, 1603.5),
    curve('M 519.2,1588.8 C 519.8,1587.2 521,1586.8 523,1586.8 H 532 C 534,1586.8 535.4,1586.8 536.1,1586.5', 3),
    bar(522.5, 526.3, 1587, 1602), bar(529.3, 533, 1587, 1602),
    sign('{', 646.5, 657.5, 1579, 1603), sign('}', 679, 690.5, 1579, 1603),
  ],
};

/** For the right shift key. */
const turquoiseLabels: Label = {
  color: turquoise,
  parts: [
    word('POLAR', 110, 174, 796.5), word('CHARS', 201.5, 267.5, 796.5), word('MODES', 317, 387, 796.5),
    word('MEMORY', 426.5, 513, 796.5), word('STACK', 556, 617, 796.5), word('MENU', 707, 760, 796.5),
    word('HOME', 107, 163.5, 912), word('RCL', 239.5, 277.5, 912), word('UNDO', 358, 413.5, 912),
    textIn('∂', greek, box(143, 1007, 10.5, 19.5)),
    curve('M 271.8,1009.8 C 270.8,1006.3 267.3,1006.8 266.8,1011 L 265.7,1021 C 265.1,1025.8 261.8,1026.2 260.7,1022.8', 2.6),
    textIn('Σ', greek, box(374.5, 1008.5, 16.5, 18)),
    textIn('x', formula, box(468, 998, 15, 12)), root(box(477, 1005.5, 35, 19.5), 9, 2.3, 5),
    textIn('y', formula, box(488.5, 1011.5, 17, 17)),
    word('LOG', 591.5, 628.5, 1026.5), word('LN', 712, 735, 1026.5),
    word('MATRIX', 197.5, 271, 1142), word('CMD', 356.5, 400.5, 1142), word('ARG', 480.5, 520.5, 1142),
    word('ENTRY', 122, 185.5, 1257.5), word('SOLVE', 232.5, 293, 1257.5), word('PLOT', 381.5, 431, 1257.5),
    word('SYMBOLIC', 497, 599, 1257.5), sign('#', 712, 728.5, 1237.5, 1258.5),
    word('TIME', 239, 286, 1373), word('STAT', 381.5, 430, 1373), word('UNITS', 520, 576.5, 1373),
    bar(702.5, 728.5, 1369.5, 1373.5),
    word('I/O', 248.5, 277.5, 1488), word('LIBRARY', 365, 447, 1488), word('EQ', 515.5, 540, 1488),
    word('LIB', 552, 581, 1488),
    bar(709, 713.2, 1468.5, 1479), bar(715.6, 720, 1468.5, 1479),
    bar(730, 734.3, 1468.5, 1479), bar(736.3, 740.5, 1468.5, 1479),
    word('OFF', 131.5, 168, 1603), arrow(264, 288, 308, 1595.5, 16, 3.2),
    arrow(446.4, 424, 404.5, 1595, 16, 4), bar(444.3, 448, 1584.5, 1597),
    bar(556, 583, 1599.8, 1603), line(3.2, point(558, 1601.4), point(577, 1583.8)),
    curve('M 570.5,1590.5 C 576,1592 578.8,1596 578.8,1601', 3),
    bar(705, 709.5, 1588, 1592.3), bar(705, 709.5, 1596.2, 1600.5),
    bar(728, 732.5, 1588, 1592.3), bar(728, 732.5, 1596.2, 1600.5),
  ],
};

export const frontLabels: readonly Label[] = [...names, ...whiteLabels, purpleLabels, turquoiseLabels];
