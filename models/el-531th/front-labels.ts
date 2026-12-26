import { type Box, polygon, type Point, roundedRect } from './drawing';
import { keyPlaces } from './key-places';
import {
  arrow, bar, italic, type Label, type LabelPart, line, regular, root, semibold, shape, text, textIn,
} from './label-part';

/** The labels of the front and beside the keys (el531th-look.md, Front and Beside the keys). */

const capitalHeight = 15.7;

/** The small letters of the formulas are larger than those of the other labels. */
const formulaHeight = 13.8;

/** They are also a little bolder than the font. */
const formulaStroke = 0.5;

const orange = '#D58725';
const green = '#6DC99C';
const white = '#D2D1CF';
const fieldColor = '#C07A24';
const fieldLetterColor = '#141414';

const label = (color: string, ...parts: LabelPart[]): Label => ({ color, parts });

const box = (x: number, y: number, width: number, height: number): Box => ({ x, y, width, height });

const capitals = (letters: string, left: number, right: number, baseline: number): LabelPart =>
  text(letters, semibold, left, right, baseline, capitalHeight);

const formula = (letters: string, left: number, right: number, baseline: number, height = formulaHeight): LabelPart =>
  ({ ...text(letters, italic, left, right, baseline, height, 'x'), stroke: formulaStroke });

const letter = (letters: string, left: number, right: number, baseline: number): Label =>
  label(green, capitals(letters, left, right, baseline));

const smallLetter = (letters: string, left: number, right: number, baseline: number, height: number): Label =>
  label(green, text(letters, semibold, left, right, baseline, height, 'x'));

/** A function with a small, raised −1. */
const inverse = (name: string, left: number, right: number): Label =>
  label(orange, capitals(name, left, right - 11.8, 835), text('-1', semibold, right - 10, right, 827.7, 11, '1'));

/** nCr and nPr: the capital in the middle is larger and bolder. */
const combination = (capital: string, left: number): Label => label(
  orange, formula('n', left, left + 14.5, 1230), { ...textIn(capital, italic, box(left + 17, 1212, 17, 18)), stroke: 1 },
  formula('r', left + 36.5, left + 48, 1230),
);

const prime = (left: number): LabelPart => textIn('′', italic, box(left, 1113, 6, 6));

/** The sum sign is not higher than a capital. */
const sum = (left: number, top = 1327.2): LabelPart => textIn('Σ', italic, box(left, top, 17, 16.4));

/** An orange field with an arrow and wide letters; their edges count from its left edge. */
const field = (letters: string, corner: Point, left: number, right: number): Label[] => [
  label(fieldColor, shape(roundedRect({ ...corner, width: 82, height: 21 }, 4))),
  label(
    fieldLetterColor, arrow(corner.x + left - 20.5, corner.x + left - 4, corner.y + 10.5, 10, 3.2),
    { ...text(letters, semibold, corner.x + left, corner.x + right, corner.y + 17, 12.6), stroke: 0.6 },
  ),
];

/** Two brackets that lead from the lower edge of a key to its second name. */
const brackets = (left: number, right: number, top: number, bottom: number, length: number): Label => label(
  white, line(2, { x: left, y: top }, { x: left, y: bottom }, { x: left + length, y: bottom }),
  line(2, { x: right, y: top }, { x: right, y: bottom }, { x: right - length, y: bottom }),
);

/** "Calcseum" stands in place of the logo. */
const names: Label[] = [
  label('#505050', { ...textIn('Calcseum', semibold, box(95.6, 98.6, 158.8, 22.8)), stroke: 1.2 }),
  label('#6C6C6C', text('EL-531TH', regular, 594, 705, 463, 18)),
  label(white, capitals('RESET', 631, 692, 786.5)),
];

