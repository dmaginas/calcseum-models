import * as CellFormat from './cell-format';
import * as ClassicForm from './classic-form';
import * as ComplexMenu from './complex-menu';
import { DataEditor } from './data-editor';
import type { MenuTab } from './data-menu';
import { DistributionSetup } from './distribution-setup';
import { DotFont } from './dot-font';
import type { Entry } from './entry';
import { EntrySymbol, FractionTemplate, isText, MixedTemplate, PowerTemplate, RootTemplate, Row, Texts } from './items';
import { type Area, type Box, type CursorForm, Layout } from './layout';
import { type ListChoice, menuItems } from './list-choice';
import { ListOperation } from './list-operation';
import * as ModeMenu from './mode-menu';
import type { ModeSettings } from './mode-menu';
import { NumberFormat } from './number-format';
import { Picture } from './picture';
import { lineHeight, plainSigns, screenHeight, screenWidth, type Ti30xCursor, type Ti30xScreen } from './screen';
import { constantLabelLeft, constantSignLeft } from './screens-of-conversions';
import { drawTableModes } from './screens-of-table';
import { ActionRow, ChoiceRow, FieldRow, NextPageRow, type SetupPages } from './setup-pages';
import * as StatFormat from './stat-format';
import type { StatSetup } from './stat-setup';
import type { Statistics } from './statistics';
import { TableSetup } from './table-setup';
import type { HistoryPair } from './ti30x-calculator';
import type { Ti30xError } from './ti30x-error';
import type { Ti30xResult } from './ti30x-result';

/*
 * Draws the screens: the home screen with the history, the data editor, an error, the menus RESET, RECALL VAR, CLEAR
 * VAR, RANDOM, MODE, math, those of the data editor and of the statistics, the setup screen, StatVars, the pages of OPS
 * and of DISTR, and MEMORY CLEARED. The function table has a file of its own, with the page of the stored operation,
 * and so do the constants and conversions. The calculator adds the signs of the modes.
 */

/** A menu shows its title and three items (D2, p. 12). */
export { menuItems };

/** The digit keys 1 to 9 take an item by its number; the later items have none (p. 40). */
const largestItemNumber = 9;

/** The MODE menu has characters of the small font in wider places, as p. 4 shows (own choice). */
const modePlaceWidth = 8;
const modePlaceHeight = 12;
const modeItemSpace = 6;

/** In a place: a set item is inverted from the top to here, and the line of the chosen one stands below. */
const modeInvertedHeight = 9;
const modeLineRow = 10;

/** A result stands beside its entry if two places stay free between them (p. 42, section Room for a result). */
const resultSpace = 24;

/** The free place between the counter of 2nd [op] and the result (section Measures of the stored operation). */
const counterSpace = 12;

/**
 * The upright lines beside L2 and L3 and the line across above the edit line (section Measures of the data editor).
 */
export const secondListLine = 63;
export const thirdListLine = 128;
const listLinesHeight = 50;
export const editLineTop = 52;

/** The columns that the highlight of a value covers, and those of the point in a cell. */
export const cellWidth = 62;
const narrowPointWidth = 4;

/** The columns of a blank in a page of OPS or of DISTR (sections Measures of the list formulas and of OPS). */
const narrowBlankWidth = 5;

/**
 * The inverted column of a formula begins one column behind the edge of its list; the lock with the space behind it,
 * and a parenthesis in the inverted name of a cell (section Measures of the list formulas).
 */
const formulaColumnWidth = 61;
const lockWidth = 11;
const nameParenthesisWidth = 6;

/**
 * The setup screen of the statistics (section Measures of the setup screen): its rows, its labels, and its items of two
 * characters.
 */
const setupRowStep = 13;
const setupVariableLeft = 10;
const setupLabelLeft = 20;
const setupItemsLeft = 72;
const setupItemStep = 24;
const setupItemLength = 2;

/** The setup screen of a regression (section Measures of the regression setup screen). */
const setupLongLabelLeft = 2;
const setupColonLeft = 52;
const setupEquationLeft = 2;
const setupSecondFunctionLeft = 134;

/**
 * The pages of OPS, with the rows of the setup screen (section Measures of OPS): the first list on them, the fields of
 * a sequence with their colons, and the sum.
 */
const fillListsLeft = 82;
const choiceLabelGap = 4;
const listsLeft = 77;
const fieldColonLeft = 67;
const fieldLeft = 72;
const fieldEnd = 184;
const totalLeft = 91;
const totalEllipsisLeft = 183;

/** Where No and the eight variables of STORE begin. */
const storeLefts = [52, 76, 92, 106, 120, 135, 149, 164, 178] as const;

/**
 * The pages of DISTR (section Measures of the distributions): the narrow characters of a title, which make its measured
 * width, the labels of the lists with the first list, and where SINGLE, LIST, and ALL begin.
 */
const titleIWidth = 7;
const titleLWidth = 6;
const sourceLabelLeft = 17;
const targetLabelLeft = 1;
const distributionListsLeft = 70;
const rangeLefts = [23, 79, 119] as const;

/** A line of the home screen or an edit line. */
interface Line {
  readonly height: number;
  readonly text: string;

  /** The columns that are inverted, if the line holds the marked entry or result. */
  readonly marked: Area | null;
  readonly draw: (picture: Picture, top: number) => void;
}

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);

/**
 * The history and the entry, from the top; the oldest content moves out at the top, also by a part of a line (p. 8,
 * 13). Directly after 2nd [op], no empty line stands below its result (p. 45). In the history, the marked entry or
 * result is shown inverted and kept in view (own choice).
 * @param hasHiddenPairs clear on an empty line hid older pairs, which ▲ still reaches.
 * @param marked The marked pair, counted from the first one shown, and whether its entry is marked.
 * @param isClassic CLASSIC is set: the entry line is one of Classic. Each pair knows this for itself.
 */
