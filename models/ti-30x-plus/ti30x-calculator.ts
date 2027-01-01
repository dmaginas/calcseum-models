import * as BaseMenu from './base-menu';
import * as ClassicForm from './classic-form';
import * as ComplexMenu from './complex-menu';
import * as ComplexNumbers from './complex-numbers';
import * as Constants from './constants';
import { DataEditor } from './data-editor';
import * as DataMenu from './data-menu';
import type { MenuTab } from './data-menu';
import { distributionKinds, DistributionSetup } from './distribution-setup';
import { Entry } from './entry';
import { Evaluator } from './evaluator';
import type { FunctionTable } from './function-table';
import { Functions } from './functions';
import {
  EntrySymbol, ExponentialTemplate, isText, type Item, LogarithmTemplate, MixedTemplate, Row, Template, Texts,
} from './items';
import { type KeptState, newKeptState } from './kept-state';
import * as KeptStateText from './kept-state-text';
import type { Ti30xKey } from './key';
import { ListChoice } from './list-choice';
import { ListFormula } from './list-formula';
import { ListOperation, listOperationKinds } from './list-operation';
import * as MathMenu from './math-menu';
import type { MathItem } from './math-menu';
import * as ModeMenu from './mode-menu';
import type { ModeSettings } from './mode-menu';
import * as NumberBases from './number-base';
import * as NumberFunctions from './number-functions';
import { Picture } from './picture';
import { RandomSequence } from './random-sequence';
import { Rational } from './rational';
import { Regression } from './regression';
import { screenHeight, screenWidth, type Ti30xScreen } from './screen';
import * as Screens from './screens';
import * as ScreensOfConversions from './screens-of-conversions';
import * as ScreensOfTable from './screens-of-table';
import type { TermCount } from './series';
import type { SetupPages } from './setup-pages';
import * as StatMenu from './stat-menu';
import { StatSetup } from './stat-setup';
import type { Statistics } from './statistics';
import * as StoredOperation from './stored-operation';
import { TableSetup } from './table-setup';
import { type Ti30xError, Ti30xException } from './ti30x-error';
import { Ti30xResult } from './ti30x-result';
import * as UnitConversions from './unit-conversions';
import { ConversionChoice } from './unit-conversions';
import { Value } from './value';

/** An evaluated entry, with the parentheses that enter added, and its result, both in the form they were shown in. */
export interface HistoryPair {
  readonly entry: Row;
  readonly result: Ti30xResult;

  /** CLASSIC was set, so the line keeps 16 rows. */
  readonly isClassic: boolean;

  /** The counter if 2nd [op] made the line (p. 44); null for all other lines. */
  readonly count: number | null;
}

type Mode =
  /** No menu and no error: the home screen, or what is open in its place. */
  | 'Home'
  | 'History'
  | 'Error'
  | 'ResetMenu'
  | 'MemoryCleared'
  | 'RecallMenu'
  | 'ClearVarMenu'
  | 'ModeMenu'
  | 'MathMenu'
  | 'RandomMenu'
  /** The menu of 2nd [complex] (p. 60). */
  | 'ComplexMenu'
  /** The menu of 2nd [base n] (p. 52). */
  | 'BaseMenu'
  | 'DataMenu'
  | 'NamesMenu'
  | 'StatMenu'
  | 'StatSetup'
  | 'StatVars'
  | 'TableMenu'
  | 'ConstantsMenu'
  | 'ConversionsMenu'
  /** A page of CONVERSIONS. */
  | 'Conversions'
  /** Operation set! until the next key (p. 65). */
  | 'OperationSet';

type Opened =
  /** The home screen, also below the pages of DISTR and TABLE SETUP. */
  | 'Home'
  | 'Editor'
  /** The page of f(x) or g(x). */
  | 'Function'
  | 'Table'
  /** The page of the stored operation. */
  | 'Operation'
  /** The page `Expr=` and its questions (p. 54). */
  | 'Expression';

type Typed =
  /**
   * Nothing: a cell of the data editor or of the table is highlighted, the open page has no opened field, or the home
   * screen is shown.
   */
  | 'Nothing'
  /** The highlighted cell of the data editor, or an x of the table. */
  | 'Cell'
  /** The formula of the highlighted column. */
  | 'Formula'
  /** The chosen field of a page; until then, the page keeps its text. */
  | 'Field'
  /** The text of f(x), g(x), or the stored operation, as long as its page is open. */
  | 'Text';

/** A result with what stands behind → at the end of its entry. */
interface Evaluated {
  readonly result: Ti30xResult;
  readonly store: EntrySymbol | null;
}

/** What a key has chosen in a menu with tabs. */
interface TabChoice {
  readonly tab: number;
  readonly choice: ListChoice;

  /** The item of the open tab that enter or its number takes, counted from 0; null if none. */
  readonly item: number | null;
}

/** A key, with 2nd before it if it was pressed. */
const combine = (key: Ti30xKey, isSecond: boolean): Ti30xKey | `2nd ${Ti30xKey}` => (isSecond ? `2nd ${key}` : key);

/** expr-eval, table, convert, stat-reg/distr, or data, which work only in DEC (p. 62). */
const needsDecimal = (key: Ti30xKey, isSecond: boolean): boolean =>
  key === 'Table' || key === 'Data' || (isSecond && key === 'Digit8');

/** The number that a digit key gives in a menu, from 1 on. */
const itemNumber = (key: Ti30xKey): number | null => (/^Digit[1-9]$/.test(key) ? Number(key.slice(-1)) : null);

/** The place of the item that a digit key takes in a menu of so many items, counted from 0; null if none. */
function itemOf(key: Ti30xKey, count: number): number | null {
  const number = itemNumber(key);
  return number !== null && number <= count ? number - 1 : null;
}

/** Not the keys that move, delete, or insert, nor those of the menus that type nothing. */
const typesIntoField = (key: Ti30xKey, isSecond: boolean): boolean =>
  !['Left', 'Right', 'Up', 'Down', 'Delete', 'Clear', 'Enter', 'Data', 'Mode'].includes(key)
  && !(isSecond && (key === 'Digit0' || key === 'Variable'));

/**
 * ▶, ◀, ▲, and ▼ in a menu with tabs.
 * @param goesRound ▲ on the first item goes to the last one, and ▼ back, as in the menu of the statistics.
 */
function chooseInTabs(
  key: Ti30xKey, tabs: readonly MenuTab[], tab: number, choice: ListChoice, goesRound = false,
): TabChoice {
  const count = tabs[tab]!.labels.length;
  switch (key) {
    case 'Right':
      return { tab: (tab + 1) % tabs.length, choice: ListChoice.first, item: null };
    case 'Left':
      return { tab: (tab + tabs.length - 1) % tabs.length, choice: ListChoice.first, item: null };
    case 'Up':
      return { tab, choice: goesRound ? choice.upRound(count) : choice.up(), item: null };
    case 'Down':
      return { tab, choice: goesRound ? choice.downRound(count) : choice.down(count), item: null };
    case 'Enter':
      return { tab, choice, item: choice.item };
    default:
      return { tab, choice, item: itemOf(key, count) };
  }
}

/** The error of an entry; any other exception is thrown again. */
function errorOf(exception: unknown): Ti30xError {
  if (exception instanceof Ti30xException) {
    return exception.error;
  }

  throw exception;
}

const symbols = (...texts: readonly string[]): Item[] => texts.map((text) => new EntrySymbol(text));

/**
 * After enter, a mixed number after something else stands in parentheses (p. 16); not one at the start (p. 5) or before
 * ▸f◂▸d (p. 16). The rule is an own choice.
 * @param start The items before this place, the last result before a stored operation, stay as they are.
 */
function withParentheses(row: Row, start = 0): Row {
  for (let i = start; i < row.count; i++) {
    const item = row.at(i);
    if (item instanceof Template) {
      for (const field of item.fields) {
        withParentheses(field);
      }
    }

    // A mixed number that already stands in parentheses, after a repeat or a paste, gets no further pair, nor does one
    // that is a whole argument of a function, also if enter closes it (own choice).
    const before = i > 0 ? row.at(i - 1) : null;
    const startsArgument = isText(before, Texts.comma) || (before instanceof EntrySymbol && before.isFunction);
    const isEnclosed = i + 1 === row.count
      ? startsArgument
      : (startsArgument || isText(before, Texts.open)) && isText(row.at(i + 1), Texts.close, Texts.comma);
    if (item instanceof MixedTemplate && i > 0 && !isEnclosed) {
      row.insert(i, new EntrySymbol(Texts.open));
      row.insert(i + 2, new EntrySymbol(Texts.close));
      i += 2;
    }
  }

  return row;
}

/**
 * The TI-30X Plus MathPrint after its guidebook and the readings of the device (ti30x-behaviour.md), as far as the
 * stories 1 to 6 and 9 to 24 of its epic go: the entry in MathPrint and in Classic, the order of operations, the
 * history, fractions, powers, and roots, exact roots and multiples of π, the toggle ◂▸≈, the eight variables with sto→,
 * RECALL VAR, and CLEAR VAR, the MODE menu with the angle unit, SCI, ENG, FIX, and CLASSIC, the trigonometric and
 * hyperbolic functions with the tabs DMS and R◂▸P of the menu math, logarithms and powers of e and 10, the tabs MATH
 * and NUM, and factorials, combinations, permutations, random numbers, the data editor with its three lists, their
 * formulas, and their sorts, sequences, and sums, the statistics of one or two of them, nine regressions, the
 * distributions, the functions f(x) and g(x) with their table, the stored operation, 20 physical constants, the
 * conversions of units, the evaluation of an expression for asked values, complex numbers, the number bases with the
 * operators of LOGIC, and off and on with the kept state. It has no clock, no random source, and no state outside
 * itself (INV-3).
 */
export class Ti30xCalculator {
  /** The history holds 37 entries (D4; decision of 2026-12-29: whatever their length). */
  static readonly historyLength = 37;

  readonly #homeEntry = new Entry();

  /** The edit line of the data editor; the entry of the home screen waits meanwhile (own choice). */
  readonly #editLine = new Entry();
  readonly #history: HistoryPair[] = [];
  #mode: Mode = 'Home';
  #second = false;
  #cursorFull = false;

  /** Off: only on works (Own choices of story 6). */
  #isOff = false;
  #error: Ti30xError = 'Syntax';
  #marked = 0;
  #resetChoice = 0;
  #clearChoice = 0;
  #randomChoice = 0;
  #complexChoice = ListChoice.first;

  #settings: ModeSettings = ModeMenu.defaultSettings();

  /** The chosen row of the MODE menu, over both pages, and the chosen item in it. */
  #modeRow = 0;
  #modeItem = 0;

  #recallChoice = ListChoice.first;

  /** The open tab of the menu math, and the chosen item in it. */
  #mathTab = 0;
  #mathChoice = ListChoice.first;

  /** The open tab of the menu of the number bases, and the chosen item in it. */
  #baseTab = 0;
  #baseChoice = ListChoice.first;

  /** The open tab of the menu of the constants, and the chosen item in it. */
  #constantTab = 0;
  #constantChoice = ListChoice.first;

  /** The chosen item of CONVERSIONS, whose page the mode Conversions shows, and the chosen conversion of this page. */
  #pageChoice = ListChoice.first;
  #conversionChoice = ConversionChoice.first;

  /** The results that the eight variables keep, in the order of `Texts.variables`. */
  #variables: Ti30xResult[] = [];

  readonly #data: DataEditor;

  /** What is open in place of the home screen: menus and errors go back to it, and keys type into the edit line. */
  #opened: Opened = 'Home';

  /** What is being typed in the edit line, which may be empty. */
  #typed: Typed = 'Nothing';

  /** The value that enter opened in the edit line, as text; null for a new one. */
  #openedText: string | null = null;

  /** The open tab of the menu of the data editor, and the chosen item in it. */
  #dataTab = 0;
  #dataChoice = ListChoice.first;

  /**
   * The open pages: those of OPS over the data editor, or those of DISTR and TABLE SETUP over the home screen; null
   * without any. What closes the editor closes them too.
   */
  #pages: SetupPages | null = null;

