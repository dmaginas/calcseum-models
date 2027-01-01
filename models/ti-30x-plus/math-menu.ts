import type { MenuTab } from './data-menu';
import { AbsoluteTemplate, Row, SeriesTemplate, type Template, Texts } from './items';
import { lazy } from './lazy';

/** The menu of the key math with its four tabs (sections Angles and trigonometry and Menus MATH and NUM). */

export interface MathItem {
  readonly label: string;

  /** The symbol that the item types. */
  readonly text: string;

  /** On an empty line, the item puts `ans` before it (own choice). */
  readonly followsAnswer: boolean;

  /** Creates the empty template that the item types in MATHPRINT in place of the symbol. */
  readonly createTemplate: (() => Template) | null;
}

export interface MathTab {
  readonly title: string;
  readonly items: readonly MathItem[];
}

const signItem = (label: string, text: string): MathItem => ({ label, text, followsAnswer: true, createTemplate: null });

const functionItem = (text: string, createTemplate: (() => Template) | null = null): MathItem =>
  ({ label: text, text, followsAnswer: false, createTemplate });

export const tabs = lazy<readonly MathTab[]>(() => [
  {
    title: 'MATH',
    items: [
      signItem(Texts.convertToMixed, Texts.convertToMixed), functionItem(Texts.leastCommonMultiple),
      functionItem(Texts.greatestCommonDivisor), signItem(Texts.convertToFactors, Texts.convertToFactors),
      functionItem(Texts.sum, () => new SeriesTemplate(false, new Row(), new Row(), new Row())),
      functionItem(Texts.product, () => new SeriesTemplate(true, new Row(), new Row(), new Row())),
    ],
  },
  {
    title: 'NUM',
    items: [
      functionItem(Texts.absolute, () => new AbsoluteTemplate(new Row())), functionItem(Texts.round),
      functionItem(Texts.wholePart), functionItem(Texts.fractionalPart), functionItem(Texts.floor),
      functionItem(Texts.minimum), functionItem(Texts.maximum), functionItem(Texts.modulo),
    ],
  },
  {
    title: 'DMS',
    items: [
      signItem('°', Texts.degree), signItem('′', Texts.minute), signItem('″', Texts.second),
      signItem('r', Texts.radian), signItem('g', Texts.gradian), signItem('▸DMS', Texts.convertToDms),
    ],
  },
  {
    title: 'R◂▸P',
    items: [
      functionItem(Texts.polarToX), functionItem(Texts.polarToY), functionItem(Texts.rectangularToR),
      functionItem(Texts.rectangularToTheta),
    ],
  },
]);

/** The tabs as the screen shows them. */
export const titles = lazy<readonly MenuTab[]>(() =>
  tabs().map((tab) => ({ title: tab.title, labels: tab.items.map((item) => item.label) })));