export function home(
  picture: Picture, pairs: readonly HistoryPair[], hasHiddenPairs: boolean, entry: Entry,
  marked: { readonly pair: number; readonly isEntry: boolean } | null, second: boolean, cursorFull: boolean,
  multiTap: boolean, isClassic: boolean): Ti30xScreen {
  const lines: Line[] = [];
  for (const [i, pair] of pairs.entries()) {
    addPair(lines, pair, marked !== null && marked.pair === i ? marked.isEntry : null);
  }

  const layout = marked === null
    ? new Layout(entry.row, entry.place, entry.isInserting, isClassic)
    : new Layout(null, 0, false, isClassic);
  const isAfterCount = (pairs[pairs.length - 1]?.count ?? null) !== null;
  if (!entry.isEmpty || marked !== null || !isAfterCount) {
    lines.push(entryLine(layout, layout.row(entry.top, DotFont.large), entry.top.toText(), DotFont.large));
  }

  const total = sum(lines.map((line) => line.height));
  let scroll = Math.max(0, total - screenHeight);
  let top = 0;
  for (const line of lines) {
    if (line.marked !== null && top < scroll) {
      scroll = top;
    }

    top += line.height;
  }

  top = -scroll;
  const texts: string[] = [];
  for (const line of lines) {
    line.draw(picture, top);
    if (line.marked !== null) {
      picture.invert(line.marked.left, top, line.marked.width, line.height);
    }

    if (top < screenHeight && top + line.height > 0) {
      texts.push(line.text);
    }

    top += line.height;
  }

  return {
    ...plainSigns,
    dots: picture.dots,
    lines: texts,
    cursor: marked === null ? cursorOf(layout) : null,
    second,
    moreAbove: scroll > 0 || hasHiddenPairs,
    moreBelow: scroll + screenHeight < total,
    cursorFull,
    multiTap,
  };
}

/** A message of one line stands in line 3, a longer one begins in line 2. */
function messageOf(error: Ti30xError): readonly string[] {
  switch (error) {
    case 'Area': return ['', 'Enter 0≤area≤1', ''];
    case 'Argument': return ['', 'Argument', ''];
    case 'Bounds': return ['Bounds:', 'Enter', 'LOWER≤UPPER'];
    case 'Break': return ['', 'Break', ''];
    case 'ChangeMode': return ['Change mode', 'to DEC.', ''];
    case 'Deviation': return ['', 'Enter sigma>0', ''];
    case 'DimensionMismatch': return ['Dimension', 'mismatch', ''];
    case 'DivisionByZero': return ['Division', 'by 0', ''];
    case 'Domain': return ['', 'Domain', ''];
    case 'ExpressionTooLong': return ['Expression', 'is too long', ''];
    case 'Formula': return ['', 'Formula', ''];
    case 'Frequency': return ['Frequency:', 'Enter FREQ≥0', ''];
    case 'InputMustBeReal': return ['Input', 'must be Real', ''];
    case 'InvalidDataType': return ['Invalid', 'data type', ''];
    case 'InvalidFunction': return ['Invalid', 'function', ''];
    case 'ListDimension': return ['List Dimension', ListOperation.listLengths, ''];
    case 'Mean': return ['Mean:', 'Enter mu>0', ''];
    case 'MemoryLimit': return ['Memory limit', 'reached', ''];
    case 'NothingCalculated': return ['Calculate', '1-Var,2-Var Stat', 'or a regression.'];
    case 'OperationNotDefined': return ['[2nd][set op]:', 'Operation', 'is not defined.'];
    case 'Overflow': return ['', 'Overflow', ''];
    case 'Probability': return ['Probability:', 'Enter 0≤p≤1', ''];
    case 'Statistics': return ['', 'Statistics', ''];
    case 'StepSize': return ['Step size must', 'not be 0.', ''];
    case 'Trials': return ['TRIALS:', 'Enter 0≤n≤49', ''];
    case 'WholeNumber': return ['Input must be', 'non-negative', 'Integer'];
    default: return ['', 'Syntax', ''];
  }
}

/** The message fills the screen, centred; line 1 is Error, inverted (D9). */
export function error(picture: Picture, kind: Ti30xError, second: boolean): Ti30xScreen {
  const title = 'Error';
  const lines = [title, ...messageOf(kind)];
  for (const [i, line] of lines.entries()) {
    drawCentred(picture, line, i * lineHeight);
  }

  const width = title.length * DotFont.large.width;
  picture.invert(((screenWidth - width) / 2) - 1, 0, width + 2, lineHeight);
  return fixed(picture, lines, second);
}

/** Draws a line of the normal font in the middle of the screen. */
export function drawCentred(picture: Picture, text: string, top: number): void {
  DotFont.large.drawText(picture, text, (screenWidth - (text.length * DotFont.large.width)) / 2, top);
}

/** The menu RESET (D2). */
export const resetMenu = (picture: Picture, choice: number, second: boolean): Ti30xScreen =>
  menu(picture, 'RESET', ['1:No', '2:Yes'], choice, second);

/**
 * A menu at the left; the title and the number of the chosen item are inverted (D2, D31, p. 43). The fourth line is
 * empty.
 * @param choice The chosen item, counted from 0.
 */
export function menu(
  picture: Picture, title: string, items: readonly string[], choice: number, second: boolean): Ti30xScreen {
  const lines = [title, ...items, ''];
  for (const [i, line] of lines.entries()) {
    DotFont.large.drawText(picture, line, 0, i * lineHeight);
  }

  picture.invert(0, 0, title.length * DotFont.large.width, lineHeight);
  invertNumber(picture, 1 + choice);
  return fixed(picture, lines, second);
}

/**
 * RECALL VAR: the title inverted, then three items `n:v=value` (p. 12). The value stands as it is shown, a fraction in
 * one line (D28); one that is too wide is cut off with ▸ at the right, as a long entry of the history, or before its
 * exponent (own choice).
 * @param variables The results of the eight variables.
 */
export function recallMenu(
  picture: Picture, variables: readonly Ti30xResult[], choice: ListChoice, second: boolean): Ti30xScreen {
  const items = variables.map((result, item) => `${Texts.variables[item]!}=${oneLine(result.shown)}`);
  return titledMenu(picture, 'RECALL VAR', items, choice, second);
}

/**
 * COMPLEX: the title inverted, then three of its eight items as in RECALL VAR (Own choices of story 5: Menu).
 * @returns For tests, `›` stands before the chosen item.
 */
export const complexMenu = (picture: Picture, choice: ListChoice, second: boolean): Ti30xScreen =>
  titledMenu(picture, 'COMPLEX', ComplexMenu.labels(), choice, second, true);

/**
 * A menu with one inverted title and three of its items, as RECALL VAR, FUNCTION TABLE, and CONVERSIONS.
 * @param namesChoice For tests, `›` stands before the chosen item.
 */
