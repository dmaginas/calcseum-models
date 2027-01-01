import * as Constants from './constants';
import { DotFont } from './dot-font';
import type { ListChoice } from './list-choice';
import type { Picture } from './picture';
import type { Ti30xScreen } from './screen';
import { fixed, tabMenu, titledMenu } from './screens';
import { pageArrowLeft } from './screens-of-table';
import * as UnitConversions from './unit-conversions';
import { ConversionChoice, type ConversionPage } from './unit-conversions';

/*
 * The screens of 2nd [constants] and 2nd [convert] (section Measures of the constants and conversions of
 * ti30x-behaviour.md).
 */

/** In the menu of the constants: where the sign begins, and the name or the unit. */
export const constantSignLeft = 24;
export const constantLabelLeft = 48;

/** The columns of a page; `K▸°C` stands further right than the others. */
const forwardLeft = 9;
const backLeft = 119;
const backToCelsiusLeft = 128;

/** The menu of the constants, which works as the menu math (p. 55). */
export const constantsMenu = (picture: Picture, tab: number, choice: ListChoice, second: boolean): Ti30xScreen =>
  tabMenu(picture, Constants.tabs(), tab, choice, second, true, Constants.signs());

/** The menu CONVERSIONS, which works as RECALL VAR (p. 56). */
export const conversionsMenu = (picture: Picture, choice: ListChoice, second: boolean): Ti30xScreen =>
  titledMenu(picture, 'CONVERSIONS', UnitConversions.pages().map((page) => page.title), choice, second, true);

/**
 * A page of conversions in the characters of the data editor: the title inverted, then up to four rows with a
 * conversion and the one back, of which the chosen one is inverted (p. 58, 59). ↓ shows that more rows follow (own
 * choice).
 * @returns For tests, `›` stands before the chosen conversion, and a comma between the columns.
 */
export function conversions(
  picture: Picture, page: ConversionPage, choice: ConversionChoice, second: boolean): Ti30xScreen {
  const font = DotFont.editor;
  const drawConversion = (row: number, column: number, top: number): string => {
    const text = page.at(row, column).text;
    const left = column === 0 ? forwardLeft : text === 'K▸°C' ? backToCelsiusLeft : backLeft;
    const width = font.drawText(picture, text, left, top);
    if (row !== choice.row || column !== choice.column) {
      return text;
    }

    // One place more at each side, but not into the place of the arrows (own choice).
    const start = left - font.width;
    picture.invert(start, top, Math.min(left + width + font.width, pageArrowLeft) - start, font.height);
    return `›${text}`;
  };

  picture.invert(0, 0, font.drawText(picture, page.title, 0, 0), font.height);
  font.draw(picture, '↑', pageArrowLeft, 0);
  const texts = [`${page.title} ↑`];
  const end = Math.min(page.pairs.length, choice.top + ConversionChoice.rowsShown);
  for (let row = choice.top; row < end; row++) {
    const top = (1 + row - choice.top) * font.height;
    texts.push(`${drawConversion(row, 0, top)}, ${drawConversion(row, 1, top)}`);
  }

  if (end < page.pairs.length) {
    font.draw(picture, '↓', pageArrowLeft, ConversionChoice.rowsShown * font.height);
    texts[texts.length - 1] += ' ↓';
  }

  return fixed(picture, texts, second);
}
