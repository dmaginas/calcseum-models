import { type Label, type LetterStyle, sans, text, turn } from './label-part';
import { colors } from './colors';

/** The words of the front. CASIO and JAPAN N are not drawn (decided 2026-12-28). */
export const frontWords =
  ['Calcseum', 'CFX-400', 'SCIENTIFIC CALCULATOR', 'C/ADJ', 'MODE/AC', 'LIGHT/F1', 'F2/INV'] as const;

const bold: LetterStyle = { font: sans, stroke: 1 };
const wide: LetterStyle = { font: sans, stroke: 0.5, spacing: 0.15 };
const small: LetterStyle = { font: sans, stroke: 0.4, spacing: 0.08 };

/** Turned clockwise around the centre x 46, the tops of the letters point to the right. */
const down = (word: string, top: number, bottom: number) => turn(text(word, small, top, bottom, -(46 - 3.5), 7), true);

/** Turned anticlockwise around the centre x 298. */
const up = (word: string, top: number, bottom: number) => turn(text(word, small, -bottom, -top, 298 + 3.5, 7), false);

/**
 * cfx400-look.md, Front labels: "Calcseum" in the place of the logo; the button names turned beside the buttons. The widths
 * of the strokes are our own choice. In the order of `frontWords`.
 */
export const frontLabels: readonly Label[] = [
  { color: colors.light, parts: [text(frontWords[0], bold, 79, 135, 34, 9)] },
  { color: colors.modelName, parts: [text(frontWords[1], bold, 192, 267, 35, 9)] },
  { color: colors.description, parts: [text(frontWords[2], wide, 85, 262, 168, 9)] },
  { color: colors.light, parts: [down(frontWords[3], 49, 80)] },
  { color: colors.light, parts: [down(frontWords[4], 96, 143)] },
  { color: colors.light, parts: [up(frontWords[5], 49, 95)] },
  { color: colors.light, parts: [up(frontWords[6], 105, 149)] },
];