export function titledMenu(
  picture: Picture, title: string, items: readonly string[], choice: ListChoice, second: boolean,
  namesChoice = false): Ti30xScreen {
  DotFont.large.drawText(picture, title, 0, 0);
  picture.invert(0, 0, title.length * DotFont.large.width, lineHeight);
  return fixed(picture, [title, ...drawItems(picture, items, choice, namesChoice)], second);
}

/**
 * The menu math, that of the data editor, that of the statistics, or that of the constants: the tabs in the first line,
 * the open one inverted, then three items as in RECALL VAR (p. 23, 35).
 * @param tab The open tab, counted from 0.
 * @param namesChoice For tests, `›` stands before the chosen item, as in the menus of the data editor and of the
 * statistics.
 * @param signs The signs before the items of the constants, the same in each tab.
 * @returns For tests, the open tab stands in `[ ]`.
 */
export function tabMenu(
  picture: Picture, tabs: readonly MenuTab[], tab: number, choice: ListChoice, second: boolean, namesChoice = false,
  signs: readonly string[] | null = null): Ti30xScreen {
  const titles: string[] = [];
  let left = 0;
  for (const [i, { title }] of tabs.entries()) {
    const width = DotFont.large.drawText(picture, DotFont.inPlaces(title), left, 0);
    if (i === tab) {
      picture.invert(left, 0, width, lineHeight);
    }

    titles.push(i === tab ? `[${title}]` : title);
    left += width + DotFont.large.width;
  }

  return fixed(
    picture, [titles.join(' '), ...drawItems(picture, tabs[tab]!.labels, choice, namesChoice, signs)], second);
}

/**
 * The setup screen of the statistics in the characters of the data editor: the title inverted, a row for each choice
 * with its set item inverted, and CALC, inverted if it is chosen (section Measures of the setup screen). That of a
 * regression has no title, so its rows begin at the top, and its equation stands beside CALC (section Measures of the
 * regression setup screen). A line under an item shows the chosen place (own choice).
 * @returns For tests, a set item stands in `[ ]`, and `›` before the chosen place.
 */
export function setup(picture: Picture, choices: StatSetup, second: boolean): Ti30xScreen {
  const font = DotFont.editor;
  const texts: string[] = [];
  const title = choices.title;
  if (title !== null) {
    font.drawText(picture, title, 0, 0);
    picture.invert(0, 0, title.length * font.width, font.height);
    texts.push(title);
  }

  font.draw(picture, '↑', screenWidth - font.width, 0);
  const firstTop = texts.length * setupRowStep;
  for (const [i, row] of choices.rows.entries()) {
    const top = firstTop + (i * setupRowStep);
    font.drawText(picture, row.variable, setupVariableLeft, top);
    const name = row.label.replace(/:+$/, '');
    const isLong = setupLabelLeft + (name.length * font.width) > setupColonLeft;
    font.drawText(picture, name, isLong ? setupLongLabelLeft : setupLabelLeft, top);
    font.draw(picture, ':', setupColonLeft, top);
    const labels = [row.variable + row.label];
    for (const [item, label] of row.items.entries()) {
      const { left, start, width } = setupItemPlace(label, item);
      labels.push(drawSetupItem(
        picture, label, left, start, width, top, item === row.setItem, choices.row === i && choices.item === item));
    }

    texts.push(labels.join(' '));
  }

  const calculate = 'CALC';
  const calculateWidth = calculate.length * font.width;
  const calculateTop = screenHeight - font.height;
  font.drawText(picture, calculate, screenWidth - calculateWidth, calculateTop);
  if (choices.isOnCalc) {
    picture.invert(screenWidth - calculateWidth, calculateTop, calculateWidth, font.height);
  }

  let calculateText = choices.isOnCalc ? `›${calculate}` : calculate;
  const equation = choices.equation;
  if (equation !== null) {
    font.drawText(picture, equation, setupEquationLeft, calculateTop);
    calculateText = `${equation} ${calculateText}`;
  }

  texts.push(calculateText);
  texts[0] += ' ↑';
  return fixed(picture, texts, second);
}

/**
 * Where an item of the setup screen begins, and the columns of its highlight. The lists end below each other, so ONE
 * begins further left; its highlight and that of NO begin a column before the text. f(x) and g(x) are inverted up to
 * the last dot of their parenthesis.
 */
function setupItemPlace(label: string, item: number): { left: number; start: number; width: number } {
  const width = label.length * DotFont.editor.width;
  const left = setupItemsLeft + (item * setupItemStep) - (width - (setupItemLength * DotFont.editor.width));
  switch (label) {
    case 'NO':
    case 'ONE':
      return { left, start: left - 1, width: width + 1 };
    case 'f(x)':
      return { left: setupItemsLeft + setupItemStep, start: setupItemsLeft + setupItemStep, width: width - 3 };
    case 'g(x)':
      return { left: setupSecondFunctionLeft, start: setupSecondFunctionLeft, width: width - 3 };
    default:
      return { left, start: left, width };
  }
}

/**
 * An item of a setup screen, of a page of OPS or of DISTR, or of TABLE SETUP, inverted if it is set, with a line under
 * it if it is chosen.
 * @param left Where the text begins.
 * @param start The first column of the highlight and of the line, whose width is given.
 * @returns The item for tests, with `[ ]` and `›`.
 */
export function drawSetupItem(
  picture: Picture, label: string, left: number, start: number, width: number, top: number, isSet: boolean,
  isChosen: boolean): string {
  const font = DotFont.editor;
  drawNarrow(picture, label, left, top);
  let text = label;
  if (isSet) {
    picture.invert(start, top, width, font.height);
    text = `[${text}]`;
  }

  if (isChosen) {
    // In an inverted item, a free row sets the line apart.
    for (let column = start; column < start + width; column++) {
      picture.set(column, top + font.height - 2, false);
    }

    picture.fill(start, top + font.height - 1, width, 1);
    text = `›${text}`;
  }

  return text;
}

/**
 * A page of OPS or of DISTR, or TABLE SETUP, in the characters of the data editor (sections OPS, Distributions, and
 * Function table with their measures): the title inverted, if there is one, then rows of items or fields, and a last
 * line. The line that calculates or stores is inverted if it is chosen. ↓ shows that a page follows.
 * @param editLine The opened field with its cursor; null while no field is opened.
 * @returns For tests, a set item stands in `[ ]`, and `›` before the chosen item, field, or line.
 */
