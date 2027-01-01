import { AbsoluteTemplate, Row, type Template, Texts } from './items';
import { lazy } from './lazy';
import type { MathItem } from './math-menu';

/** The menu of 2nd [complex] with its eight items (section Complex numbers, p. 60). */

const item = (
  label: string, text: string, followsAnswer = false, createTemplate: (() => Template) | null = null): MathItem =>
  ({ label, text, followsAnswer, createTemplate });

export const items = lazy<readonly MathItem[]>(() => [
  item('∠', Texts.angle),
  item('polar angle', Texts.angleOf),
  item('magnitude', Texts.absolute, false, () => new AbsoluteTemplate(new Row())),

  // On an empty line, ans stands before them (Own choices of story 5: Menu).
  item(Texts.convertToPolar, Texts.convertToPolar, true),
  item(Texts.convertToRectangular, Texts.convertToRectangular, true),
  item('conjugate', Texts.conjugateOf),
  item('real', Texts.realOf),
  item('imaginary', Texts.imaginaryOf),
]);

export const labels = lazy<readonly string[]>(() => items().map(({ label }) => label));
