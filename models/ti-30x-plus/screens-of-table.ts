import * as CellFormat from './cell-format';
import { DotFont } from './dot-font';
import type { Entry } from './entry';
import { FunctionTable } from './function-table';
import { Functions } from './functions';
import { EntrySymbol, Texts } from './items';
import { Layout } from './layout';
import type { ListChoice } from './list-choice';
import type { NumberFormat } from './number-format';
import { Picture } from './picture';
import { lineHeight, plainSigns, screenHeight, type Ti30xCursor, type Ti30xScreen } from './screen';
import {
  cellWidth, cursorOf, drawCentred, drawColumnLines, drawCutSign, drawEditLine, drawEditValue, drawNarrow,
  drawSetupItem, editLineTop, fixed, inTestForm, narrowWidth, secondListLine, thirdListLine, titledMenu,
} from './screens';
import type { ChoiceRow } from './setup-pages';

/*
 * The screens of the function table (sections Function table and Measures of the function table), those of the
 * expression evaluation, and those of the stored operation, whose page works as the pages of the functions (section
 * Stored operation).
 */

/** The places of the pages f(x)=, g(x)=, op=, and Expr=: ↑ and ↓ stand at the right of the 15 that a line can use. */
const functionLineWidth = 180;
export const pageArrowLeft = 184;
const pageUpTop = -1;
const pageDownTop = 54;

/** Auto and `x = ?` in TABLE SETUP: the text of Auto begins a column behind its highlight. */
const autoLeft = 1;
const autoWidth = 35;
const askLeft = 65;

/** The heads of the columns, the first row below them, and the highlight of an x, which ends before the line. */
const headLefts = [25, 80, 141] as const;
const tableRowsTop = 12;
const xCellWidth = 60;

/** The menu FUNCTION TABLE, which works as RECALL VAR (p. 49, 51). */
export const tableMenu = (picture: Picture, choice: ListChoice, second: boolean): Ti30xScreen => titledMenu(
  picture, 'FUNCTION TABLE', ['Add/Edit Func', EntrySymbol.ofFunction(0), EntrySymbol.ofFunction(1)], choice, second);

/**
 * The page of f(x) or g(x), with ↑ and ↓.
 * @param isClassic CLASSIC is set.
 */
function functionPage(
  picture: Picture, index: number, text: Entry, second: boolean, cursorFull: boolean, multiTap: boolean,
  isClassic: boolean): Ti30xScreen {
  const name = `${Functions.nameOf(index)}=`;
  DotFont.editor.draw(picture, '↑', pageArrowLeft, pageUpTop);
  return textPage(picture, name, text, [`${name}${text.top.toText()} ↑↓`], second, cursorFull, multiTap, isClassic);
}

export { functionPage as function };

/**
 * The page of the stored operation, with ↓ alone; while it is empty, its two last lines say what to do (p. 44).
 * @param isClassic CLASSIC is set.
 */
export function operation(
  picture: Picture, text: Entry, second: boolean, cursorFull: boolean, multiTap: boolean,
  isClassic: boolean): Ti30xScreen {
  const name = 'op=';
  let lines = [`${name}${text.top.toText()} ↓`];
  if (text.isEmpty) {
    const hint = ['Enter operation.', 'Set op:[enter]'] as const;
    for (const [i, line] of hint.entries()) {
      DotFont.large.drawText(picture, line, 0, (i + 2) * lineHeight);
    }

    lines = [name, '', hint[0], `${hint[1]} ↓`];
  }

  return textPage(picture, name, text, lines, second, cursorFull, multiTap, isClassic);
}

/**
 * The page `Expr=` with ↓ alone, and while it is empty, the hint in its third line; or the question of a variable with
 * ↑ and ↓ (p. 54, 55).
 * @param variable The variable that is asked for; null for the page.
 * @param isClassic CLASSIC is set.
 */
export function expression(
  picture: Picture, variable: string | null, text: Entry, second: boolean, cursorFull: boolean, multiTap: boolean,
  isClassic: boolean): Ti30xScreen {
  if (variable !== null) {
    const question = `${variable}=`;
    DotFont.editor.draw(picture, '↑', pageArrowLeft, pageUpTop);
    return textPage(
      picture, question, text, [`${question}${text.top.toText()} ↑ ↓`], second, cursorFull, multiTap, isClassic);
  }

  const name = 'Expr=';
  let lines = [`${name}${text.top.toText()} ↓`];
  if (text.isEmpty) {
    const hint = 'Enter Expression';
    DotFont.large.drawText(picture, hint, 0, 2 * lineHeight);
    lines = [name, '', `${hint} ↓`];
  }

  return textPage(picture, name, text, lines, second, cursorFull, multiTap, isClassic);
}

/** The message after an operation was stored; half a line stays free below its first line (p. 44). */
export function operationSet(picture: Picture, second: boolean): Ti30xScreen {
  const lines = [
    { text: 'Operation set!', top: 0 }, { text: '[2nd][op] pastes', top: 24 }, { text: 'to Home Screen.', top: 40 }];
  for (const { text, top } of lines) {
    drawCentred(picture, text, top);
  }

  return fixed(picture, lines.map((line) => line.text), second);
}