export function page(
  picture: Picture, pages: SetupPages, format: NumberFormat, editLine: Entry | null, second: boolean,
  cursorFull: boolean, multiTap: boolean): Ti30xScreen {
  const font = DotFont.editor;
  const texts: string[] = [];
  let top = 0;
  const title = pages.title;
  if (title !== null) {
    picture.invert(0, 0, drawTitle(picture, title, pages), font.height);
    texts.push(title);
    top += setupRowStep;
  }

  const result = pages.result;
  if (result !== null) {
    const width = drawNarrow(picture, pages.resultName, 0, top);
    texts.push(pages.resultName + (pages instanceof ListOperation
      ? drawTotal(picture, result, format, top)
      : drawValue(picture, result, format, width, top)));
    top += setupRowStep;
  }

  let cursor: Ti30xCursor | null = null;
  for (const [i, row] of pages.rows.entries()) {
    const isChosen = pages.row === i;
    if (row instanceof ChoiceRow) {
      texts.push(drawChoice(picture, row, isChosen ? pages.item : null, top));
    } else if (row instanceof FieldRow) {
      const field = drawField(picture, row, isChosen, editLine, top);
      texts.push(field.text);
      cursor ??= field.cursor;
    } else if (row instanceof NextPageRow) {
      texts.push(drawNextPageRow(picture, row, isChosen));
    } else if (row instanceof ActionRow) {
      texts.push(drawAction(picture, row, isChosen));
    }

    top += setupRowStep;
  }

  font.draw(picture, '↑', screenWidth - font.width, 0);
  texts[0] += ' ↑';
  if (pages.hasNextPage) {
    font.draw(picture, '↓', screenWidth - font.width, screenHeight - font.height);
    texts[texts.length - 1] += ' ↓';
  }

  return {
    ...plainSigns, dots: picture.dots, lines: texts, cursor, second, moreAbove: false, moreBelow: false, cursorFull,
    multiTap,
  };
}

/**
 * The title of a page. In that of a distribution, i and l are narrower and a blank is as wide as a character:
 * Binomialpdf has 84 dots and Binomialpdf LIST 124 (section Measures of the distributions). That of TABLE SETUP has
 * such a blank too, and one more column (section Measures of the function table).
 * @returns The width of the highlight.
 */
function drawTitle(picture: Picture, title: string, pages: SetupPages): number {
  const font = DotFont.editor;
  if (pages instanceof TableSetup) {
    return font.drawText(picture, title, 0, 0) + 1;
  }

  if (!(pages instanceof DistributionSetup)) {
    return drawNarrow(picture, title, 0, 0);
  }

  let left = 0;
  for (const character of title) {
    font.draw(picture, character, left, 0);
    left += character === 'i' ? titleIWidth : character === 'l' ? titleLWidth : font.width;
  }

  return left;
}

const listsFrom = (left: number): readonly number[] => [left, left + setupItemStep, left + (2 * setupItemStep)];

/** Where the items of a row begin, and its label; null for a label without a measured place. */
function choicePlaces(label: string): { lefts: readonly number[]; labelLeft: number | null } {
  switch (label) {
    case 'STORE:': return { lefts: storeLefts, labelLeft: null };
    case 'x:': return { lefts: rangeLefts, labelLeft: 0 };
    case 'xLIST:': return { lefts: listsFrom(distributionListsLeft), labelLeft: sourceLabelLeft };
    case 'SAVE TO:': return { lefts: listsFrom(distributionListsLeft), labelLeft: targetLabelLeft };
    case 'FILL LIST:': return { lefts: listsFrom(fillListsLeft), labelLeft: null };
    default: return { lefts: listsFrom(listsLeft), labelLeft: null };
  }
}

/**
 * A row of items: three lists, STORE with No and the variables, or SINGLE, LIST, and ALL.
 * @param chosen The chosen item; null in a row that is not chosen.
 */
function drawChoice(picture: Picture, choice: ChoiceRow, chosen: number | null, top: number): string {
  if (choice.label === '') {
    return drawTableModes(picture, choice, chosen, top);
  }

  // A label without a measured place ends before the first item.
  const { lefts, labelLeft } = choicePlaces(choice.label);
  drawNarrow(picture, choice.label, labelLeft ?? lefts[0]! - choiceLabelGap - narrowWidth(choice.label), top);
  const labels = [choice.label];
  for (const [item, label] of choice.items.entries()) {
    // Where the arrow keys set the item at once, the highlight shows it alone, as on p. 41.
    const isLined = chosen === item && !choice.setsAtOnce;
    const left = lefts[item]!;
    const text = drawSetupItem(
      picture, label, left, left, label.length * DotFont.editor.width, top, item === choice.setItem, isLined);
    labels.push(chosen === item && !isLined ? `›${text}` : text);
  }

  return labels.join(' ');
}

/**
 * The last row of the first page of a sequence, at the left of the last line, with a line under it if it is chosen (own
 * choice).
 */
function drawNextPageRow(picture: Picture, row: NextPageRow, isChosen: boolean): string {
  const top = screenHeight - DotFont.editor.height;
  const width = drawNarrow(picture, row.text, 0, top);
  if (isChosen) {
    picture.fill(0, top + DotFont.editor.height - 1, width, 1);
  }

  return isChosen ? `›${row.text}` : row.text;
}

/** SORT, CALC, SEQUENCE FILL, or DONE at the right of the last line, inverted if it is chosen. */
function drawAction(picture: Picture, action: ActionRow, isChosen: boolean): string {
  const height = DotFont.editor.height;
  const top = screenHeight - height;
  const width = narrowWidth(action.label);
  drawNarrow(picture, action.label, screenWidth - width, top);
  if (isChosen) {
    // The highlights of DONE and SEQUENCE FILL begin a column before the text, as that of ONE does.
    const margin = action.label === 'DONE' || action.label === 'SEQUENCE FILL' ? 1 : 0;
    picture.invert(screenWidth - width - margin, top, width + margin, height);
  }

  return isChosen ? `›${action.label}` : action.label;
}

/**
 * A field with its name. In a sequence, the colons stand below each other, and EXPR and STEP SIZE begin at the first
 * column; in a distribution, each name does, and the text follows its equals sign. The chosen field shows its cursor,
 * at the start of its text until it is opened, and scrolls; every other one is cut off with ▸ (own choice).
 */
