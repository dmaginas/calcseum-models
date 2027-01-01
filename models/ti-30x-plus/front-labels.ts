import { colors } from './colors';
import { type Box, center, ellipse } from './drawing';
import { type KeyPlace, keyPlaces } from './key-places';
import {
  bar, bold, box, type Label, type LabelPart, light, line, pointer, regular, semibold, shape, text, textIn,
} from './label-part';

/** The labels of the front and above the keys (ti30x-look.md, Front and Above the keys). */

const capitalHeight = 15;
const signStroke = 2.8;
const smallStroke = 1.8;

const area = (x: number, y: number, width: number, height: number): Box => ({ x, y, width, height });

/** "Calcseum" stands in place of the logo and the name of the manufacturer. */
const names: Label = {
  color: colors.label,
  parts: [
    textIn('TI-30X', bold, area(243, 251, 193, 47.5)),
    { ...textIn('Plus', light, area(455.5, 249.5, 99, 49)), stroke: 1.2 },
    textIn('MathPrint', regular, area(329, 317, 145, 26)),
    textIn('Calcseum', semibold, area(337, 1628, 126, 22)),
  ],
};

/** The words: their width, measured in photo F, and their baseline. They stand centred above their keys. */
const words: Partial<Record<string, { width: number; baseline: number }>> = {
  quit: { width: 41, baseline: 680 },
  insert: { width: 57, baseline: 680 },
  'stat-reg/distr': { width: 132, baseline: 782 },
  random: { width: 78, baseline: 880.5 },
  'expr-eval': { width: 93, baseline: 880.5 },
  complex: { width: 87, baseline: 980 },
  '%': { width: 23, baseline: 980.5 },
  constants: { width: 98, baseline: 1082.5 },
  op: { width: 27, baseline: 1082.5 },
  'set op': { width: 61, baseline: 1082.5 },
  convert: { width: 76, baseline: 1184 },
  'base n': { width: 64, baseline: 1184 },
  'clear var': { width: 85, baseline: 1284 },
  D: { width: 13.5, baseline: 1295 },
  E: { width: 11, baseline: 1295 },
  F: { width: 10.5, baseline: 1295 },
  recall: { width: 52, baseline: 1385 },
  A: { width: 15.5, baseline: 1405 },
  B: { width: 12.5, baseline: 1405 },
  C: { width: 13.5, baseline: 1405 },
  off: { width: 27, baseline: 1485 },
  reset: { width: 48, baseline: 1516 },
  answer: { width: 74, baseline: 1516 },
};

/** The sign of the contrast: a circle whose right half is filled. */
const contrast = (x: number, y: number): LabelPart[] =>
  [shape(ellipse({ x, y }, 8.9, 8.9), 2.2, false), shape(`M ${x},${y - 10} A 10,10 0 0 1 ${x},${y + 10} Z`)];

const signs: Partial<Record<string, LabelPart[]>> = {
  'ⁿ√': [
    box(area(130.5, 1066, 11, 11), 2.2),
    line(signStroke, { x: 135, y: 1078.5 }, { x: 140.5, y: 1085 }, { x: 149.5, y: 1071 }, { x: 168, y: 1071 }),
  ],
  '1/□': [
    textIn('1', semibold, area(272.9, 1066, 4.5, 8.5)), bar(269.5, 281, 1076, smallStroke), box(area(270.2, 1077.5, 10, 9.5), 2),
  ],
  '√': [line(signStroke, { x: 134.5, y: 1177.5 }, { x: 140.5, y: 1185.5 }, { x: 149.5, y: 1169.5 }, { x: 168, y: 1169.5 })],
  'U □/□': [
    box(area(258.5, 1167.5, 16, 19), 2.6), box(area(280, 1167, 10, 9), 2), bar(279, 291, 1177.5, smallStroke),
    box(area(280, 1179, 10, 9), 2),
  ],
  '◂◐': [pointer(634, 621, 1177.5, 13), ...contrast(649, 1177.5)],
  '◑▸': [...contrast(649, 1277), pointer(667, 680, 1277, 13)],
  'f◂▸d': [
    text('f', semibold, 623, 631, 1385, capitalHeight), pointer(646, 634, 1377, 12), pointer(651, 663, 1377, 12),
    text('d', semibold, 668, 681.5, 1385, capitalHeight),
  ],
  ',': [textIn(',', semibold, area(398.3, 1502, 6.5, 13.5))],
};

function findParts(place: KeyPlace): LabelPart[] {
  const word = words[place.second];
  if (word) {
    const left = center(place.area).x - word.width / 2;
    return [text(place.second, semibold, left, left + word.width, word.baseline, capitalHeight)];
  }

  const sign = signs[place.second];
  if (!sign) {
    throw new Error(`There is no label ${place.second}.`);
  }

  return sign;
}

/** All labels: first the names, then those of the keys in the order of key-places.ts. */
export const frontLabels: readonly Label[] = [
  names,
  ...keyPlaces.filter(({ second }) => second !== '').map((place) => ({ color: colors.labelAboveKey, parts: findParts(place) })),
];
