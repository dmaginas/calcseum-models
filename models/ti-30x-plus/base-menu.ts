import type { MenuTab } from './data-menu';
import { Texts } from './items';
import { lazy } from './lazy';
import type { MathItem, MathTab } from './math-menu';

/** The menu of 2nd [base n] with its three tabs (section Number bases, p. 52, 53). */

const item = (label: string, text: string): MathItem => ({ label, text, followsAnswer: false, createTemplate: null });

/**
 * On an empty line, ans stands before it (Own choices of story 24: Menu); the menu leaves out the blanks of an operator.
 */
const signItem = (text: string): MathItem => ({ label: text.trim(), text, followsAnswer: true, createTemplate: null });

export const tabs = lazy<readonly MathTab[]>(() => [
  {
    title: 'CONVR',
    items: [
      signItem(Texts.convertToHex), signItem(Texts.convertToBinary), signItem(Texts.convertToDecimal),
      signItem(Texts.convertToOctal),
    ],
  },
  {
    title: 'TYPE',
    items: [
      item('h', Texts.hexSign), item('b', Texts.binarySign), item('d', Texts.decimalSign), item('o', Texts.octalSign),
    ],
  },
  {
    title: 'LOGIC',
    items: [
      signItem(Texts.and), signItem(Texts.or), signItem(Texts.xor), signItem(Texts.xnor),
      item(Texts.not, Texts.not), item(Texts.twosComplement, Texts.twosComplement), signItem(Texts.nand),
    ],
  },
]);

/** The tabs as the screen shows them. */
export const titles = lazy<readonly MenuTab[]>(() =>
  tabs().map((tab) => ({ title: tab.title, labels: tab.items.map(({ label }) => label) })));