function drawField(
  picture: Picture, field: FieldRow, isChosen: boolean, editLine: Entry | null,
  top: number): { text: string; cursor: Ti30xCursor | null } {
  const font = DotFont.editor;
  let left: number;
  if (field.name.endsWith(':')) {
    const name = field.name.slice(0, -1);
    const isWide = name === 'EXPR IN x' || name === 'STEP SIZE';
    drawNarrow(picture, name, isWide ? 0 : fieldColonLeft - narrowWidth(name), top);
    drawNarrow(picture, ':', fieldColonLeft, top);
    left = fieldLeft;
  } else {
    left = drawNarrow(picture, field.name, 0, top);
  }

  // Its own picture cuts the text off at both ends.
  const text = isChosen && editLine !== null ? editLine.top : field.text;
  const part = new Picture(fieldEnd - left, font.height);
  let cursor: Ti30xCursor | null = null;
  if (isChosen) {
    const layout = editLine === null
      ? new Layout(text, 0, false, true)
      : new Layout(editLine.row, editLine.place, editLine.isInserting, true);
    entryLine(layout, layout.row(text, font), '', font).draw(part, 0);
    cursor = cursorOf(layout, left, top);
  } else {
    drawCut(part, new Layout(null, 0, false, true).row(text, font), 0, 0, font.up, font.height, font);
  }

  picture.draw(part, left, top);
  return { text: `${isChosen ? '›' : ''}${field.name}${text.toText()}`, cursor };
}

/**
 * The value of a distribution with all of its 13 digits in NORMAL and FLOAT: a small one, whose zeros behind the point
 * leave no room, with an exponent (own choice).
 * @param left Where the value begins, right behind the equals sign.
 * @returns What is shown, for tests.
 */
function drawValue(picture: Picture, result: Ti30xResult, format: NumberFormat, left: number, top: number): string {
  const number = result.answer.number;
  const isDefault = format.equals(NumberFormat.default);
  let text = inDotFont(isDefault ? StatFormat.allDigits(number) : format.format(number));
  if (isDefault && narrowWidth(text) > screenWidth - left) {
    text = inDotFont(StatFormat.withExponent(number));
  }

  // 13 digits with two signs are 4 dots too wide: the free side of the short first sign moves under the equals sign.
  drawNarrow(picture, text, Math.min(left, screenWidth - narrowWidth(text)), top);
  return inTestForm(text);
}

/**
 * The sum in one line: a decimal one with all of its 13 digits in NORMAL and FLOAT, else as in the edit line. … stands
 * for what does not fit, before the exponent if there is one (p. 41; own choice).
 * @returns What is shown, for tests.
 */
function drawTotal(picture: Picture, total: Ti30xResult, format: NumberFormat, top: number): string {
  const isWhole = !total.isExact && format.equals(NumberFormat.default);
  let text = isWhole
    ? inDotFont(StatFormat.allDigits(total.answer.number))
    : oneLine(ClassicForm.of(total.in(format).shown));
  if (isWhole && !fitsAsTotal(text) && !/[1-9]/.test(cutTotal(text).digits)) {
    // As in StatVars, a value is not shown as 0 if it is none.
    text = inDotFont(StatFormat.withExponent(total.answer.number));
  }

  if (fitsAsTotal(text)) {
    drawNarrow(picture, text, totalLeft, top);
    return inTestForm(text);
  }

  const { digits, exponent, ellipsisLeft } = cutTotal(text);
  drawNarrow(picture, digits, totalLeft, top);
  DotFont.editor.draw(picture, '…', ellipsisLeft, top);
  drawNarrow(picture, exponent, ellipsisLeft + DotFont.editor.width, top);
  return inTestForm(`${digits}…${exponent}`);
}

const fitsAsTotal = (text: string): boolean => narrowWidth(text) <= screenWidth - totalLeft;

function cutTotal(text: string): { digits: string; exponent: string; ellipsisLeft: number } {
  const exponent = exponentOf(text);
  const ellipsisLeft = totalEllipsisLeft - narrowWidth(exponent);
  let digits = text.slice(0, text.length - exponent.length);
  while (totalLeft + narrowWidth(digits) > ellipsisLeft) {
    digits = digits.slice(0, -1);
  }

  return { digits, exponent, ellipsisLeft };
}

/** The exponent of a number in the signs of the dot font, with its ᴇ; nothing without one. */
function exponentOf(text: string): string {
  const start = text.indexOf('ᴇ');
  return start >= 0 ? text.slice(start) : '';
}

/**
 * StatVars: the calculation with its lists, inverted, then three of its values `n:name=value`, cut off at the end of
 * the line without ▸ (p. 35 to 38).
 */
export function statVars(
  picture: Picture, title: string, statistics: Statistics, format: NumberFormat, choice: ListChoice,
  second: boolean): Ti30xScreen {
  // Before the name stand the number and its colon.
  const places = (screenWidth / DotFont.large.width) - 3;
  const items = statistics.values.map((value) => (value.isFunction
    ? value.name
    : `${value.name}=${StatFormat.of(value, format, places - DotFont.inPlaces(value.name).length)}`));
  return titledMenu(picture, title, items, choice, second, true);
}

/**
 * The data editor: four rows of the three lists, the highlighted cell inverted, and below a line the edit line with the
 * name of this cell and its value (section Data editor and its measures). In a list with a formula, the name is
 * inverted; while a formula is typed, the whole column is, and the edit line begins with a lock (section List
 * formulas).
 * @param editLine The entry while the cell or the formula is being changed, with its cursor; null while the cell is
 * highlighted.
 * @param isFormula The edit line holds the formula of the highlighted column.
 * @returns For tests, `›` stands before each cell of the inverted column, and an inverted name in `[ ]`.
 */