  /** The chosen item of the menu FUNCTION TABLE. */
  #tableChoice = ListChoice.first;

  /** The texts of f(x) and g(x), and the one whose page is open, counted from 0. */
  readonly #functions = new Functions();
  #function = 0;

  /** TABLE SETUP, which keeps what was set (p. 51). */
  #tableSetup = new TableSetup();

  /** The table while it is open. */
  #table: FunctionTable | null = null;

  /** The text of 2nd [set op], as it was typed; empty without one. */
  #operation = new Row();

  /** The operation was stored after 2nd [op] gave its last result, so that the counter starts again (own choice). */
  #isOperationNew = false;

  /** The text of 2nd [expr-eval] that enter confirmed last; empty without one (own choice of story 23). */
  #expression = new Row();

  /** The variables that the expression asks for, in the order of `Texts.variables`. */
  #askedNames = '';

  /** The variable of these names that is asked for, counted from 0; null while the page `Expr=` is shown. */
  #asked: number | null = null;

  /** The value as the question offered it, which enter keeps unchanged. */
  #offeredText: string | null = null;

  /** The entry of the home screen that 2nd [expr-eval] took; 2nd [quit] gives it back (own choice of story 23). */
  #takenEntry: Row | null = null;

  /** The chosen item of the menu NAMES. */
  #nameChoice = ListChoice.first;

  /** The open tab of the menu of the statistics, and the chosen item in it. */
  #statTab = 0;
  #statChoice = ListChoice.first;

  #statSetup = new StatSetup(false);

  /**
   * The last statistics with their title, which StatVars shows and the names in an entry stand for; null before the
   * first ones.
   */
  #statistics: { readonly title: string; readonly values: Statistics } | null = null;

  /** The chosen value in StatVars. */
  #statValue = ListChoice.first;

  /** The error comes from the statistics and not from the entry, which stays as it was (own choice Errors). */
  #isStatError = false;

  /** The first pair of the history that the screen shows; clear on an empty line hides the older ones. */
  #shownFrom = 0;

  #answer = Value.exact(Rational.zero);

  /** `ans` as the last result showed it, for the line of 2nd [op]. */
  #shownAnswer = Ti30xResult.digitRow('0');

  /** The last result as it is shown, for ◂▸≈; null before the first one and after `i`. */
  #last: Ti30xResult | null = null;

  /** The key of the multi-tap that lasts, see `#cycle`: its next press changes what it has just typed. */
  #multiTap: Ti30xKey | null = null;

  /** The random numbers; a reset leaves them alone (own choice). */
  readonly #random: RandomSequence;

  /** The display after the last key; it is drawn only when it is read. */
  #screen: Ti30xScreen | null = null;

  /**
   * @param randomStart The start of the random numbers, 0 or more. Without it, they are the same for each new
   * calculator, as after 0→rand.
   * @param keptText An earlier `keptText`: the calculator starts as after 2nd [off] and on. Without one, and with a
   * damaged one, it starts as after a reset.
   */
  constructor(randomStart = 0, keptText: string | null = null) {
    const kept = KeptStateText.read(keptText) ?? newKeptState(randomStart);
    this.#random = new RandomSequence(BigInt(kept.random));
    this.#data = new DataEditor((formula) => this.#calculateList(formula));
    this.#load(kept);
  }

  get screen(): Ti30xScreen {
    this.#screen ??= this.#buildScreen();
    return this.#screen;
  }

  /**
   * What the calculator keeps after it is closed, as text. Of what is open, only the text of f(x), g(x), or a field of
   * TABLE SETUP counts, as 2nd [off] leaves it.
   */
  get keptText(): string {
    return KeptStateText.write({
      settings: this.#settings,
      variables: [...this.#variables],
      history: [...this.#history],
      lists: this.#data.lists.map((list, i) => ({ elements: [...list], formula: this.#data.formulaOf(i) })),
      statistics: this.#statistics,
      functions: Array.from({ length: Functions.count }, (_, i) =>
        (this.#opened === 'Function' && i === this.#function ? this.#editLine.top : this.#functions.at(i))),
      table: this.#tableSetup.keep(
        this.#pages === this.#tableSetup && this.#typed === 'Field' ? this.#editLine.top : null),
      operation: this.#operation,
      isOperationNew: this.#isOperationNew,
      expression: this.#expression,
      random: this.#random.state,
    });
  }

  /**
   * The edit line is in use: the data editor, a page, or the table is open. The entry of the home screen waits then.
   */
  get #usesEditLine(): boolean {
    return this.#opened !== 'Home' || this.#pages !== null;
  }

  /** The entry that keys type into: that of the home screen, or the edit line of the data editor and of the pages. */
  get #entry(): Entry {
    return this.#usesEditLine ? this.#editLine : this.#homeEntry;
  }

  /**
   * Keys type the symbols of Classic: CLASSIC is set, or they type into the edit line (own choice), but not on the page
   * of a function (p. 50), of the stored operation, or of the expression evaluation.
   */
  get #typesClassic(): boolean {
    return this.#settings.isClassic || (this.#usesEditLine && !this.#isOnTextPage);
  }

  /** The page of a function, of the stored operation, or of the expression evaluation is open. */
  get #isOnTextPage(): boolean {
    return this.#opened === 'Function' || this.#opened === 'Operation' || this.#opened === 'Expression';
  }

  /**
   * The calculator goes off by itself: whoever has a clock calls this three minutes after the last key (p. 1). on
   * brings back the same screen; only 2nd and the multi-tap have ended.
   */
  switchOff(): void {
    this.#second = false;
    this.#multiTap = null;
    this.#cursorFull = false;
    this.#isOff = true;
    this.#screen = null;
  }

  press(key: Ti30xKey): void {
    if (this.#isOff) {
      if (key === 'On') {
        this.#isOff = false;
        this.#screen = null;
      }

      return;
    }

    this.#cursorFull = false;
    const isSecond = this.#second;
    this.#second = false;

    // Any key ends the multi-tap; the key that started it goes on with it.
    const tapping = this.#multiTap;
    this.#multiTap = null;
    if (isSecond && key === 'On') {
      // 2nd [off] closes what is open, as 2nd [quit] does, and after on, the home screen is empty (own choice).
      this.#closeEditor();
      this.#mode = 'Home';
      this.#homeEntry.clear();
      this.#shownFrom = this.#history.length;
      this.switchOff();
      return;
    }

    if (this.#mode === 'OperationSet') {
      // Any key closes the message and works at once (p. 44, 65); enter and clear only close it (own choice).
      this.#mode = 'Home';
      if (key === 'Enter' || key === 'Clear') {
        this.#screen = null;
        return;
      }
    }

    if (key === 'Second' && this.#mode !== 'MemoryCleared') {
      // 2nd pressed again takes 2nd back (p. 2).
      this.#second = !isSecond;
    } else if (this.#usesEditLine && isSecond && key === 'Mode') {
      // 2nd [quit] goes to the home screen, also from a menu or an error of the data editor or a page (p. 6, 11, 46).
      this.#closeEditor();
      this.#mode = 'Home';
    } else {
      this.#pressInMode(key, isSecond, tapping);
    }

    if (this.#usesEditLine && this.#typed === 'Nothing' && !this.#editLine.isEmpty) {
      if (this.#pages !== null) {
        // What was typed takes the place of the text of the field (own choice).
        this.#typed = 'Field';
      } else if (this.#opened === 'Table') {
        this.#typed = 'Cell';
      } else {
        this.#startCell();
      }
    }

    this.#screen = null;
  }

  #pressInMode(key: Ti30xKey, isSecond: boolean, tapping: Ti30xKey | null): void {
    const mode = this.#mode;
    if ((mode === 'Home' || mode === 'History') && this.#settings.base !== 'Decimal' && needsDecimal(key, isSecond)) {
      this.#entry.isInserting = false;
      this.#showError('ChangeMode');
      return;
    }