/**
 * A page with a name and its text in the characters of an entry, in textbook form if it was typed so. While the text
 * goes on at the right, ▸ stands in the last place (p. 40); the line moves so that the cursor stays before it, and a
 * text that is higher than the screen moves up (own choice).
 * @param lines The text form of the page.
 * @param isClassic CLASSIC is set.
 */
function textPage(
  picture: Picture, name: string, text: Entry, lines: readonly string[], second: boolean, cursorFull: boolean,
  multiTap: boolean, isClassic: boolean): Ti30xScreen {
  const font = DotFont.large;
  const layout = new Layout(text.row, text.place, text.isInserting, isClassic);
  const box = Layout.join(Layout.text(name, font), layout.row(text.top, font));

  // Where the cursor stands before anything has moved.
  box.drawAt(Picture.none, 0, box.up);
  const measured = layout.cursorArea!;
  const end = measured.left + measured.width;
  const width = Math.max(box.width, end);
  let scroll = Math.max(0, end - (functionLineWidth - font.width));
  const isCut = width - scroll > functionLineWidth;
  if (!isCut) {
    scroll = Math.max(0, width - functionLineWidth);
  }

  const part = new Picture(functionLineWidth, screenHeight);
  const middle = box.up - Math.max(0, measured.top + measured.height - screenHeight);
  box.drawAt(part, -scroll, middle);
  if (isCut) {
    drawCutSign(part, 0, part.height, middle, font);
  }

  picture.draw(part, 0, 0);
  DotFont.editor.draw(picture, '↓', pageArrowLeft, pageDownTop);
  return {
    ...plainSigns,
    dots: picture.dots,
    lines,
    cursor: cursorOf(layout),
    second,
    moreAbove: false,
    moreBelow: false,
    cursorFull,
    multiTap,
  };
}

/**
 * The table: the heads of its columns, three rows with the highlighted cell inverted, and below the line across that
 * cell with its value or the x that is being typed (p. 50 to 52).
 * @param editLine The x with its cursor while it is typed; else null.
 */
export function table(
  picture: Picture, values: FunctionTable, format: NumberFormat, editLine: Entry | null, second: boolean,
  cursorFull: boolean, multiTap: boolean): Ti30xScreen {
  const font = DotFont.editor;
  const names: string[] = [Texts.runningVariable, ...values.columns.map((index) => Functions.nameOf(index))];
  const lefts = [0, secondListLine + 1, thirdListLine + 1] as const;
  for (const [column, name] of names.entries()) {
    font.drawText(picture, name, headLefts[column]!, 0);
  }

  // With one function, its values are followed by the empty third column.
  const texts = [names.join('|') + (names.length < lefts.length ? '|' : '')];
  for (let line = 0; line < FunctionTable.rowsShown; line++) {
    const place = values.top + line;
    const top = tableRowsTop + (line * font.height);
    const isEmpty = values.isEmpty(place);
    const cells = lefts.map(() => '');
    for (let column = 0; column < names.length; column++) {
      const row = values.at(place);
      const result = column === 0 ? row.x : isEmpty ? null : row.values[column - 1]!;
      const cell = result !== null ? CellFormat.of(result, format) : column > 0 && !isEmpty ? 'Error' : '';
      const isHighlighted = place === values.row && column === values.column;
      drawNarrow(picture, cell, lefts[column]!, top);
      if (isHighlighted) {
        picture.invert(lefts[column]!, top, column === 0 ? xCellWidth : cellWidth, font.height);
      }

      cells[column] = `${isHighlighted ? '›' : ''}${inTestForm(cell)}`;
    }

    texts.push(cells.join('|'));
  }

  drawColumnLines(picture);
  const name = `${names[values.column]!}=`;
  let cursor: Ti30xCursor | null = null;
  if (editLine !== null) {
    cursor = drawEditLine(picture, editLine, Layout.text(name, font), name, texts);
  } else if (values.column > 0 && !values.isEmpty(values.row) && values.value === null) {
    font.drawText(picture, `${name}Error`, 0, editLineTop);
    texts.push(`${name}Error`);
  } else {
    drawEditValue(picture, values.value, format, Layout.text(name, font), name, texts);
  }

  return {
    ...plainSigns, dots: picture.dots, lines: texts, cursor, second, moreAbove: false, moreBelow: false, cursorFull,
    multiTap,
  };
}

/**
 * The row of TABLE SETUP with Auto and `x = ?`, without a label.
 * @param chosen The chosen item; null if the row is not chosen.
 */
export function drawTableModes(picture: Picture, choice: ChoiceRow, chosen: number | null, top: number): string {
  const [auto, ask] = [choice.items[0]!, choice.items[1]!];
  return [
    drawSetupItem(picture, auto, autoLeft, 0, autoWidth, top, choice.setItem === 0, chosen === 0),
    drawSetupItem(picture, ask, askLeft, askLeft, narrowWidth(ask), top, choice.setItem === 1, chosen === 1),
  ].join(' ');
}