export function data(
  picture: Picture, editor: DataEditor, format: NumberFormat, editLine: Entry | null, isFormula: boolean,
  second: boolean, cursorFull: boolean, multiTap: boolean): Ti30xScreen {
  const font = DotFont.editor;
  const texts: string[] = [];
  for (let row = 0; row < DataEditor.rowsShown; row++) {
    const place = editor.top + row;
    const top = row * font.height;
    const cells: string[] = [];
    for (let list = 0; list < DataEditor.listCount; list++) {
      const values = editor.lists[list]!;
      const isDashes = place === values.length && place < DataEditor.largestLength;
      const cell = place < values.length
        ? CellFormat.of(values[place]!, format)
        : isDashes ? '-'.repeat(CellFormat.characters) : '';
      const left = list === 0 ? 0 : (list === 1 ? secondListLine : thirdListLine) + 1;
      const width = drawNarrow(picture, cell, left, top);
      const isFormulaColumn = isFormula && list === editor.list;
      const isHighlighted = list === editor.list && place === editor.place;
      if (isFormulaColumn) {
        picture.invert(left + 1, top, formulaColumnWidth, font.height);
      } else if (isHighlighted) {
        picture.invert(left, top, isDashes ? width : cellWidth, font.height);
      }

      cells.push(`${isFormulaColumn || isHighlighted ? '›' : ''}${inTestForm(cell)}`);
    }

    texts.push(cells.join('|'));
  }

  drawColumnLines(picture);

  const listName = EntrySymbol.ofList(editor.list);
  const name = isFormula ? `🔒${listName}=` : `${listName}(${editor.place + 1})=`;
  let cursor: Ti30xCursor | null = null;
  if (editLine !== null) {
    const nameBox = isFormula
      ? Layout.join(lockBox(font), Layout.text(`${listName}=`, font))
      : Layout.text(name, font);
    cursor = drawEditLine(picture, editLine, nameBox, name, texts);
  } else {
    const nameBox = editor.isProtected ? invertedName(name, font) : Layout.text(name, font);
    drawEditValue(picture, editor.value, format, nameBox, editor.isProtected ? `[${name}]` : name, texts);
  }

  return {
    ...plainSigns, dots: picture.dots, lines: texts, cursor, second, moreAbove: false, moreBelow: false, cursorFull,
    multiTap, listMarks: true,
  };
}

/**
 * The edit line of the data editor and of the function table while it is typed.
 * @param name The name of the cell for tests, which `nameBox` draws.
 * @param texts Gets the line for tests.
 */
export function drawEditLine(
  picture: Picture, editLine: Entry, nameBox: Box, name: string, texts: string[]): Ti30xCursor | null {
  const font = DotFont.editor;
  const layout = new Layout(editLine.row, editLine.place, editLine.isInserting, true);
  const line = entryLine(
    layout, Layout.join(nameBox, layout.row(editLine.top, font)), name + editLine.top.toText(), font);
  line.draw(picture, editLineTop);
  texts.push(line.text);
  return cursorOf(layout);
}

/**
 * The edit line with the value of the highlighted cell, as a result on the home screen, in one line (own choice).
 * @param value Null for an empty cell.
 * @param name The name of the cell for tests, which `nameBox` draws.
 * @param texts Gets the line for tests.
 */
export function drawEditValue(
  picture: Picture, value: Ti30xResult | null, format: NumberFormat, nameBox: Box, name: string,
  texts: string[]): void {
  const font = DotFont.editor;
  const row = value !== null ? ClassicForm.of(value.in(format).shown) : new Row();
  const box = Layout.join(nameBox, new Layout(null, 0, false, true).row(row, font));
  drawCut(picture, box, 0, editLineTop, font.up, font.height, font);
  texts.push(name + inTestForm(row.toText()));
}

/** The two upright lines and the one above the edit line, which the function table has too. */
export function drawColumnLines(picture: Picture): void {
  picture.fill(secondListLine, 0, 1, listLinesHeight);
  picture.fill(thirdListLine, 0, 1, listLinesHeight);
  picture.fill(0, listLinesHeight, screenWidth, 1);
}

const lockBox = (font: DotFont): Box => ({
  width: lockWidth,
  up: font.up,
  down: font.down,
  drawAt: (picture, left, middle) => DotFont.drawLock(picture, left, middle - font.up),
});

/** The name of a cell of a list with a formula, inverted; its parentheses are narrower than other characters. */
function invertedName(name: string, font: DotFont): Box {
  const widthOf = (character: string): number =>
    (character === '(' || character === ')' ? nameParenthesisWidth : font.width);
  const width = sum([...name].map(widthOf));
  return {
    width,
    up: font.up,
    down: font.down,
    drawAt: (picture, left, middle) => {
      let x = left;
      for (const character of name) {
        // The dots of a parenthesis stand in the middle of its character, so both sides lose one column.
        font.draw(picture, character, x - ((font.width - widthOf(character)) / 2), middle - font.up);
        x += widthOf(character);
      }

      picture.invert(left, middle - font.up, width, font.height);
    },
  };
}

/**
 * Draws a text in which the point and the colon take only four columns and a blank five, as in a cell and in the pages
 * of OPS (p. 41, 48).
 * @returns The width.
 */
export function drawNarrow(picture: Picture, text: string, left: number, top: number): number {
  let x = left;
  for (const character of text) {
    // The dots of a point and of a colon are the second and the third column of the character.
    DotFont.editor.draw(picture, character, character === '.' || character === ':' ? x - 1 : x, top);
    x += narrowWidth(character);
  }

  return x - left;
}

export const narrowWidth = (text: string): number => sum([...text].map((character) => {
  switch (character) {
    case '.':
    case ':':
      return narrowPointWidth;
    case ' ':
      return narrowBlankWidth;
    default:
      return DotFont.editor.width;
  }
}));

/** A number with the signs of the dot font. */
const inDotFont = (number: string): string => number.replaceAll('-', '⁻').replaceAll('E', 'ᴇ');

/** The signs of a number as tests write them. */
export const inTestForm = (text: string): string => [...text].map((character) => {
  switch (character) {
    case '⁻': return '-';
    case 'ᴇ': return 'E';
    default: return new EntrySymbol(character).hexDigit ?? character;
  }
}).join('');

/**
 * The three items shown of a longer menu, below its title, of which the chosen one has its number inverted (p. 12). The
 * colon of the last item shown is ↓ while more follow (p. 12, 23, D28), that of the first one ↑ while more lie above
 * (own choice). From the tenth item on, a blank stands in place of the number (p. 40).
 * @param namesChoice For tests, `›` stands before the chosen item.
 * @param signs The small signs that stand before the items of the constants.
 * @returns The lines for tests, an item written whole.
 */