    switch (mode) {
      case 'Home':
        if (tapping !== null && !isSecond && key === 'Right') {
          // ▶ only ends the multi-tap and keeps the symbol (p. 6, 12, D25, D27).
        } else if (tapping === key && !isSecond) {
          this.#tap(key);
        } else {
          this.#pressWithoutMenu(key, isSecond);
        }

        break;
      case 'History':
        this.#pressInHistory(key, isSecond);
        break;
      case 'Error':
        this.#pressAtError(key, isSecond);
        break;
      case 'ResetMenu':
        this.#pressInResetMenu(key, isSecond);
        break;
      case 'RecallMenu':
        this.#pressInRecallMenu(key, isSecond);
        break;
      case 'ClearVarMenu':
        this.#pressInClearVarMenu(key, isSecond);
        break;
      case 'ModeMenu':
        this.#pressInModeMenu(key, isSecond);
        break;
      case 'MathMenu':
        this.#pressInMathMenu(key, isSecond);
        break;
      case 'RandomMenu':
        this.#pressInRandomMenu(key, isSecond);
        break;
      case 'ComplexMenu':
        this.#pressInComplexMenu(key, isSecond);
        break;
      case 'BaseMenu':
        this.#pressInBaseMenu(key, isSecond);
        break;
      case 'DataMenu':
        this.#pressInDataMenu(key, isSecond);
        break;
      case 'NamesMenu':
        this.#pressInNamesMenu(key, isSecond);
        break;
      case 'StatMenu':
        this.#pressInStatMenu(key, isSecond);
        break;
      case 'StatSetup':
        this.#pressInStatSetup(key, isSecond);
        break;
      case 'StatVars':
        this.#pressInStatVars(key, isSecond);
        break;
      case 'TableMenu':
        this.#pressInTableMenu(key, isSecond);
        break;
      case 'ConstantsMenu':
        this.#pressInConstantsMenu(key, isSecond);
        break;
      case 'ConversionsMenu':
        this.#pressInConversionsMenu(key, isSecond);
        break;
      case 'Conversions':
        this.#pressInConversions(key, isSecond);
        break;
      case 'MemoryCleared':
        // The screen stays until clear (D2).
        if (key === 'Clear') {
          this.#mode = 'Home';
        }

        break;
      case 'OperationSet':
        // `press` has closed it.
        break;
    }
  }

  /**
   * Whatever typed something, also an item of a menu, starts to change the highlighted cell; in a list with a formula
   * it types nothing (p. 46; own choice).
   */
  #startCell(): void {
    if (this.#data.isProtected) {
      this.#editLine.clear();
      this.#multiTap = null;
    } else {
      this.#typed = 'Cell';
    }
  }

  #pressWithoutMenu(key: Ti30xKey, isSecond: boolean): void {
    if (this.#pages !== null) {
      this.#pressInPages(this.#pages, key, isSecond);
    } else if (this.#opened === 'Home') {
      this.#pressAtHome(key, isSecond);
    } else if (this.#isOnTextPage) {
      this.#pressOnTextPage(key, isSecond);
    } else if (this.#opened === 'Table' && this.#table !== null) {
      this.#pressInTable(this.#table, key, isSecond);
    } else if (this.#typed === 'Formula') {
      this.#pressInFormula(key, isSecond);
    } else if (this.#typed === 'Cell') {
      this.#pressInEditLine(key, isSecond);
    } else {
      this.#pressOnCell(key, isSecond);
    }
  }

  /** What only the home screen does; the other keys work as in the edit line of the data editor. */
  #pressAtHome(key: Ti30xKey, isSecond: boolean): void {
    const entry = this.#entry;
    switch (combine(key, isSecond)) {
      case 'Toggle':
        if (entry.isEmpty) {
          this.#toggleLast();
        } else {
          this.#type(Texts.toggle);
        }

        break;
      case 'Mode':
        this.#openModeMenu();
        break;
      case 'Enter':
        entry.isInserting = false;
        this.#evaluateEntry();
        break;
      case 'Clear':
        entry.isInserting = false;
        if (entry.isEmpty) {
          // clear on an empty line clears the screen; the history stays (p. 12).
          this.#shownFrom = this.#history.length;
        } else {
          entry.clear();
        }

        break;
      case 'Up':
        entry.isInserting = false;
        if (!entry.moveUp()) {
          this.#openHistory();
        }

        break;
      case 'Down':
      case '2nd Down':
        entry.isInserting = false;
        entry.moveDown();
        break;
      case 'Data':
        this.#openEditor();
        break;
      case '2nd Mode':
        // 2nd [quit] on the home screen leaves it as it is (own choice).
        entry.isInserting = false;
        break;
      case '2nd Multiply':
        this.#openOperation();
        break;
      case '2nd CloseParenthesis':
        this.#applyOperation();
        break;
      case '2nd Table':
        this.#openExpression(null);
        break;
      case '2nd Up':
        // 2nd ▲ goes to the history also from a denominator.
        entry.isInserting = false;
        this.#openHistory();
        break;
      default:
        this.#pressForEntry(key, isSecond);
        break;
    }
  }

  /** The keys that type, that move the cursor within a line, or that open a menu to type from. */
  #pressForEntry(key: Ti30xKey, isSecond: boolean): void {
    if (isSecond) {
      this.#pressSecondForEntry(key);
      return;
    }

    const entry = this.#entry;
    switch (key) {
      case 'Digit0':
      case 'Digit1':
      case 'Digit2':
      case 'Digit3':
      case 'Digit4':
      case 'Digit5':
      case 'Digit6':
      case 'Digit7':
      case 'Digit8':
      case 'Digit9':
        this.#type(key.slice(-1));
        break;
      case 'DecimalPoint':
        this.#type(Texts.point);
        break;
      case 'Negative':
        this.#type(Texts.negative);
        break;
      case 'Exponent':
        this.#type(Texts.exponent);
        break;
      case 'OpenParenthesis':
        this.#type(Texts.open);
        break;
      case 'CloseParenthesis':
        this.#type(Texts.close);
        break;
      case 'Add':
        this.#typeAfterAnswer(Texts.add);
        break;
      case 'Subtract':
        this.#typeAfterAnswer(Texts.subtract);
        break;
      case 'Multiply':
        this.#typeAfterAnswer(Texts.multiply);
        break;
      case 'Divide':
        this.#typeAfterAnswer(Texts.divide);
        break;
      case 'Square':
        this.#typeAfterAnswer(Texts.square);
        break;
      case 'Power':
        if (this.#typesClassic) {
          this.#typeAfterAnswer(Texts.power);
        } else {
          this.#putAnswerFirst();
          this.#refuse(entry.insertPower());
        }

        break;
      case 'Fraction':
        if (this.#typesClassic) {
          this.#typeAfterAnswer(Texts.fractionSlash);
        } else {
          this.#refuse(entry.insertFraction());
        }

        break;
      case 'Pi':
      case 'Variable':
      case 'Sine':
      case 'Cosine':
      case 'Tangent':
      case 'Logarithm':
      case 'PowerOfE':
        // After a result, x starts a new entry without ans (D27), and so do the others.
        this.#refuse(entry.put(this.#cycle(key)[0]!));
        this.#multiTap = this.#cursorFull ? null : key;
        break;
      case 'Probability':
        // On an empty line, ans stands before !, nCr, and nPr (own choice).
        this.#putAnswerFirst();
        this.#refuse(entry.put(this.#cycle(key)[0]!));
        this.#multiTap = this.#cursorFull ? null : key;
        break;
      case 'Math':
        // The menu opens on MATH (p. 23); insert stays on (own choice).
        this.#mathTab = 0;
        this.#mathChoice = ListChoice.first;
        this.#mode = 'MathMenu';
        break;
      case 'Table':
        this.#openTableMenu();
        break;
      case 'Store':
        // In a field of a template, sto→ types nothing (D30b); on an empty line it puts ans first (p. 13).
        if (entry.row.owner === null) {
          this.#typeAfterAnswer(Texts.store);
        }

        break;
      case 'Delete':
        entry.delete();
        break;
      case 'Left':
        entry.isInserting = false;
        entry.moveLeft();
        break;
      case 'Right':
        entry.isInserting = false;
        entry.moveRight();
        break;
    }
  }

  #pressSecondForEntry(key: Ti30xKey): void {
    const entry = this.#entry;
    switch (key) {
      case 'Delete':
        entry.isInserting = true;
        break;
      case 'Left':
        entry.isInserting = false;
        entry.moveToStart();
        break;
      case 'Right':
        entry.isInserting = false;
        entry.moveToEnd();
        break;
      case 'Divide':
        this.#typeAfterAnswer(Texts.percent);
        break;
      case 'Power':
        if (this.#typesClassic) {
          this.#typeAfterAnswer(Texts.root);
        } else {
          this.#refuse(entry.insertRoot());
        }

        break;
      case 'Fraction':
        if (this.#typesClassic) {
          this.#typeAfterAnswer(Texts.reciprocal);
        } else {
          this.#putAnswerFirst();
          this.#refuse(entry.insertReciprocal());
        }

        break;
      case 'Square':
        if (this.#typesClassic) {
          this.#type(Texts.squareRoot);
        } else {
          this.#refuse(entry.insertSquareRoot());
        }

        break;
      case 'Digit7':
        if (this.#typesClassic) {
          this.#type(Texts.mixedSpace);
        } else {
          this.#refuse(entry.insertMixed());
        }

        break;
      case 'Toggle':
        this.#typeAfterAnswer(Texts.convert);
        break;
      case 'Negative':
        this.#type(Texts.answer);
        break;
      case 'DecimalPoint':
        this.#type(Texts.comma);
        break;
      case 'Digit0':
        this.#resetChoice = 0;
        this.#mode = 'ResetMenu';
        break;
      case 'Store':
        entry.isInserting = false;
        this.#recallChoice = ListChoice.first;
        this.#mode = 'RecallMenu';
        break;
      case 'Variable':
        entry.isInserting = false;
        this.#clearChoice = 0;
        this.#mode = 'ClearVarMenu';
        break;
      case 'Probability':
        // Insert stays on, as for the menu math (own choice).
        this.#randomChoice = 0;
        this.#mode = 'RandomMenu';
        break;
      case 'Pi':
        // It opens where the menu math opens, and insert stays on (Own choices of story 5: Menu).
        this.#complexChoice = ListChoice.first;
        this.#mode = 'ComplexMenu';
        break;
      case 'Data':
        this.#openStatMenu();
        break;
      case 'OpenParenthesis':
        // The menu opens on NAMES (p. 55); insert stays on, as for the menu math (own choice).
        this.#constantTab = 0;
        this.#constantChoice = ListChoice.first;
        this.#mode = 'ConstantsMenu';
        break;
      case 'Digit8':
        this.#pageChoice = ListChoice.first;
        this.#mode = 'ConversionsMenu';
        break;
      case 'Digit9':
        // It opens on CONVR (p. 52) where the menu math opens, and insert stays on (Own choices of story 24: Menu).
        this.#baseTab = 0;
        this.#baseChoice = ListChoice.first;
        this.#mode = 'BaseMenu';
        break;
      case 'Digit1':
      case 'Digit2':
      case 'Digit3':
      case 'Digit4':
      case 'Digit5':
      case 'Digit6':
        // A to F stand above 1 to 6 (D1).
        this.#type(EntrySymbol.ofDigit('ABCDEF'[Number(key.slice(-1)) - 1]!).text);
        break;
    }
  }

  #pressInHistory(key: Ti30xKey, isSecond: boolean): void {
    if (key === 'Up') {
      this.#marked = Math.min(this.#marked + 1, (2 * this.#history.length) - 1);
      return;
    }

    if (key === 'Down') {
      this.#marked--;
      this.#mode = this.#marked < 0 ? 'Home' : 'History';
      return;
    }

    // Any other key leaves the history and works as on the home screen (own choice).
    this.#mode = 'Home';
    if (key === 'Enter' && !isSecond) {
      this.#paste();
    } else if (key === 'Table' && isSecond) {
      // The marked entry or result goes into Expr= (p. 54), as enter pastes it (own choice of story 23).
      this.#openExpression(this.#markedContent);
    } else if (key !== 'Clear' && !(key === 'Mode' && isSecond)) {
      this.#pressAtHome(key, isSecond);
    }
  }

  #pressAtError(key: Ti30xKey, isSecond: boolean): void {
    if (this.#isStatError) {
      if (isSecond ? key === 'Mode' : key === 'Clear') {
        this.#mode = 'Home';
      }
    } else if (key === 'Clear' && !isSecond) {
      // The device puts the cursor at the end of the entry (D9).
      this.#mode = 'Home';
      this.#entry.moveToEnd();
    } else if (key === 'Mode' && isSecond) {
      this.#mode = 'Home';
      this.#entry.clear();
    }
  }

  #pressInResetMenu(key: Ti30xKey, isSecond: boolean): void {
    switch (key) {
      case 'Digit1':
        this.#mode = 'Home';
        break;
      case 'Digit2':
        this.#reset();
        break;
      case 'Up':
      case 'Down':
        this.#resetChoice = 1 - this.#resetChoice;
        break;
      case 'Enter':
        if (isSecond) {
          break;
        }

        if (this.#resetChoice === 1) {
          this.#reset();
        } else {
          this.#mode = 'Home';
        }

        break;
      case 'Clear':
        this.#mode = 'Home';
        break;
      case 'Mode':
        if (isSecond) {
          this.#mode = 'Home';
        }

        break;
    }
  }

  /**
   * RECALL VAR: ▲ and ▼ choose an item and scroll the three shown; enter, or the number of an item at once, pastes its
   * value (p. 12, D29). ◀ and ▶ do nothing (D32); clear and 2nd [quit] go back to the home screen as it was (D29, D32).
   * Other keys do nothing (own choice).
   */
  #pressInRecallMenu(key: Ti30xKey, isSecond: boolean): void {
    if (key === 'Up') {
      this.#recallChoice = this.#recallChoice.up();
    } else if (key === 'Down') {
      this.#recallChoice = this.#recallChoice.down(this.#variables.length);
    } else if (key === 'Clear' || (key === 'Mode' && isSecond)) {
      this.#mode = 'Home';
    } else if (!isSecond) {
      const item = key === 'Enter' ? this.#recallChoice.item : itemOf(key, this.#variables.length);
      if (item !== null) {
        this.#recall(item);
      }
    }
  }

  /**
   * Pastes the value of a variable at the cursor of the entry as it was: an exact one as it is shown (D28), a decimal
   * one as NORMAL and FLOAT show it, in every mode (p. 13). In HEX, BIN, and OCT, a value that cannot be shown there is
   * typed as the name of its variable, because its digits would be read in this base (Own choices of story 24).
   */
  #recall(variable: number): void {
    this.#mode = 'Home';
    const value = this.#variables[variable]!;
    const inBase = this.#inSetBase(value);
    if (inBase === null && this.#settings.base !== 'Decimal') {
      this.#type(Texts.variables[variable]!);
      return;
    }

    this.#showErrorOf(() => {
      const shown = (inBase ?? value.in(this.#settings.complex, this.#settings.angle)).shown;
      this.#refuse(this.#entry.paste(this.#forPaste(shown)));
    });
  }

  /** A whole value within the range of the set base, with its sign; null for any other value and in DEC. */
  #inSetBase(variable: Ti30xResult): Ti30xResult | null {
    const base = this.#settings.base;
    const value = variable.answer;
    return base !== 'Decimal' && !value.isComplex && value.form === null && value.number.isWhole
      && NumberBases.holds(base, value.number.numerator)
      ? Ti30xResult.inBase(value, base)
      : null;
  }

  /**
   * CLEAR VAR, like the menu RESET: 1 sets the eight variables to 0, 2 leaves them (p. 12); both go back to the entry,
   * and `ans` stays (D31).
   */
  #pressInClearVarMenu(key: Ti30xKey, isSecond: boolean): void {
    switch (key) {
      case 'Digit1':
        this.#clearVariables();
        this.#mode = 'Home';
        break;
      case 'Digit2':
        this.#mode = 'Home';
        break;
      case 'Up':
      case 'Down':
        this.#clearChoice = 1 - this.#clearChoice;
        break;
      case 'Enter':
        if (isSecond) {
          break;
        }

        if (this.#clearChoice === 0) {
          this.#clearVariables();
        }

        this.#mode = 'Home';
        break;
      case 'Clear':
        this.#mode = 'Home';
        break;
      case 'Mode':
        if (isSecond) {
          this.#mode = 'Home';
        }

        break;
    }
  }

  /**
   * RANDOM: ▲ and ▼ choose as in the menu RESET; enter, or the number of an item at once (p. 43), types rand or
   * randint( at the cursor. clear and 2nd [quit] go back to the entry as it was; everything else, also after 2nd, does
   * nothing (own choice).
   */
  #pressInRandomMenu(key: Ti30xKey, isSecond: boolean): void {
    if (this.#leavesMenu(key, isSecond) || isSecond) {
      return;
    }

    if (key === 'Up' || key === 'Down') {
      this.#randomChoice = 1 - this.#randomChoice;
      return;
    }

    const item = key === 'Enter' ? this.#randomChoice : itemOf(key, 2);
    if (item !== null) {
      this.#mode = 'Home';
      this.#type(item === 0 ? Texts.random : Texts.randomInteger);
    }
  }

  /**
   * COMPLEX works as RANDOM, with its eight items three at a time as in RECALL VAR: enter, or the number of an item at
   * once, types it at the cursor (Own choices of story 5: Menu).
   */
  #pressInComplexMenu(key: Ti30xKey, isSecond: boolean): void {
    if (this.#leavesMenu(key, isSecond) || isSecond) {
      return;
    }

    const items = ComplexMenu.items();
    if (key === 'Up') {
      this.#complexChoice = this.#complexChoice.up();
    } else if (key === 'Down') {
      this.#complexChoice = this.#complexChoice.down(items.length);
    } else {
      const item = key === 'Enter' ? this.#complexChoice.item : itemOf(key, items.length);
      if (item !== null) {
        this.#typeItem(items[item]!);
      }
    }
  }

  /**
   * MODE: the arrow keys choose an item, ▼ and ▲ the first one of the next row, also across the pages; enter sets it,
   * and the menu stays open (p. 4, 28). clear and 2nd [quit] go back to the home screen with the entry; everything
   * else, also after 2nd, does nothing (own choice).
   */
  #pressInModeMenu(key: Ti30xKey, isSecond: boolean): void {
    if (this.#leavesMenu(key, isSecond) || isSecond) {
      return;
    }

    const rows = ModeMenu.rows();
    const row = rows[this.#modeRow]!;
    switch (key) {
      case 'Up':
        if (this.#modeRow > 0) {
          this.#modeRow--;
          this.#modeItem = 0;
        }

        break;
      case 'Down':
        if (this.#modeRow < rows.length - 1) {
          this.#modeRow++;
          this.#modeItem = 0;
        }

        break;
      case 'Left':
        this.#modeItem = Math.max(this.#modeItem - 1, 0);
        break;
      case 'Right':
        this.#modeItem = Math.min(this.#modeItem + 1, row.length - 1);
        break;
      case 'Enter': {
        const wasClassic = this.#settings.isClassic;
        this.#settings = row[this.#modeItem]!.set(this.#settings);
        if (this.#settings.isClassic && !wasClassic) {
          // The unfinished entry too stands in one line then, with the cursor at its end (own choice).
          this.#entry.set(ClassicForm.of(this.#entry.top));
        }

        break;
      }
    }
  }

  /**
   * The menu math: ▶ and ◀ change the tab, round the ends (p. 23, 26), with its first item chosen; ▲ and ▼ choose an
   * item as in RECALL VAR; enter, or the number of an item at once, types it (p. 23, 25). clear and 2nd [quit] go back
   * to the entry as it was; everything else, also after 2nd, does nothing (own choice).
   */
  #pressInMathMenu(key: Ti30xKey, isSecond: boolean): void {
    if (this.#leavesMenu(key, isSecond) || isSecond) {
      return;
    }

    const { tab, choice, item } = chooseInTabs(key, MathMenu.titles(), this.#mathTab, this.#mathChoice);
    this.#mathTab = tab;
    this.#mathChoice = choice;
    if (item !== null) {
      this.#typeItem(MathMenu.tabs()[tab]!.items[item]!);
    }
  }

  /** The menu of the number bases works as the menu math (Own choices of story 24: Menu). */
  #pressInBaseMenu(key: Ti30xKey, isSecond: boolean): void {
    if (this.#leavesMenu(key, isSecond) || isSecond) {
      return;
    }

    const { tab, choice, item } = chooseInTabs(key, BaseMenu.titles(), this.#baseTab, this.#baseChoice);
    this.#baseTab = tab;
    this.#baseChoice = choice;
    if (item !== null) {
      this.#typeItem(BaseMenu.tabs()[tab]!.items[item]!);
    }
  }

  /**
   * The menu of the constants works as the menu math; both tabs type the sign of the chosen constant (p. 55; own
   * choice). Where there is no room for it, Expression is too long is shown (p. 63).
   */
  #pressInConstantsMenu(key: Ti30xKey, isSecond: boolean): void {
    if (this.#leavesMenu(key, isSecond) || isSecond) {
      return;
    }

    const { tab, choice, item } = chooseInTabs(key, Constants.tabs(), this.#constantTab, this.#constantChoice);
    this.#constantTab = tab;
    this.#constantChoice = choice;
    if (item === null) {
      return;
    }

    this.#mode = 'Home';
    if (!this.#entry.type(EntrySymbol.ofConstant(Constants.all()[item]!))) {
      this.#showError('ExpressionTooLong');
    }
  }

  /**
   * CONVERSIONS works as RECALL VAR: enter, or the number of an item at once, opens its page (p. 56, 58, 59).
   * Everything else, also after 2nd, does nothing (own choice).
   */
  #pressInConversionsMenu(key: Ti30xKey, isSecond: boolean): void {
    if (this.#leavesMenu(key, isSecond) || isSecond) {
      return;
    }

    const count = UnitConversions.pages().length;
    if (key === 'Up') {
      this.#pageChoice = this.#pageChoice.up();
    } else if (key === 'Down') {
      this.#pageChoice = this.#pageChoice.down(count);
    } else {
      const page = key === 'Enter' ? this.#pageChoice.item : itemOf(key, count);
      if (page !== null) {
        this.#pageChoice = this.#pageChoice.moveTo(page);
        this.#conversionChoice = ConversionChoice.first;
        this.#mode = 'Conversions';
      }
    }
  }

  /**
   * A page of CONVERSIONS: the arrow keys choose, and enter types the conversion at the cursor (p. 58, 59), on an empty
   * line behind `ans`. ▲ in the first row goes back to CONVERSIONS; everything else does nothing (own choice).
   */
  #pressInConversions(key: Ti30xKey, isSecond: boolean): void {
    if (this.#leavesMenu(key, isSecond) || isSecond) {
      return;
    }

    const page = UnitConversions.pages()[this.#pageChoice.item]!;
    const choice = this.#conversionChoice;
    switch (key) {
      case 'Up':
        if (choice.row === 0) {
          this.#mode = 'ConversionsMenu';
        } else {
          this.#conversionChoice = choice.up();
        }

        break;
      case 'Down':
        this.#conversionChoice = choice.down(page.pairs.length);
        break;
      case 'Left':
        this.#conversionChoice = choice.left();
        break;
      case 'Right':
        this.#conversionChoice = choice.right();
        break;
      case 'Enter':
        this.#mode = 'Home';
        this.#typeAfterAnswer(page.at(choice.row, choice.column).text);
        break;
    }
  }

  /**
   * A highlighted cell of the data editor (p. 46): the arrow keys highlight another one, 2nd ▲ and 2nd ▼ the start and
   * the end of the list; enter opens the value in the edit line, delete removes the element, ◂▸≈ changes its form, and
   * sto→ opens the formula of the list. A key that types starts a new entry in the edit line.
   */
  #pressOnCell(key: Ti30xKey, isSecond: boolean): void {
    switch (combine(key, isSecond)) {
      case 'Up':
        this.#data.moveUp();
        break;
      case 'Down':
        this.#data.moveDown();
        break;
      case 'Left':
        this.#data.moveLeft();
        break;
      case 'Right':
        this.#data.moveRight();
        break;
      case '2nd Up':
        this.#data.moveToStart();
        break;
      case '2nd Down':
        this.#data.moveToEnd();
        break;
      case 'Enter':
        this.#openCell();
        break;
      case 'Delete':
        this.#data.delete();
        break;
      case 'Toggle':
        this.#toggleCell();
        break;
      case 'Store':
        this.#openFormula();
        break;
      case '2nd Left':
      case '2nd Right':
      case '2nd Delete':
        // There is no entry yet to move in or to insert into (own choice).
        break;
      default:
        this.#pressInEditor(key, isSecond);
        break;
    }
  }

  /**
   * The edit line while a cell is being changed: ▼, ▲, and enter take the value over (p. 46), and so do 2nd ▲ and 2nd
   * ▼; clear clears the line and, on an empty one, ends the editing (own choice). The other keys work as in an entry.
   */
  #pressInEditLine(key: Ti30xKey, isSecond: boolean): void {
    switch (combine(key, isSecond)) {
      case 'Enter':
      case 'Down':
        this.#takeOver(() => this.#data.moveDown());
        break;
      case 'Up':
        this.#takeOver(() => this.#data.moveUp());
        break;
      case '2nd Up':
        this.#takeOver(() => this.#data.moveToStart());
        break;
      case '2nd Down':
        this.#takeOver(() => this.#data.moveToEnd());
        break;
      case 'Clear':
        if (this.#editLine.isEmpty) {
          this.#endEditing();
        } else {
          this.#editLine.clear();
        }

        break;
      case 'Toggle':
        this.#type(Texts.toggle);
        break;
      default:
        this.#pressInEditor(key, isSecond);
        break;
    }
  }

  /**
   * The edit line while a formula is typed: enter calculates the list (p. 47); clear clears the line and, on an empty
   * one, goes back to the cell; ▲ and ▼ do nothing (own choice). data opens the menu NAMES (p. 46, 47). The other keys
   * work as for a cell.
   */
  #pressInFormula(key: Ti30xKey, isSecond: boolean): void {
    switch (combine(key, isSecond)) {
      case 'Enter':
        this.#takeOverFormula();
        break;
      case 'Up':
      case 'Down':
      case '2nd Up':
      case '2nd Down':
        break;
      case 'Data':
        this.#nameChoice = ListChoice.first;
        this.#mode = 'NamesMenu';
        break;
      default:
        this.#pressInEditLine(key, isSecond);
        break;
    }
  }

  /** What a highlighted cell and the edit line have in common. */
  #pressInEditor(key: Ti30xKey, isSecond: boolean): void {
    switch (combine(key, isSecond)) {
      case 'Data':
        // The menu opens on CLR (p. 35).
        this.#dataTab = DataMenu.clearTab;
        this.#dataChoice = ListChoice.first;
        this.#mode = 'DataMenu';
        break;
      case 'Mode':
        // The MODE menu goes to the home screen (p. 4).
        this.#closeEditor();
        this.#openModeMenu();
        break;
      default:
        this.#pressForEntry(key, isSecond);
        break;
    }
  }

  /**
   * The menu CLR, FORMULA, OPS works as the menu math (p. 35, 37, 47). An item of CLR clears its list and drops the
   * edit line; Add/Edit Frmla opens the formula of the highlighted column, and the items below it delete one formula or
   * all of them (p. 46). An item of OPS drops the edit line too and opens its page (own choice).
   */
  #pressInDataMenu(key: Ti30xKey, isSecond: boolean): void {
    if (isSecond) {
      return;
    }

    if (key === 'Clear') {
      this.#mode = 'Home';
      return;
    }

    const { tab, choice, item } = chooseInTabs(key, DataMenu.tabs(), this.#dataTab, this.#dataChoice);
    this.#dataTab = tab;
    this.#dataChoice = choice;
    if (item === null) {
      return;
    }

    switch (tab) {
      case DataMenu.clearTab:
        this.#endEditing();
        if (item < DataEditor.listCount) {
          this.#data.clear(item);
        } else {
          this.#data.clearAll();
        }

        break;
      case DataMenu.formulaTab:
        if (item === 0) {
          this.#openFormula();
        } else if (item <= DataEditor.listCount) {
          this.#data.clearFormula(item - 1);
        } else {
          this.#data.clearFormulas();
        }

        break;
      case DataMenu.operationsTab:
        this.#endEditing();
        this.#pages = new ListOperation(listOperationKinds[item]!);
        break;
    }

    this.#mode = 'Home';
  }

  /**
   * A page of OPS or of DISTR: ◀ and ▶ choose an item, ▲ and ▼ a row; enter sets the item, and on the last line it
   * calculates or stores (p. 41, 47, 48). clear goes back to the highlighted cell or to the home screen, after it has
   * emptied a field. Everything else does nothing outside of a field (own choice). In TABLE SETUP, table opens its menu
   * everywhere, and ▲ on the first row goes back to g(x).
   */
  #pressInPages(pages: SetupPages, key: Ti30xKey, isSecond: boolean): void {
    const field = pages.field;
    switch (combine(key, isSecond)) {
      case 'Clear':
        if (field !== null && (this.#typed === 'Field' ? this.#editLine.top : field.text).count > 0) {
          this.#editLine.clear();
          this.#typed = 'Field';
        } else {
          this.#closePages();
        }

        return;
      case 'Table':
        if (pages instanceof TableSetup) {
          this.#openTableMenu();
          return;
        }

        break;
      case 'Up':
        if (pages instanceof TableSetup && pages.row === 0) {
          this.#openFunction(Functions.count - 1);
        } else {
          this.#keepField(pages);
          pages.moveUp();
        }

        return;
      case 'Down':
        this.#keepField(pages);
        pages.moveDown();
        return;
      case 'Enter':
        if (pages.isOnAction) {
          this.#perform(pages);
        } else if (pages.isOnItems) {
          pages.set();
        } else {
          this.#keepField(pages);
          pages.moveDown();
        }

        return;
      case 'Left':
        if (field === null) {
          pages.moveLeft();
          return;
        }

        break;
      case 'Right':
        if (field === null) {
          pages.moveRight();
          return;
        }

        break;
    }

    if (field !== null) {
      this.#pressInField(pages, key, isSecond);
    } else if (pages.isBeforeFields && typesIntoField(key, isSecond)) {
      // A key that types, or a menu to type from, goes on to EXPR; one without a function stays (own choice).
      pages.moveDown();
      this.#pressInField(pages, key, isSecond);
      if (this.#mode === 'Home' && this.#editLine.isEmpty) {
        pages.moveUp();
      }
    }
  }

  /**
   * A field of a page, which works as the edit line of a cell. Until it is opened, its text stays: ◀ puts the cursor at
   * its end, ▶ before it, and what is typed first takes its place. mode, data, and the menu of the statistics do
   * nothing (own choice).
   */
  #pressInField(pages: SetupPages, key: Ti30xKey, isSecond: boolean): void {
    if (this.#typed === 'Nothing' && (key === 'Left' || key === 'Right' || key === 'Delete')) {
      if (!isSecond && key !== 'Delete') {
        this.#editLine.set(pages.field!.text.clone());
        this.#typed = 'Field';
        if (key === 'Right') {
          // Here a digit goes before the text and does not replace its first character.
          this.#editLine.moveToStart();
          this.#editLine.isInserting = true;
        }
      }

      return;
    }

    switch (combine(key, isSecond)) {
      case 'Up':
      case 'Down':
      case 'Data':
      case '2nd Up':
      case '2nd Down':
      case '2nd Data':
      case 'Mode':
        break;
      case 'Toggle':
        this.#type(Texts.toggle);
        break;
      default:
        this.#pressForEntry(key, isSecond);
        break;
    }
  }

  /** Puts the text of an opened field back into the page, before another row is chosen. */
  #keepField(pages: SetupPages): void {
    if (this.#typed === 'Field') {
      pages.field!.text = this.#editLine.top;
      this.#endEditing();
    }
  }

  /**
   * enter on the last line of a page. After an error, clear goes back to the page, and all lists stay as they were (own
   * choice). DONE stores the shown result, if a variable is set.
   */
  #perform(pages: SetupPages): void {
    this.#showErrorOf(() => {
      if (pages.result !== null) {
        this.#store(pages.result, pages.target);
        this.#closePages();
      } else if (pages instanceof ListOperation) {
        this.#performOperation(pages);
      } else if (pages instanceof DistributionSetup) {
        this.#calculateDistribution(pages);
      } else if (pages instanceof TableSetup) {
        this.#openTable(pages);
      }
    });
  }

  /**
   * A sort and a sequence go back to the data editor; a sum is shown first.
   * @throws Ti30xException The list cannot be sorted, filled, or summed.
   */
  #performOperation(operation: ListOperation): void {
    switch (operation.kind) {
      case 'Sum':
        operation.showResult(ListOperation.sum(this.#data.lists[operation.list]!));
        return;
      case 'Sequence':
        this.#data.replace(operation.list, () => ListOperation.sequence(
          operation.fields, (field, x, terms) => this.#evaluateEditLine(field, null, terms, x).result));
        break;
      default:
        this.#data.replace(operation.list, (list) => ListOperation.sort(list, operation.kind === 'SortDown'));
        break;
    }

    this.#closePages();
  }

  /**
   * A single value is shown; LIST and ALL fill their list and open the data editor on L1(1) (p. 41).
   * @throws Ti30xException The distribution cannot be calculated.
   */
  #calculateDistribution(distribution: DistributionSetup): void {
    const calculate = () =>
      distribution.calculate(this.#data.lists, (field) => this.#evaluateEditLine(field).result);
    const list = distribution.targetList;
    if (list !== null) {
      this.#data.replace(list, calculate);
      this.#closePages();
      this.#openEditor();
    } else {
      distribution.showResult(calculate()[0]!);
    }
  }

  #closePages(): void {
    if (this.#pages instanceof TableSetup) {
      // It keeps its texts, also an emptied one (own choice).
      this.#keepField(this.#pages);
    }

    this.#endEditing();
    this.#pages = null;
  }

  /** The menu opens on its first item, as RECALL VAR (own choice). */
  #openTableMenu(): void {
    this.#entry.isInserting = false;
    this.#tableChoice = ListChoice.first;
    this.#mode = 'TableMenu';
  }

  /**
   * FUNCTION TABLE works as RECALL VAR: 1 opens the page of f(x), 2 and 3 type f( and g( (p. 49, 51). On a page of OPS
   * or DISTR and on that of the stored operation, 1 does nothing (own choice).
   */
  #pressInTableMenu(key: Ti30xKey, isSecond: boolean): void {
    if (this.#leavesMenu(key, isSecond) || isSecond) {
      return;
    }

    const count = 1 + Functions.count;
    if (key === 'Up') {
      this.#tableChoice = this.#tableChoice.up();
      return;
    }

    if (key === 'Down') {
      this.#tableChoice = this.#tableChoice.down(count);
      return;
    }

    const item = key === 'Enter' ? this.#tableChoice.item : itemOf(key, count);
    if (item === null) {
      return;
    }

    const pages = this.#pages;
    if (item === 0) {
      if ((pages === null || pages instanceof TableSetup)
        && this.#opened !== 'Operation' && this.#opened !== 'Expression') {
        this.#mode = 'Home';
        this.#openFunction(0);
      }

      return;
    }

    this.#mode = 'Home';

    // Where nothing can be typed, the menu only closes (own choice).
    if (pages !== null ? pages.field !== null : this.#table === null || this.#table.canType) {
      this.#type(EntrySymbol.ofFunction(item - 1));
    }
  }

  /** Opens the page of f(x) or g(x) with the cursor at the start of its text (p. 40, 50), and leaves what was open. */
  #openFunction(index: number): void {
    this.#closeEditor();
    this.#homeEntry.isInserting = false;
    this.#opened = 'Function';
    this.#function = index;
    this.#typed = 'Text';
    this.#editLine.set(this.#functions.at(index).clone());
    this.#editLine.moveToStart();
  }

  /**
   * The page of f(x), g(x), or the stored operation, an entry in the set mode: enter and ▼ go on (p. 40, 44, 50, 51), ▲
   * goes back, both first inside a template; clear empties the text and stays (p. 45, 50). mode, data, and the menu of
   * the statistics do nothing (own choice).
   */
  #pressOnTextPage(key: Ti30xKey, isSecond: boolean): void {
    switch (combine(key, isSecond)) {
      case 'Down':
        if (this.#editLine.moveDown()) {
          this.#editLine.isInserting = false;
        } else {
          this.#goOnFromTextPage();
        }

        break;
      case 'Enter':
        this.#goOnFromTextPage();
        break;
      case 'Up':
        if (this.#editLine.moveUp()) {
          this.#editLine.isInserting = false;
        } else if (this.#opened === 'Function' && this.#function > 0) {
          this.#openFunction(this.#function - 1);
        } else if (this.#opened === 'Expression' && this.#asked !== null) {
          // ▲ goes back to the question before, and from the first one to the page (own choice of story 23).
          if (this.#asked === 0) {
            this.#showExpressionPage();
          } else {
            this.#ask(this.#asked - 1);
          }
        }

        break;
      case 'Clear':
        // A question that clear or delete changed no longer keeps its value (own choice of story 23).
        this.#editLine.clear();
        this.#offeredText = null;
        break;
      case 'Delete':
        this.#editLine.delete();
        this.#offeredText = null;
        break;
      case 'Toggle':
        this.#type(Texts.toggle);
        break;
      case 'Data':
      case '2nd Up':
      case '2nd Down':
      case '2nd Data':
      case 'Mode':
        break;
      default:
        this.#pressForEntry(key, isSecond);
        break;
    }
  }

  #goOnFromTextPage(): void {
    if (this.#opened === 'Expression') {
      this.#confirmOnExpression();
    } else if (this.#opened === 'Operation') {
      this.#storeOperation();
    } else if (this.#function < Functions.count - 1) {
      this.#openFunction(this.#function + 1);
    } else {
      this.#openTableSetup();
    }
  }

  /** Opens the page `op=` with the cursor at the start of the stored text (p. 44; own choice). */
  #openOperation(): void {
    this.#homeEntry.isInserting = false;
    this.#opened = 'Operation';
    this.#typed = 'Text';
    this.#editLine.set(this.#operation.clone());
    this.#editLine.moveToStart();
  }

  /**
   * enter on the page `op=` stores its text without a check and says so (p. 44); an empty one removes the operation
   * without a message (own choice).
   */
  #storeOperation(): void {
    this.#operation = this.#editLine.top.clone();
    this.#isOperationNew = true;
    this.#closeEditor();
    this.#mode = this.#operation.count > 0 ? 'OperationSet' : 'Home';
  }

  /**
   * 2nd [op] evaluates the entry with the operation behind it, on an empty line `ans` with its full value; there the
   * line shows the last result in the place of this `ans` (p. 44; own choice). If a line would get too long, the entry
   * stays.
   */
  #applyOperation(): void {
    this.#entry.isInserting = false;
    if (this.#operation.count === 0) {
      this.#showError('OperationNotDefined');
      return;
    }

    const followsResult = this.#entry.isEmpty;
    const before = followsResult ? new Row(new EntrySymbol(Texts.answer)) : this.#entry.top;
    const shown = followsResult ? StoredOperation.enclose(this.#shownAnswer, this.#operation.at(0)) : before;

    // In one line, a power needs its base before it to find the place of its parentheses.
    const entry = this.#inSetFormat(StoredOperation.append(before, this.#operation));
    const line = this.#inSetFormat(StoredOperation.append(shown, this.#operation));
    if (Math.max(entry.size, line.size) > Entry.largestSize) {
      this.#showError('ExpressionTooLong');
      return;
    }

    const last = this.#history.at(-1)?.count ?? null;
    const count = followsResult && !this.#isOperationNew && last !== null ? last + 1 : 1;
    this.#evaluate(entry, withParentheses(line, followsResult ? shown.count : 0), count);
  }

  /**
   * 2nd [expr-eval] opens the page `Expr=` with the marked entry or result of the history, else with the entry of the
   * home screen, else with the expression of the last time (p. 54, 55). The entry moves there and waits for 2nd [quit];
   * the cursor stands at the end (own choice of story 23).
   * @param marked The marked entry or result of the history; null if the history is not open.
   */
  #openExpression(marked: Row | null): void {
    this.#homeEntry.isInserting = false;
    this.#takenEntry = this.#homeEntry.isEmpty ? null : this.#homeEntry.top.clone();
    const text = this.#inSetFormat(this.#takenEntry ?? this.#expression);
    this.#homeEntry.clear();
    this.#opened = 'Expression';
    this.#typed = 'Text';
    this.#asked = null;
    this.#editLine.clear();
    if (marked === null) {
      this.#editLine.set(text);
    } else {
      this.#showErrorOf(() => this.#refuse(this.#editLine.paste(this.#forPaste(marked))));
    }

    this.#editLine.moveToEnd();
  }

  /** The page `Expr=` with the confirmed expression, the cursor at its end. */
  #showExpressionPage(): void {
    this.#asked = null;
    this.#editLine.set(this.#inSetFormat(this.#expression));
    this.#editLine.moveToEnd();
  }

  /**
   * enter or ▼ on the page `Expr=` asks for the variables of the expression (p. 54); on a question, it stores the value
   * and asks for the next variable, or evaluates the expression after the last one (p. 55). An error keeps the question
   * (own choice of story 23).
   */
  #confirmOnExpression(): void {
    this.#editLine.isInserting = false;
    const asked = this.#asked;
    if (asked === null) {
      // An empty page does nothing; → gives Syntax before any question (own choice of story 23).
      if (this.#editLine.isEmpty) {
        return;
      }

      this.#expression = this.#editLine.top.clone();
      const items = this.#expression.descendants();
      if (items.some((item) => isText(item, Texts.store))) {
        this.#showError('Syntax');
        return;
      }

      // Each variable once, in the order of RECALL VAR, also those in the fields of templates.
      this.#askedNames = [...Texts.variables].filter((name) => items.some((item) => isText(item, name))).join('');
      if (this.#askedNames === '') {
        this.#evaluateExpression();
      } else {
        this.#ask(0);
      }

      return;
    }

    try {
      this.#storeAsked(this.#askedNames[asked]!);
    } catch (exception) {
      this.#showError(errorOf(exception));
      return;
    }

    if (asked + 1 < this.#askedNames.length) {
      this.#ask(asked + 1);
    } else {
      this.#evaluateExpression();
    }
  }

  /**
   * The question of a variable, with its stored value in its exact form and the cursor at its end (p. 54; own choice of
   * story 23).
   */
  #ask(index: number): void {
    this.#asked = index;
    const value = this.#variables[Texts.variables.indexOf(this.#askedNames[index]!)]!;
    this.#editLine.set(this.#inSetFormat(value.shown));
    this.#editLine.moveToEnd();
    this.#editLine.isInserting = false;
    this.#offeredText = this.#editLine.top.toText();
  }

  /**
   * Evaluates the value of the question with the values stored now, and stores it as sto→ does. An offered value that
   * was not changed, and that neither clear nor delete touched, stays as it is, with all of its digits (own choice of
   * story 23).
   * @throws Ti30xException Syntax for an empty value, →, or a conversion; or the error of the value.
   */
  #storeAsked(variable: string): void {
    const value = this.#editLine.top;
    if (value.count > 0 && value.toText() === this.#offeredText) {
      return;
    }

    if (value.count === 0 || value.descendants().some(
      (item) => isText(item, Texts.store) || (item instanceof EntrySymbol && item.isConversion))) {
      throw new Ti30xException('Syntax');
    }

    // A value may be complex (Own choices of story 5: Pages of the home screen).
    const { result } = Evaluator.evaluate(
      value, this.#answer, (name) => this.#valueOf(name), this.#settings.angle, this.#random,
      this.#last?.isMixed ?? false, false, this.#statistics?.values ?? null, null, null, this.#functions,
      this.#settings.complex);
    this.#store(result, new EntrySymbol(variable));
  }

  /**
   * Closes the page and evaluates the expression on the home screen as enter does (p. 55): the line goes into the
   * history and sets `ans`, and after an error the expression stands in the entry line. The taken entry is gone then.
   */
  #evaluateExpression(): void {
    const entry = this.#inSetFormat(this.#expression);
    this.#takenEntry = null;
    this.#closeEditor();
    this.#evaluate(entry, withParentheses(entry.clone()));
  }

  /** TABLE SETUP opens on Start, with what was set before (p. 50, 51). */
  #openTableSetup(): void {
    this.#closeEditor();
    this.#tableSetup.moveToStart();
    this.#pages = this.#tableSetup;
  }

  /**
   * enter on CALC (p. 50); after an error, clear goes back to TABLE SETUP.
   * @throws Ti30xException The functions, Start, or Step cannot be evaluated.
   */
  #openTable(setup: TableSetup): void {
    const table = setup.createTable(
      this.#functions, (field) => this.#evaluateEditLine(field).result,
      (index, x, terms) => this.#valueAt(index, x, terms));
    this.#closeEditor();
    this.#opened = 'Table';
    this.#table = table;
  }

  /**
   * The value of f or g at an x of the table, as f(x) in an entry; null if it has none there (own choice).
   * @throws Ti30xException Break or Expression is too long, which are no matter of a single cell (own choice).
   */
  #valueAt(index: number, x: Value, terms: TermCount): Ti30xResult | null {
    try {
      return this.#evaluateEditLine(Functions.callOf(index), null, terms, x).result;
    } catch (exception) {
      const error = errorOf(exception);
      if (error === 'Break' || error === 'ExpressionTooLong') {
        throw exception;
      }

      return null;
    }
  }

  /**
   * The table: the arrow keys highlight another cell, ◂▸≈ changes the form of its value (p. 49), and clear goes back to
   * TABLE SETUP (p. 50). Only an x of `x = ?` can be typed, opened with enter, or deleted; everything else does nothing
   * (own choice).
   */
  #pressInTable(table: FunctionTable, key: Ti30xKey, isSecond: boolean): void {
    if (this.#typed === 'Cell') {
      this.#pressInTypedX(table, key, isSecond);
      return;
    }

    switch (combine(key, isSecond)) {
      case 'Up':
        this.#showErrorOf(() => table.moveUp());
        break;
      case 'Down':
        this.#showErrorOf(() => table.moveDown());
        break;
      case 'Left':
        table.moveLeft();
        break;
      case 'Right':
        table.moveRight();
        break;
      case 'Clear':
        this.#openTableSetup();
        break;
      case 'Toggle':
        this.#showErrorOf(() => table.toggle());
        break;
      case 'Table':
        this.#openTableMenu();
        break;
      case 'Enter':
        if (table.canType) {
          this.#openValue(table.value);
        }

        break;
      case 'Delete':
        if (table.canType) {
          table.delete();
        }

        break;
      case '2nd Up':
      case '2nd Down':
      case '2nd Left':
      case '2nd Right':
      case '2nd Delete':
      case 'Data':
      case '2nd Data':
      case 'Mode':
        break;
      default:
        if (table.canType) {
          this.#pressForEntry(key, isSecond);
        }

        break;
    }
  }

  /** Shows the error of an action, which has then changed nothing. */
  #showErrorOf(action: () => void): void {
    try {
      action();
    } catch (exception) {
      this.#showError(errorOf(exception));
    }
  }

  /**
   * An x while it is typed: ▼, ▲, and enter take it over, and behind the third one the highlight stays (p. 51). clear
   * empties the line and, on an empty one, goes back to TABLE SETUP (own choice).
   */
  #pressInTypedX(table: FunctionTable, key: Ti30xKey, isSecond: boolean): void {
    switch (combine(key, isSecond)) {
      case 'Enter':
      case 'Down':
        this.#takeOverX(table, () => table.moveDown());
        break;
      case 'Up':
        this.#takeOverX(table, () => table.moveUp());
        break;
      case 'Clear':
        if (this.#editLine.isEmpty) {
          this.#openTableSetup();
        } else {
          this.#editLine.clear();
        }

        break;
      case 'Toggle':
        this.#type(Texts.toggle);
        break;
      case '2nd Up':
      case '2nd Down':
      case 'Data':
      case '2nd Data':
      case 'Mode':
        break;
      default:
        this.#pressForEntry(key, isSecond);
        break;
    }
  }

  /**
   * Calculates the row of the typed x. An empty line, or an opened x that was not changed, leaves the row as it was. A
   * table stores nothing, so → gives Syntax; after an error, the line and the row stay (own choice).
   */
  #takeOverX(table: FunctionTable, move: () => void): void {
    this.#editLine.isInserting = false;
    try {
      if (!this.#editLine.isEmpty && this.#editLine.top.toText() !== this.#openedText) {
        const { result, store } = this.#evaluateEditLine(this.#editLine.top);
        if (store !== null) {
          throw new Ti30xException('Syntax');
        }

        table.put(result);
      }
    } catch (exception) {
      this.#showError(errorOf(exception));
      return;
    }

    this.#endEditing();
    move();
  }

  /**
   * NAMES: ▲ and ▼ choose, enter or the number of an item types the name of its list into the formula (p. 46, 47);
   * clear goes back to the formula. Everything else does nothing (own choice).
   */
  #pressInNamesMenu(key: Ti30xKey, isSecond: boolean): void {
    if (isSecond || key === 'Left' || key === 'Right') {
      return;
    }

    if (key === 'Clear') {
      this.#mode = 'Home';
      return;
    }

    const { choice, item } = chooseInTabs(key, DataMenu.names(), 0, this.#nameChoice);
    this.#nameChoice = choice;
    if (item !== null) {
      this.#mode = 'Home';
      this.#type(EntrySymbol.ofList(item));
    }
  }

  /**
   * The menu STAT-REG, DISTR works as the menu math, but goes round at its ends (p. 40; own choice). StatVars shows the
   * last values, every other item of STAT-REG its setup screen, and an item of DISTR its pages.
   */
  #pressInStatMenu(key: Ti30xKey, isSecond: boolean): void {
    if (this.#leavesMenu(key, isSecond) || isSecond) {
      return;
    }

    const { tab, choice, item } = chooseInTabs(key, StatMenu.tabs(), this.#statTab, this.#statChoice, true);
    this.#statTab = tab;
    this.#statChoice = choice;
    if (item === null) {
      return;
    }

    if (tab !== StatMenu.statisticsTab) {
      this.#pages = new DistributionSetup(distributionKinds[item]!);
      this.#mode = 'Home';
      return;
    }

    if (item === StatMenu.values) {
      if (this.#statistics === null) {
        this.#showStatError('NothingCalculated');
      } else {
        this.#openStatVars();
      }

      return;
    }

    this.#statSetup = new StatSetup(item >= StatMenu.firstRegression
      ? Regression.all()[item - StatMenu.firstRegression]!
      : item === StatMenu.twoVariables);
    this.#mode = 'StatSetup';
  }

  /**
   * The setup screen: ◀ and ▶ choose an item, ▲ and ▼ a row, enter sets the item, and on CALC it calculates (p. 35 to
   * 40). Everything else does nothing (own choice).
   */
  #pressInStatSetup(key: Ti30xKey, isSecond: boolean): void {
    if (this.#leavesMenu(key, isSecond) || isSecond) {
      return;
    }

    switch (key) {
      case 'Left':
        this.#statSetup.moveLeft();
        break;
      case 'Right':
        this.#statSetup.moveRight();
        break;
      case 'Up':
        this.#statSetup.moveUp();
        break;
      case 'Down':
        this.#statSetup.moveDown();
        break;
      case 'Enter':
        if (this.#statSetup.isOnCalc) {
          this.#calculateStatistics();
        } else {
          this.#statSetup.set();
        }

        break;
    }
  }

  /**
   * The values, and the equation for the function of RegEQ→, in the form of the set mode (own choice). If the lists
   * cannot be calculated, the values and the function of before stay.
   */
  #calculateStatistics(): void {
    try {
      const setup = this.#statSetup;
      const values = setup.calculate(this.#data.lists);
      this.#statistics = { title: setup.resultTitle, values };
      if (setup.target !== null) {
        this.#functions.setAt(setup.target, this.#inSetFormat(setup.write(values)));
      }

      this.#openStatVars();
    } catch (exception) {
      this.#showStatError(errorOf(exception));
    }
  }

  /**
   * StatVars: ▲ and ▼ go through the values and round their ends (p. 36); enter, or the number of a value at once,
   * types its name (p. 35); data opens the editor (p. 37), 2nd [stat-reg/distr] the menu. Everything else does nothing
   * (own choice).
   */
  #pressInStatVars(key: Ti30xKey, isSecond: boolean): void {
    if (this.#leavesMenu(key, isSecond)) {
      return;
    }

    if (isSecond) {
      if (key === 'Data') {
        this.#openStatMenu();
      }

      return;
    }

    const values = this.#statistics!.values.values;
    if (key === 'Data') {
      this.#mode = 'Home';
      this.#openEditor();
    } else if (key === 'Up') {
      this.#statValue = this.#statValue.upRound(values.length);
    } else if (key === 'Down') {
      this.#statValue = this.#statValue.downRound(values.length);
    } else {
      const item = key === 'Enter' ? this.#statValue.item : itemOf(key, values.length);
      if (item !== null) {
        this.#mode = 'Home';
        this.#type(EntrySymbol.ofStatistics(values[item]!.name));
      }
    }
  }

  /** clear and 2nd [quit] go from most menus and their screens back to the entry as it was (own choice). */
  #leavesMenu(key: Ti30xKey, isSecond: boolean): boolean {
    if (isSecond ? key !== 'Mode' : key !== 'Clear') {
      return false;
    }

    this.#mode = 'Home';
    return true;
  }

  /**
   * The menu opens on STAT-REG (p. 35). It leaves the data editor, as mode does; insert stays on at home, as for the
   * menu math (own choice).
   */
  #openStatMenu(): void {
    this.#closeEditor();
    this.#statTab = StatMenu.statisticsTab;
    this.#statChoice = ListChoice.first;
    this.#mode = 'StatMenu';
  }

  #openStatVars(): void {
    this.#statValue = ListChoice.first;
    this.#mode = 'StatVars';
  }

  #showStatError(error: Ti30xError): void {
    this.#showError(error);
    this.#isStatError = true;
  }

  /** data opens the editor on L1(1) (p. 37), and ends insert on the home screen (own choice). */
  #openEditor(): void {
    this.#homeEntry.isInserting = false;
    this.#data.moveToFirstCell();
    this.#opened = 'Editor';
  }

  /**
   * enter on an element opens its value at the end of the edit line: an exact one in one line, a decimal one as NORMAL
   * and FLOAT show it, as RECALL VAR pastes it (own choice). On the dashes it does nothing.
   */
  #openCell(): void {
    this.#openValue(this.#data.value);
  }

  /** The same for an x of the table; an empty cell stays closed. */
  #openValue(value: Ti30xResult | null): void {
    if (value !== null) {
      this.#editLine.set(ClassicForm.of(value.shown));
      this.#openedText = this.#editLine.top.toText();
      this.#typed = 'Cell';
    }
  }

  /**
   * Opens the formula of the highlighted column with the cursor at its end, or an empty line (p. 47); an unfinished
   * entry of a cell is dropped (own choice).
   */
  #openFormula(): void {
    this.#endEditing();
    const formula = this.#data.formula;
    if (formula !== null) {
      this.#editLine.set(formula.entry.clone());
    }

    this.#typed = 'Formula';
  }

  /**
   * Gives the highlighted column the typed formula; an empty line deletes the one that is there. After an error, the
   * list and its formula stay, and so does the edit line (own choice).
   */
  #takeOverFormula(): void {
    this.#editLine.isInserting = false;
    this.#showErrorOf(() => {
      if (this.#editLine.isEmpty) {
        this.#data.clearFormula(this.#data.list);
      } else {
        this.#data.setFormula(new ListFormula(this.#editLine.top));
      }

      this.#endEditing();
    });
  }

  /**
   * The values of a formula, of which the last one goes into the variable behind → (p. 46). An error comes before
   * anything is stored; only the random numbers that were given are not taken back (own choice).
   * @throws Ti30xException The formula cannot be calculated.
   */
  #calculateList(formula: ListFormula): readonly Ti30xResult[] {
    const { values, store } = formula.calculate(
      this.#data.lists, (elements, terms) => this.#evaluateEditLine(formula.entry, elements, terms));
    const last = values.at(-1);
    if (last !== undefined) {
      this.#store(last, store);
    }

    return values;
  }

  /**
   * Evaluates the entry of a cell, a formula for one row, or a field of a page.
   * @param x The value of x for an element of a sequence, which hides the stored one; nothing is stored.
   * @throws Ti30xException The entry cannot be evaluated.
   */
  #evaluateEditLine(
    entry: Row, elements: ((list: number) => Value) | null = null, terms: TermCount | null = null,
    x: Value | null = null,
  ): Evaluated {
    const evaluated = Evaluator.evaluate(
      entry, this.#answer, (name) => (name === Texts.runningVariable && x !== null ? x : this.#valueOf(name)),
      this.#settings.angle, this.#random, this.#last?.isMixed ?? false, true, null, elements, terms, this.#functions,
      this.#settings.complex);

    // Cells, formulas, fields, and the table take only real numbers (Own choices of story 5: Input must be Real).
    if (evaluated.result.value.isComplex) {
      throw new Ti30xException('InputMustBeReal');
    }

    return evaluated;
  }

  /** ◂▸≈ on a cell changes its form, which it keeps (p. 8, 46). */
  #toggleCell(): void {
    const value = this.#data.value;
    if (value !== null) {
      this.#showErrorOf(() => this.#data.put(Ti30xResult.toggle(value)));
    }
  }

  /**
   * Puts the value of the edit line into the highlighted cell, ends the editing, and highlights another cell. An empty
   * line, or an opened value that was not changed, leaves the cell as it was (own choice). `ans`, the history, and the
   * last result stay. If the entry cannot be evaluated, its error is shown, and the list and the edit line stay. In a
   * list with a formula, only →v behind an opened value has an effect (p. 49; own choice).
   */
  #takeOver(move: () => void): void {
    this.#editLine.isInserting = false;
    try {
      const value = this.#data.value;
      const target = value === null ? null : this.#storeBehindOpenedValue();
      if (value !== null && target !== null) {
        // The line shows 10 digits of the value, but all of them are stored; the cell keeps it.
        this.#store(value, target);
      } else if (!this.#data.isProtected && !this.#editLine.isEmpty
        && this.#editLine.top.toText() !== this.#openedText) {
        const { result, store } = this.#evaluateEditLine(this.#editLine.top);
        this.#store(result, store);
        this.#data.put(result);
      }
    } catch (exception) {
      this.#showError(errorOf(exception));
      return;
    }

    this.#endEditing();
    move();
  }

  /** The variable or rand behind →, if nothing else was added to a value that enter opened; else null. */
  #storeBehindOpenedValue(): EntrySymbol | null {
    const top = this.#editLine.top;
    const target = top.items.at(-1);
    return this.#openedText !== null && top.count >= 2 && isText(top.at(top.count - 2), Texts.store)
      && target instanceof EntrySymbol && (target.isVariable || target.text === Texts.random)
      && top.toText() === `${this.#openedText}${Texts.store}${target.text}`
      ? target
      : null;
  }

  /** Drops the edit line; its cell is highlighted again. */
  #endEditing(): void {
    this.#editLine.clear();
    this.#openedText = null;
    this.#typed = 'Nothing';
  }

  /**
   * Goes to the home screen from the data editor, a page, or the table. An entry of a cell that is not finished is
   * dropped, and the lists stay (own choice; p. 46); a function and TABLE SETUP keep their texts.
   */
  #closeEditor(): void {
    if (this.#opened === 'Function') {
      this.#functions.setAt(this.#function, this.#editLine.top);
    } else if (this.#opened === 'Expression' && this.#takenEntry !== null) {
      // The page gives the entry back (own choice of story 23).
      this.#homeEntry.set(this.#takenEntry);
    }

    this.#takenEntry = null;
    this.#asked = null;
    this.#offeredText = null;
    this.#closePages();
    this.#opened = 'Home';
    this.#table = null;
  }

  /** The menu opens on DEGREE (p. 28). */
  #openModeMenu(): void {
    this.#entry.isInserting = false;
    this.#modeRow = 0;
    this.#modeItem = 0;
    this.#mode = 'ModeMenu';
  }

  /**
   * Types an item of the menu math, COMPLEX, or the number bases at the cursor: abs, sum, and prod as templates in
   * MATHPRINT (p. 21, 22).
   */
  #typeItem(item: MathItem): void {
    this.#mode = 'Home';
    if (item.createTemplate !== null && !this.#typesClassic) {
      this.#refuse(this.#entry.put(item.createTemplate()));
    } else if (item.followsAnswer) {
      this.#typeAfterAnswer(item.text);
    } else {
      this.#type(item.text);
    }
  }

  /** Each variable is 0 at the start, after CLEAR VAR, and after a reset (p. 6, 11, 12). */
  #clearVariables(): void {
    this.#variables = this.#variables.map(() => Ti30xResult.zero);
  }

  #valueOf(variable: string): Value {
    return this.#variables[Texts.variables.indexOf(variable)]!.answer;
  }

  /**
   * 2nd [reset] 2 sets the default modes and clears the variables, the lists with their formulas, the statistics, the
   * functions with TABLE SETUP, the stored operation, pending operations, the history, and `ans` (p. 11).
   */
  #reset(): void {
    this.#closeEditor();
    this.#homeEntry.clear();
    this.#load(newKeptState(this.#random.state));
    this.#mode = 'MemoryCleared';
  }

  /**
   * Takes over a kept state, or that of a reset; only the start passes on the random numbers. The earlier lines are
   * hidden, as after 2nd [off]. `ans` and the result for ◂▸≈ follow from the newest line, which has set them.
   */
  #load(kept: KeptState): void {
    this.#settings = kept.settings;
    this.#variables = [...kept.variables];
    this.#history.splice(0, this.#history.length, ...kept.history);
    this.#shownFrom = this.#history.length;
    this.#last = this.#history.at(-1)?.result ?? null;
    this.#answer = this.#last?.answer ?? Value.exact(Rational.zero);
    this.#shownAnswer = this.#last?.shown ?? Ti30xResult.digitRow('0');
    this.#data.restore(kept.lists);
    this.#statistics = kept.statistics;
    for (let i = 0; i < Functions.count; i++) {
      this.#functions.setAt(i, kept.functions[i]!);
    }

    this.#tableSetup = new TableSetup(kept.table);
    this.#operation = kept.operation;
    this.#isOperationNew = kept.isOperationNew;
    this.#expression = kept.expression;
  }

  #type(text: string): void {
    this.#refuse(this.#entry.type(text));
  }

  /** An operator at the start of an entry puts `ans` before it (p. 8). */
  #typeAfterAnswer(text: string): void {
    this.#putAnswerFirst();
    this.#type(text);
  }

  /**
   * Not on the page of the stored operation, whose text comes behind something (p. 44, 45), nor on that of the
   * expression evaluation (own choice of story 23).
   */
  #putAnswerFirst(): void {
    if (this.#entry.isEmpty && this.#opened !== 'Operation' && this.#opened !== 'Expression') {
      this.#entry.type(Texts.answer);
    }
  }

  /** A refused key makes the cursor chequered (D14). */
  #refuse(isDone: boolean): void {
    if (!isDone) {
      this.#cursorFull = true;
    }
  }

  #openHistory(): void {
    if (this.#history.length > 0) {
      this.#mode = 'History';
      this.#marked = 0;
      this.#shownFrom = 0;
    }
  }

  get #isEntryMarked(): boolean {
    return this.#marked % 2 === 1;
  }

  /**
   * The marked entry or result of the history. A result is pasted as it is shown (own choice): a fraction, a root, or
   * π.
   */
  get #markedContent(): Row {
    const pair = this.#history[this.#history.length - 1 - Math.floor(this.#marked / 2)]!;
    return this.#isEntryMarked ? pair.entry : pair.result.shown;
  }

  /** enter in the history pastes the marked entry or result at the cursor. */
  #paste(): void {
    this.#showErrorOf(() => this.#refuse(this.#entry.paste(this.#forPaste(this.#markedContent))));
  }

  /**
   * In CLASSIC and in the edit line of the data editor, everything comes into the entry in one line, with parentheses
   * where the items beside the cursor would change its value; in MATHPRINT, a line of Classic stays as it is (own
   * choice).
   */
  #forPaste(content: Row): Row {
    return this.#typesClassic ? ClassicForm.of(content, this.#entry.row, this.#entry.place) : content;
  }

  /**
   * The steps of a multi-tap key in their order; the first one follows the last one: π, e, i (p. 6, 20, 29, D25), x to
   * d (p. 6, 12, D27), a function with its inverse and their hyperbolic forms (p. 6, 26, 28), ln, log, and logBASE, the
   * powers of e and 10 (p. 6, 29), and !, nCr, and nPr (p. 6, 42). logBASE and the powers are templates in MATHPRINT
   * and functions in CLASSIC.
   */
  #cycle(key: Ti30xKey): readonly Item[] {
    switch (key) {
      case 'Pi':
        return symbols(Texts.pi, Texts.euler, Texts.imaginary);
      case 'Variable':
        return symbols(...Texts.variables);
      case 'Sine':
        return symbols('sin(', 'sin⁻¹(', 'sinh(', 'sinh⁻¹(');
      case 'Cosine':
        return symbols('cos(', 'cos⁻¹(', 'cosh(', 'cosh⁻¹(');
      case 'Tangent':
        return symbols('tan(', 'tan⁻¹(', 'tanh(', 'tanh⁻¹(');
      case 'Logarithm':
        return this.#typesClassic
          ? symbols(Texts.naturalLogarithm, Texts.commonLogarithm, Texts.logarithmToBase)
          : [...symbols(Texts.naturalLogarithm, Texts.commonLogarithm), new LogarithmTemplate(new Row(), new Row())];
      case 'PowerOfE':
        return this.#typesClassic
          ? symbols(Texts.powerOfE, Texts.powerOfTen)
          : [new ExponentialTemplate(false, new Row()), new ExponentialTemplate(true, new Row())];
      case 'Probability':
        return symbols(Texts.factorial, Texts.combinations, Texts.permutations);
      default:
        throw new RangeError(`${key} is no multi-tap key`);
    }
  }

  /**
   * The multi-tap: the key again puts the next step of its cycle in the place of the one just typed. A template that is
   * refused leaves it there and ends the multi-tap (own choice).
   */
  #tap(key: Ti30xKey): void {
    const cycle = this.#cycle(key);
    const typed = this.#entry.justTyped?.toText();
    const place = cycle.findIndex((item) => item.toText() === typed);
    if (place < 0) {
      this.#pressForEntry(key, false);
      return;
    }

    this.#refuse(this.#entry.replaceJustTyped(cycle[(place + 1) % cycle.length]!));
    this.#multiTap = this.#cursorFull ? null : key;
  }

  /**
   * ◂▸≈ on an empty line: a new line with the last result as it is shown and ◂▸, and its other form as the result,
   * which becomes `ans` (p. 8, D18, D19). Before the first result it does nothing (own choice). In HEX, BIN, and OCT, a
   * result with a sign is shown again, and any other one in this base (own choices of story 24).
   */
  #toggleLast(): void {
    const last = this.#last;
    if (last === null) {
      return;
    }

    this.#showErrorOf(() => {
      const toggled = this.#settings.base === 'Decimal'
        ? Ti30xResult.toggle(last)
        : last.base === null ? Ti30xResult.inBase(last.value, this.#settings.base) : last;
      const entry = this.#inSetFormat(last.shown);
      entry.add(new EntrySymbol(Texts.toggle));
      this.#addToHistory(entry, toggled);
    });
  }

  /**
   * Only here a result takes the form of the modes, so that earlier lines keep theirs (p. 18). `ans` and the variables
   * keep the full value (p. 4).
   * @param count The counter of 2nd [op]; null for every other line.
   */
  #addToHistory(entry: Row, evaluated: Ti30xResult, count: number | null = null): void {
    const formatted = evaluated.in(this.#settings.format);
    const result = formatted.with({ shown: this.#inSetFormat(formatted.shown) });
    this.#history.push({ entry, result, isClassic: this.#settings.isClassic, count });
    if (this.#history.length > Ti30xCalculator.historyLength) {
      this.#history.shift();
      this.#shownFrom = Math.max(0, this.#shownFrom - 1);
    }

    this.#answer = result.answer;
    this.#last = result;
    this.#shownAnswer = result.shown;
  }

  /** A copy of the row, in one line if CLASSIC is set. */
  #inSetFormat(row: Row): Row {
    return this.#settings.isClassic ? ClassicForm.of(row) : row.clone();
  }

  /** enter evaluates the entry; on an empty line, the last entry again (p. 18). */
  #evaluateEntry(): void {
    if (this.#entry.isEmpty) {
      const last = this.#history.at(-1);
      if (last === undefined) {
        return;
      }

      this.#entry.set(this.#inSetFormat(last.entry));
    }

    this.#evaluate(this.#entry.top, withParentheses(this.#entry.top.clone()));
  }

  /**
   * Evaluates an entry of the home screen and adds it to the history. After an error it stands in the entry line (D9),
   * but one that is too long does not take the place of what was typed (own choice of story 21).
   * @param line The entry as the history shows it.
   * @param count The counter of 2nd [op], if this key evaluates.
   */
  #evaluate(entry: Row, line: Row, count: number | null = null): void {
    try {
      const { result, store } = Evaluator.evaluate(
        entry, this.#answer, (name) => this.#valueOf(name), this.#settings.angle, this.#random,
        this.#last?.isMixed ?? false, false, this.#statistics?.values ?? null, null, null, this.#functions,
        this.#settings.complex, this.#settings.base);

      this.#store(result, store);
      this.#addToHistory(line, result, count);

      // Only a result of 2nd [op] starts the count; after an error, a new operation is still new.
      this.#isOperationNew &&= count === null;
      this.#entry.clear();
    } catch (exception) {
      const error = errorOf(exception);
      if (error !== 'ExpressionTooLong') {
        this.#entry.set(entry);
      }

      this.#showError(error);
    }
  }

  /**
   * →v stores the result into v, and the line shows it as its result (p. 12); →rand starts the random numbers there (p.
   * 43), or gives Domain before anything has changed. A variable keeps a complex value too (p. 11, 59), but not the
   * base in which the line shows it.
   * @param target What stands behind →; null without it.
   * @throws Ti30xException Domain, or Invalid data type for a complex start (own choice of story 5).
   */
  #store(result: Ti30xResult, target: EntrySymbol | null): void {
    if (target?.text === Texts.random) {
      this.#random.restart(NumberFunctions.natural(ComplexNumbers.realOnly(result.answer)));
    } else if (target !== null) {
      this.#variables[Texts.variables.indexOf(target.text)] = result.withoutBase();
    }
  }

  #showError(error: Ti30xError): void {
    this.#error = error;
    this.#isStatError = false;
    this.#mode = 'Error';
  }

  #buildScreen(): Ti30xScreen {
    const picture = new Picture(screenWidth, screenHeight);
    if (this.#isOff) {
      return Screens.off(picture);
    }

    // Every screen shows the modes (p. 2, 24).
    const { angle, format, base } = this.#settings;
    return {
      ...(this.#drawMode(picture) ?? this.#drawOpened(picture)),
      angle,
      notation: format.notation,
      fix: format.decimals !== null,
      base,
    };
  }

  /** The screen of a menu, a message, or an error; null if what is open is shown. */
  #drawMode(picture: Picture): Ti30xScreen | null {
    const second = this.#second;
    const { angle, format, complex } = this.#settings;
    switch (this.#mode) {
      case 'Error':
        return Screens.error(picture, this.#error, second);
      case 'ResetMenu':
        return Screens.resetMenu(picture, this.#resetChoice, second);
      case 'MemoryCleared':
        return Screens.memoryCleared(picture);
      case 'RecallMenu':
        return Screens.recallMenu(
          picture, this.#variables.map((result) => this.#inSetBase(result) ?? result.in(complex, angle).in(format)),
          this.#recallChoice, second);
      case 'ClearVarMenu':
        return Screens.menu(picture, 'CLEAR VAR', ['1:Yes', '2:No'], this.#clearChoice, second);
      case 'RandomMenu':
        return Screens.menu(
          picture, 'RANDOM', [`1:${Texts.random}`, `2:${Texts.randomInteger}`], this.#randomChoice, second);
      case 'ComplexMenu':
        return Screens.complexMenu(picture, this.#complexChoice, second);
      case 'MathMenu':
        return Screens.tabMenu(picture, MathMenu.titles(), this.#mathTab, this.#mathChoice, second);
      case 'BaseMenu':
        return Screens.tabMenu(picture, BaseMenu.titles(), this.#baseTab, this.#baseChoice, second, true);
      case 'ModeMenu':
        return Screens.mode(picture, this.#settings, this.#modeRow, this.#modeItem, second);
      case 'TableMenu':
        return ScreensOfTable.tableMenu(picture, this.#tableChoice, second);
      case 'ConstantsMenu':
        return ScreensOfConversions.constantsMenu(picture, this.#constantTab, this.#constantChoice, second);
      case 'ConversionsMenu':
        return ScreensOfConversions.conversionsMenu(picture, this.#pageChoice, second);
      case 'Conversions':
        return ScreensOfConversions.conversions(
          picture, UnitConversions.pages()[this.#pageChoice.item]!, this.#conversionChoice, second);
      case 'DataMenu':
        return Screens.tabMenu(picture, DataMenu.tabs(), this.#dataTab, this.#dataChoice, second, true);
      case 'NamesMenu':
        return Screens.tabMenu(picture, DataMenu.names(), 0, this.#nameChoice, second, true);
      case 'StatMenu':
        return Screens.tabMenu(picture, StatMenu.tabs(), this.#statTab, this.#statChoice, second, true);
      case 'StatSetup':
        return Screens.setup(picture, this.#statSetup, second);
      case 'StatVars':
        return this.#statistics === null
          ? null
          : Screens.statVars(
            picture, this.#statistics.title, this.#statistics.values, format, this.#statValue, second);
      case 'OperationSet':
        // Storing the operation has closed its page.
        return ScreensOfTable.operationSet(picture, second);
      default:
        return null;
    }
  }

  /** The home screen with its history, or what is open in its place. */
  #drawOpened(picture: Picture): Ti30xScreen {
    const second = this.#second;
    const cursorFull = this.#cursorFull;
    const multiTap = this.#multiTap !== null;
    const { format, isClassic } = this.#settings;
    const editLine = this.#typed === 'Nothing' ? null : this.#editLine;
    if (this.#pages !== null) {
      return Screens.page(
        picture, this.#pages, format, this.#typed === 'Field' ? this.#editLine : null, second, cursorFull, multiTap);
    }

    if (this.#opened === 'Function') {
      return ScreensOfTable.function(
        picture, this.#function, this.#editLine, second, cursorFull, multiTap, isClassic);
    }

    if (this.#opened === 'Operation') {
      return ScreensOfTable.operation(picture, this.#editLine, second, cursorFull, multiTap, isClassic);
    }

    if (this.#opened === 'Expression') {
      return ScreensOfTable.expression(
        picture, this.#asked === null ? null : this.#askedNames[this.#asked]!, this.#editLine, second, cursorFull,
        multiTap, isClassic);
    }

    if (this.#table !== null) {
      return ScreensOfTable.table(picture, this.#table, format, editLine, second, cursorFull, multiTap);
    }

    if (this.#opened === 'Editor') {
      return Screens.data(
        picture, this.#data, format, editLine, this.#typed === 'Formula', second, cursorFull, multiTap);
    }

    const marked = this.#mode === 'History'
      ? {
        pair: this.#history.length - 1 - this.#shownFrom - Math.floor(this.#marked / 2),
        isEntry: this.#isEntryMarked,
      }
      : null;
    return Screens.home(
      picture, this.#history.slice(this.#shownFrom), this.#shownFrom > 0, this.#entry, marked, second, cursorFull,
      multiTap, isClassic);
  }
}