/** Found by the text in key-places.ts. */
const byText: Record<string, Label[]> = {
  OFF: [label(orange, text('OFF', semibold, 657, 693, 509, 14.3))],
  CA: [label(orange, capitals('CA', 661, 689, 679))],
  'STAT VAR': [label(white, text('STAT VAR', semibold, 219, 306, 750.6, 15))],
  INS: [label(orange, capitals('INS', 521, 554, 750.6))],

  'arc hyp': [label(orange, capitals('arc hyp', 55, 131, 835))],
  'sin⁻¹': [inverse('sin', 190, 230)],
  'cos⁻¹': [inverse('cos', 304, 349)],
  'tan⁻¹': [inverse('tan', 409, 453)],
  'DRG▶': [
    label(orange, capitals('DRG', 510, 552.5, 835), shape(polygon({ x: 556.5, y: 820 }, { x: 567, y: 827 }, { x: 556.5, y: 834 }))),
  ],
  NOT: [label(white, capitals('NOT', 137, 180, 835))],
  AND: [label(white, capitals('AND', 235, 280, 835))],
  OR: [label(white, capitals('OR', 358, 386, 835))],
  XOR: [label(white, capitals('XOR', 460, 501, 835))],
  XNOR: [label(white, capitals('XNOR', 568, 626, 835))],

  'ˣ√': [label(orange, formula('x', 84, 95, 926.5, 10.5), root(box(96, 915, 26, 15), 1.8))],
  'x⁻¹': [
    label(
      orange, formula('x', 304, 320, 929.8, 14.3), bar(322.5, 331, 916, 1.8), textIn('1', italic, box(332.5, 910.5, 6.5, 11.5)),
    ),
  ],
  '³√': [label(orange, textIn('3', italic, box(414, 915, 8, 12)), root(box(423, 915, 26, 15), 1.8))],
  '10ˣ': [label(orange, text('10', semibold, 524, 544.5, 929.8, 15.3, '1'), formula('x', 546.3, 558, 921.3, 10.5))],
  'eˣ': [label(orange, formula('e', 634, 647, 929.8, 15), formula('x', 647.5, 659, 923, 10.5))],
  A: [letter('A', 152, 166, 929.7)],
  B: [letter('B', 265, 276, 929.7)],
  C: [letter('C', 374, 386, 929.7)],
  D: [letter('D', 482, 496, 929.7)],
  E: [letter('E', 596, 606, 929.7)],
  F: [letter('F', 707, 716, 929.7)],

  '←,→': [
    label(
      orange, arrow(113.5, 91, 1014.2, 10.4, 2.6), textIn(',', semibold, box(122, 1010, 6.7, 11.2)),
      arrow(136.5, 159, 1014.2, 10.4, 2.6),
    ),
  ],
  'd/c': [label(orange, capitals('d/c', 215, 256, 1021.5))],
  '↔DEG': [
    label(
      orange, arrow(324, 307, 1013.8, 10.4, 2.6), arrow(320, 336.5, 1013.8, 10.4, 2.6), capitals('DEG', 341.5, 382, 1021.5),
    ),
  ],
  ',': [label(orange, textIn(',', semibold, box(524.3, 1011, 6.7, 11.2)))],
  'M−': [label(orange, capitals('M', 634, 651, 1021.5), bar(653.3, 665.4, 1013.1, 1.9))],
  X: [letter('X', 483, 496, 1021.5)],
  Y: [letter('Y', 592, 606, 1021.5)],
  M: [letter('M', 699, 716, 1021.5)],

  '(x,y)': [label(white, formula('(x,y)', 541, 589, 1100, 12.2))],
  'DATA CD': [label(white, text('DATA', semibold, 636, 681, 1099.5, 13.5)), label(orange, text('CD', semibold, 690, 714, 1099.5, 13.5))],
  RANDOM: [label(orange, capitals('RANDOM', 80, 154, 1115.3))],
  '→rθ': [
    label(
      orange, arrow(226.3, 246.5, 1109, 9.3, 2.4), formula('r', 250, 261.5, 1115.4),
      textIn('θ', italic, box(261.8, 1101.5, 13, 14.2)),
    ),
  ],
  '→xy': [label(orange, arrow(366.3, 386.5, 1109, 9.3, 2.4), formula('xy', 389, 418, 1115.4))],
  'ȳ': [label(green, formula('y', 177, 193, 1115.4), bar(182, 193, 1096.6, 2.1))],
  sy: [label(green, formula('sy', 308, 333, 1115.4))],
  'σy': [label(green, formula('σy', 443, 473, 1115.4))],
  "x'": [label(orange, formula('x', 512.5, 527.5, 1128), prime(528.7))],
  "y'": [label(orange, formula('y', 628.8, 644.4, 1128), prime(645.7))],
  a: [smallLetter('a', 585, 596, 1128, 13.4)],
  b: [smallLetter('b', 703, 714, 1128, 13.4)],

  'n!': [label(orange, formula('n!', 86, 110, 1230))],
  nCr: [combination('C', 226)],
  nPr: [combination('P', 366)],
  'x̄': [label(green, formula('x', 177, 192, 1230), bar(180.5, 191.7, 1213.3, 2.1))],
  sx: [label(green, formula('sx', 305, 331, 1230))],
  'σx': [label(green, formula('σx', 442, 471, 1230))],
  '▶HEX': field('HEX', { x: 505, y: 1220 }, 27, 73.5),
  '▶BIN': field('BIN', { x: 623, y: 1220 }, 29.5, 70.5),
  c: [smallLetter('c', 591, 603, 1238.7, 14.8)],
  r: [smallLetter('r', 713, 721, 1238.7, 14.8)],

  '%': [label(orange, textIn('%', semibold, box(86, 1327, 26, 17)))],
  'Σxy': [label(green, sum(150), formula('xy', 167.5, 197, 1343.5))],
  'Σy': [label(green, sum(300), formula('y', 316, 332, 1343.5))],
  'Σy²': [label(green, sum(434), formula('y', 449.5, 465, 1343.5), textIn('2', italic, box(465.5, 1325, 8.7, 11.4)))],
  '▶PEN': field('PEN', { x: 513, y: 1334 }, 28, 74.5),
  '▶OCT': field('OCT', { x: 631, y: 1334 }, 25, 76),

  MDF: [label(orange, capitals('MDF', 86, 131, 1457.4))],
  n: [smallLetter('n', 178, 190, 1457.4, 13)],
  'Σx': [label(green, sum(299, 1441), formula('x', 316, 331, 1457.3))],
  'M-CLR': [label(orange, capitals('M-CLR', 361, 427, 1457.4))],
  'Σx²': [label(green, sum(438, 1441), formula('x', 454.5, 469.5, 1457.3), textIn('2', italic, box(469.3, 1439, 8.7, 11.4)))],
  '▶DEC': field('DEC', { x: 513, y: 1448 }, 26, 76),
  ANS: [letter('ANS', 649, 691, 1466.8)],
  NEG: [label(white, capitals('NEG(−)', 387, 451, 1570.4)), brackets(373, 465, 1544, 1563, 10.5)],
  ENT: [label(white, capitals('ENT', 594, 632, 1559.4)), brackets(580, 647, 1533, 1552, 10.5)],
};

function find(name: string): Label[] {
  const labels = byText[name];
  if (!labels) {
    throw new Error(`There is no label ${name}.`);
  }

  return labels;
}

/** All labels; those of the keys in the order of key-places.ts. */
export const frontLabels: readonly Label[] = [
  ...names,
  ...keyPlaces.flatMap(({ second, alpha, below }) => [second, alpha, below]).filter((name) => name !== '').flatMap(find),
];