function drawItems(
  picture: Picture, items: readonly string[], choice: ListChoice, namesChoice: boolean,
  signs: readonly string[] | null = null): string[] {
  const font = DotFont.large;
  const placesOfLine = screenWidth / font.width;
  const texts: string[] = [];
  for (let line = 1; line <= menuItems; line++) {
    const item = choice.top + line - 1;
    const label = items[item]!;
    const mark = line === 1 && choice.top > 0 ? '↑' : line === menuItems && item < items.length - 1 ? '↓' : ':';
    const number = `${item < largestItemNumber ? item + 1 : ' '}${mark}`;
    const shown = `${number}${signs === null ? '' : `${signs[item]!} `}${label}`;
    const places = DotFont.inPlaces(shown);
    const top = line * lineHeight;
    if (signs !== null) {
      font.drawText(picture, number, 0, top);
      Layout.smallText(signs[item]!).drawAt(picture, constantSignLeft, top + font.up);
      font.drawText(picture, label, constantLabelLeft, top);
    } else if (places.length > placesOfLine) {
      // The exponent stays visible: without it, 6.666666667ᴇ⁻1 would look like 6.67 (own choice of story 11).
      const exponent = exponentOf(places);
      font.drawText(picture, `${places.slice(0, placesOfLine - 1 - exponent.length)}▸${exponent}`, 0, top);
    } else {
      font.drawText(picture, places, 0, top);
    }

    texts.push((namesChoice && item === choice.item ? '›' : '') + inTestForm(shown));
    if (item === choice.item) {
      invertNumber(picture, line);
    }
  }

  return texts;
}

/**
 * One page of the MODE menu: the set item of each row inverted, the chosen one with a line under it, and at the right ↓
 * at the bottom of the first page or ↑ at the top of the second (p. 4; the line is an own choice).
 * @param row The chosen row, counted from 0 over both pages; the page follows from it.
 * @param item The chosen item of this row.
 * @returns For tests, a set item stands in `[ ]`, `›` stands before the chosen one, and the arrow at the end of its
 * row.
 */
export function mode(
  picture: Picture, settings: ModeSettings, row: number, item: number, second: boolean): Ti30xScreen {
  const isFirstPage = row < ModeMenu.firstPageRows;
  const rows = isFirstPage
    ? ModeMenu.rows().slice(0, ModeMenu.firstPageRows)
    : ModeMenu.rows().slice(ModeMenu.firstPageRows);
  const chosenLine = isFirstPage ? row : row - ModeMenu.firstPageRows;
  const texts = rows.map((items, line) => {
    let left = 0;
    const top = line * modePlaceHeight;
    return items.map(({ label, isSet }, i) => {
      const width = label.length * modePlaceWidth;
      for (let place = 0; place < label.length; place++) {
        drawInModePlace(picture, label[place]!, left + (place * modePlaceWidth), top);
      }

      let text = label;
      if (isSet(settings)) {
        picture.invert(left, top, width, modeInvertedHeight);
        text = `[${text}]`;
      }

      if (line === chosenLine && i === item) {
        picture.fill(left, top + modeLineRow, width, 1);
        text = `›${text}`;
      }

      left += width + modeItemSpace;
      return text;
    }).join(' ');
  });

  texts[isFirstPage ? texts.length - 1 : 0] += isFirstPage ? ' ↓' : ' ↑';
  drawInModePlace(
    picture, isFirstPage ? '↓' : '↑', screenWidth - modePlaceWidth, isFirstPage ? screenHeight - modePlaceHeight : 0);
  return fixed(picture, texts, second);
}

const drawInModePlace = (picture: Picture, character: string, left: number, top: number): void =>
  DotFont.small.draw(picture, character, left + 1, top + 1);

/** Inverts the number of a menu item with the colon after it (D2). */
const invertNumber = (picture: Picture, line: number): void =>
  picture.invert(0, line * lineHeight, 2 * DotFont.large.width, lineHeight);

/**
 * A shown result in one line of the normal font: `{1/3}` as `1/3`, `{1+√{2}/2}` as `(1+√2)/2`, `2√{2}` as `2√2`,
 * `4{1/2}` as `4␣1/2`, `2^{3}` as `2^3`, an angle of ▸DMS as it is (D28; the parentheses are an own choice).
 * @param slash The slash of a fraction: the thin one, or the thick one of a cell of the data editor (p. 47).
 */
export const oneLine = (row: Row, slash = '/'): string => row.items.map((item) => {
  if (item instanceof FractionTemplate) {
    return `${partInLine(item.numerator, slash)}${slash}${partInLine(item.denominator, slash)}`;
  }

  if (item instanceof MixedTemplate) {
    const fraction = `${partInLine(item.numerator, slash)}${slash}${partInLine(item.denominator, slash)}`;
    return `${oneLine(item.whole)}${Texts.mixedSpace}${fraction}`;
  }

  if (item instanceof RootTemplate && item.index === null) {
    return `√${partInLine(item.radicand, slash)}`;
  }

  if (item instanceof PowerTemplate) {
    return `${Texts.power}${oneLine(item.exponent)}`;
  }

  if (!(item instanceof EntrySymbol)) {
    throw new RangeError('A result has no such template');
  }

  switch (item.text) {
    case Texts.multiply: return '*';
    case Texts.subtract: return '-';
    case Texts.exponent: return 'ᴇ';
    default: return item.text;
  }
}).join('');

/** A part with a sign between its terms stands in parentheses. */
function partInLine(row: Row, slash: string): string {
  const text = oneLine(row, slash);
  return row.items.some((item) => isText(item, Texts.add, Texts.subtract)) ? `(${text})` : text;
}

/**
 * After the reset, centred (D2). The fourth line names Calcseum instead of the manufacturer (decision of 2026-12-29);
 * with 16 characters it fits the normal font.
 */
export function memoryCleared(picture: Picture): Ti30xScreen {
  const lines = ['MEMORY CLEARED', 'TI-30X Plus MP', 'v1.0.1.21', '(C)2026 CALCSEUM'];
  for (const [i, line] of lines.entries()) {
    drawCentred(picture, line, i * lineHeight);
  }

  return fixed(picture, lines, false);
}

/** The empty display of the calculator that is off (Own choices of story 6). */
export const off = (picture: Picture): Ti30xScreen => ({ ...fixed(picture, ['off'], false), isOff: true });

/** A screen without a cursor. */
export const fixed = (picture: Picture, lines: readonly string[], second: boolean): Ti30xScreen => ({
  ...plainSigns, dots: picture.dots, lines, cursor: null, second, moreAbove: false, moreBelow: false, cursorFull: false,
});

/**
 * An entry and its result: in one line if there is room, else the result at the right of the next line. An entry that
 * is too long is cut off with ▸ at the right (p. 24), and so are prime factors (own choice). The counter of 2nd [op]
 * takes room as a part of the result; if both are wider than a line, only the result is shown (own choice).
 * @param markedEntry True if the entry is marked, false if the result is, null if neither.
 */
function addPair(lines: Line[], pair: HistoryPair, markedEntry: boolean | null): void {
  const font = DotFont.large;
  const entry = new Layout(null, 0, false, pair.isClassic).row(pair.entry, font);
  let result = Layout.result(pair.result);
  const text = pair.entry.toText();
  let resultText = pair.result.text;
  const resultWidth = Math.min(result.width, screenWidth);
  if (pair.count !== null) {
    const counter = `n=${pair.count}`;
    const counted = Layout.join(counterBox(counter), result);
    if (counted.width <= screenWidth) {
      result = counted;
      resultText = `${counter} ${resultText}`;
    }
  }

  const entryArea: Area = { left: 0, top: 0, width: Math.min(entry.width, screenWidth), height: 0 };
  const resultArea: Area = { left: screenWidth - resultWidth, top: 0, width: resultWidth, height: 0 };
  const shownResult = result;
  if (entry.width + resultSpace + result.width <= screenWidth) {
    const up = Math.max(font.up, entry.up, result.up);
    const down = Math.max(font.down, entry.down, result.down);
    lines.push({
      height: up + down,
      text: `${text}|${resultText}`,
      marked: markedEntry === null ? null : markedEntry ? entryArea : resultArea,
      draw: (picture, top) => {
        entry.drawAt(picture, 0, top + up);
        shownResult.drawAt(picture, screenWidth - shownResult.width, top + up);
      },
    });
    return;
  }

  lines.push(cutLine(entry, text, 0, markedEntry === true ? entryArea : null));
  const place = pair.result.breakPlace;
  if (result.width > screenWidth && pair.count === null && place !== null) {
    // Before the sign of the imaginary part or before ∠, both lines at the right (Own choices of story 5: Wide result).
    const { items } = pair.result.shown;
    for (const part of [items.slice(0, place), items.slice(place)]) {
      const row = new Row(...part.map((item) => item.clone()));
      const box = new Layout().row(row, font);
      const width = Math.min(box.width, screenWidth);
      const left = screenWidth - width;
      lines.push(cutLine(
        box, `|${row.toText().replaceAll(Texts.negative, '-')}`, left,
        markedEntry === false ? { left, top: 0, width, height: 0 } : null));
    }

    return;
  }

  const left = screenWidth - Math.min(result.width, screenWidth);
  lines.push(cutLine(result, `|${resultText}`, left, markedEntry === false ? resultArea : null));
}

/** A line of the history with one box, cut off if it is too wide. */
function cutLine(box: Box, text: string, left: number, marked: Area | null): Line {
  const up = Math.max(DotFont.large.up, box.up);
  const height = up + Math.max(DotFont.large.down, box.down);
  return { height, text, marked, draw: (picture, top) => drawCut(picture, box, left, top, up, height) };
}

/** The counter with the free place behind it; its characters end in the same row as those of the result. */
function counterBox(text: string): Box {
  const counter = Layout.smallText(text);
  return { ...counter, width: counter.width + counterSpace };
}

/**
 * Draws a line; one that is wider than the picture is cut off with ▸ in the last place.
 * @param up The rows of the line above its middle.
 * @param font The font of the line.
 */
function drawCut(
  picture: Picture, box: Box, left: number, top: number, up: number, height: number, font = DotFont.large): void {
  box.drawAt(picture, left, top + up);
  if (box.width > picture.width) {
    drawCutSign(picture, top, height, top + up, font);
  }
}

/**
 * Clears the last place of the rows and draws ▸ there.
 * @param middle The middle line of the text.
 */
export function drawCutSign(picture: Picture, top: number, height: number, middle: number, font: DotFont): void {
  const left = picture.width - font.width;
  for (let row = top; row < top + height; row++) {
    for (let column = left; column < picture.width; column++) {
      picture.set(column, row, false);
    }
  }

  font.draw(picture, '▸', left, middle - font.up);
}

/**
 * The entry line; while typing, the entry moves to the left so that the cursor stays visible.
 * @param box The line, laid out by `layout`.
 */
function entryLine(layout: Layout, box: Box, text: string, font: DotFont): Line {
  const up = Math.max(font.up, box.up);
  const height = up + Math.max(font.down, box.down);
  box.drawAt(Picture.none, 0, up);
  const end = layout.cursorArea === null ? 0 : layout.cursorArea.left + layout.cursorArea.width;
  return {
    height, text, marked: null, draw: (picture, top) => box.drawAt(picture, Math.min(0, picture.width - end), top + up),
  };
}

/**
 * The cursor where the layout has drawn it; null without one.
 * @param left The left end of the picture that the layout was drawn into, on the screen.
 * @param top Its top.
 */
export function cursorOf(layout: Layout, left = 0, top = 0): Ti30xCursor | null {
  const area = layout.cursorArea;
  return area && createCursor({ ...area, left: left + area.left, top: top + area.top }, layout.cursorForm);
}

function createCursor(area: Area, form: CursorForm): Ti30xCursor {
  const font = area.height >= DotFont.large.height ? DotFont.large : DotFont.small;

  // At the end of a field, the block shows ▸: ▶ leaves the template.
  const pattern = Array.from({ length: area.height }, (_row, row) =>
    Array.from({ length: area.width }, (_column, column) => !(form === 'FieldEnd' && isArrowDot(font, column, row))));
  return { left: area.left, top: area.top, pattern };
}

function isArrowDot(font: DotFont, column: number, row: number): boolean {
  const x = Math.floor((column - font.glyphLeft) / font.scale);
  const y = Math.floor((row - font.glyphTop) / font.scale);
  return x >= 0 && y >= 0 && x < DotFont.glyphColumns && y < DotFont.glyphRows && DotFont.isSet('▸', x, y);
}
