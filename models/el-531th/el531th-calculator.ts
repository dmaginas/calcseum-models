import { type AngularUnit, nextAngularUnit } from './angular-unit';
import { isArithmeticError } from './arithmetic-error';
import { Calculation, Ending } from './calculation';
import { type CursorForm, DisplaySigns, type El531thDisplay, equationPlaces } from './display';
import { El531thValue } from './el531th-value';
import { El531thNumber } from './el531th-number';
import { Equation, maxEquationLength } from './equation';
import { type Constant, type EquationError, evaluate, type Evaluation } from './evaluator';
import {
  findDigit, findMemory, findStoredValue, findSymbol, hasMeaning, hasSecondFunction, hasUnusedAlphaLabel,
  isBaseConversion, type KeyPrefix,
} from './key-meaning';
import { digitOf, type El531thKey, el531thKeys } from './key';
import { Memories } from './memories';
import { Menu, type MenuKind } from './menu';
import { NumberEntry } from './number-entry';
import { NumberFormat, notations } from './number-format';
import { Playback } from './playback';
import { RandomNumbers } from './random-numbers';
import { Symbol } from './symbol';

/**
 * The states of the calculator. In `Entry`, the user enters or edits an equation; an empty one is the cleared display.
 * In `Memory`, RCL shows a memory: the equation is this memory, so a calculation goes on with it. In `Random`, RANDOM
 * shows a number.
 */
type State = 'Entry' | 'Result' | 'Recalled' | 'Memory' | 'Random' | 'Error';

const zero = new El531thValue(El531thNumber.zero);
const answer = new Symbol('Memory', { memory: 'Answer' });

/**
 * The Sharp EL-531TH without a user interface: it takes key presses and reports the display. The behaviour and its
 * sources are in `_bmad-output/epic-sharp-el531th/el531th-behaviour.md` of Calcseum. It is a port of the C# engine there,
 * for now without number bases and statistics (story 7): ▶BIN, ▶PEN, ▶OCT, ▶HEX, and ▶DEC change nothing, and STAT in
 * the menu MODE keeps the menu.
 */
export class El531thCalculator {
  readonly #playback = new Playback();
  readonly #memories = new Memories();
  readonly #random: RandomNumbers;

  #isOn = true;
  #state: State = 'Entry';
  #prefix: KeyPrefix = 'None';
  #isOverwriting = false;
  #format = NumberFormat.default;
  #unit: AngularUnit = 'Deg';

  /** It lies over the equation, which stays as it is. */
  #menu: Menu | null = null;

  #equation = Equation.empty;

  /** The number that the user is typing at the end of the equation. */
  #entry: NumberEntry | null = null;

  /** The display in all states but `Entry` and `Error`. */
  #shown = Calculation.empty;

  /** Only with the state `Error`. */
  #error: EquationError | null = null;

  #constant: Constant | null = null;

  /** @param nextRandomNumber The source of RANDOM: it gives a random integer from 0 to below its argument. */
  constructor(nextRandomNumber: (count: number) => number) {
    this.#random = new RandomNumbers(nextRandomNumber);
  }

  get display(): El531thDisplay {
    if (!this.#isOn) {
      return { equation: '', cursorPlace: null, cursorForm: 'Insert', number: '', exponent: '', signs: DisplaySigns.None };
    }

    let signs = this.#settingSigns;
    if (this.#menu !== null) {
      const menu = this.#menu;
      signs |= (menu.hasEarlierScreen ? DisplaySigns.MoreAbove : 0) | (menu.hasLaterScreen ? DisplaySigns.MoreBelow : 0);
      return {
        equation: menu.items, cursorPlace: menu.selectedColumn, cursorForm: 'Overwrite', number: menu.digitLine,
        exponent: '', signs,
      };
    }

    if (this.#error !== null) {
      return {
        equation: `Error ${this.#error.number}`, cursorPlace: null, cursorForm: 'Insert', number: '', exponent: '', signs,
      };
    }

    signs |= (this.#playback.hasEarlier ? DisplaySigns.MoreAbove : 0)
      | (this.#playback.hasLater ? DisplaySigns.MoreBelow : 0);
    return this.#state === 'Entry' ? this.#showEntry(signs) : this.#showAnswer(signs);
  }

  /** False in a menu, after an error, and while RANDOM shows a number: then most keys do nothing. */
  get #isEquationShown(): boolean {
    return this.#menu === null && this.#state !== 'Error' && this.#state !== 'Random';
  }

  /** A result, a recalled equation, or a memory: then ab/c, d/c, and ↔DEG change the form of the value. */
  get #isAnswerShown(): boolean {
    return this.#menu === null && (this.#state === 'Result' || this.#state === 'Recalled' || this.#state === 'Memory');
  }

  get #isCleared(): boolean {
    return this.#state === 'Entry' && this.#equation.isEmpty && this.#entry === null;
  }

  get #settingSigns(): number {
    const unit = { Deg: DisplaySigns.Deg, Rad: DisplaySigns.Rad, Grad: DisplaySigns.Grad }[this.#unit];
    const prefix = {
      None: DisplaySigns.None,
      SecondFunction: DisplaySigns.SecondFunction,
      Hyperbolic: DisplaySigns.Hyperbolic,
      ArcHyperbolic: DisplaySigns.SecondFunction | DisplaySigns.Hyperbolic,
      Alpha: DisplaySigns.Alpha,
      Store: DisplaySigns.Alpha,
      Recall: DisplaySigns.Alpha,
    }[this.#prefix];
    const notation = { Fix: DisplaySigns.Fix, Sci: DisplaySigns.Sci, Eng: DisplaySigns.Eng, Norm1: 0, Norm2: 0 };
    return (this.#memories.get('M').number.isZero ? 0 : DisplaySigns.Memory) | unit | prefix
      | notation[this.#format.notation];
  }

  /** @throws RangeError The key is not one of `el531thKeys`. */
  press(key: El531thKey): void {
    if (!el531thKeys.includes(key)) {
      throw new RangeError(`Unknown key ${String(key)}.`);
    }

    if (!this.#isOn) {
      this.#isOn = key === 'OnClear';
      return;
    }

    const prefix = this.#prefix;
    this.#prefix = key === 'SecondFunction' && prefix !== 'SecondFunction' ? 'SecondFunction' : 'None';
    if (this.#menu === null && !hasMeaning(prefix, key)) {
      return;
    }

    if (prefix === 'SecondFunction' && hasSecondFunction(key)) {
      this.#pressSecondFunction(key);
    } else if (!this.#pressAfterPrefix(prefix, key) && !this.#pressControl(key)) {
      if (this.#menu !== null) {
        this.#pressInMenu(this.#menu, key);
      } else if (this.#error !== null) {
        if (key === 'Left' || key === 'Right') {
          this.#edit(this.#equation.moveTo(this.#error.place));
        }
      } else if (this.#state === 'Random') {
        if (key === 'Equals') { // ENT
          this.#showRandomNumber();
        }
      } else {
        this.#pressInEquation(key);
      }
    }
  }

  /**
   * Completes hyp, ALPHA, STO, or RCL, which wait only while an equation is shown. False if the key cancels them and
   * works as usual.
   */
  #pressAfterPrefix(prefix: KeyPrefix, key: El531thKey): boolean {
    switch (prefix) {
      case 'Hyperbolic':
      case 'ArcHyperbolic': {
        const function_ = findSymbol(prefix, key);
        if (function_ !== null) {
          this.#enterSymbol(new Symbol(function_));
          return true;
        }

        return prefix === 'Hyperbolic' && key === 'Hyperbolic'; // Pressed twice, like 2ndF.
      }
      case 'Alpha': {
        const symbol = findStoredValue(prefix, key);
        if (symbol !== null) {
          this.#enterSymbol(symbol);
          return true;
        }

        return key === 'Alpha' || hasUnusedAlphaLabel(key);
      }
      case 'Store': {
        const memory = findMemory(prefix, key);
        if (memory !== null) {
          this.#calculate(new Ending('Store', memory));
          return true;
        }

        return false;
      }
      case 'Recall': {
        const symbol = findStoredValue(prefix, key);
        if (symbol !== null) {
          this.#recallValue(symbol);
          return true;
        }

        return false;
      }
      default:
        return false;
    }
  }

  #pressSecondFunction(key: El531thKey): void {
    const symbol = this.#isEquationShown ? findSymbol('SecondFunction', key) : null;
    if (symbol !== null) {
      this.#enterSymbol(new Symbol(symbol));
      return;
    }

    if (this.#isEquationShown && isBaseConversion(key)) {
      return; // ▶BIN, ▶PEN, ▶OCT, ▶HEX, and ▶DEC come with story 7.
    }

    const isResult = this.#state === 'Result' && this.#menu === null;
    switch (key) {
      case 'OnClear': // OFF
        this.#returnToNormalMode();
        this.#isOn = false;
        break;
      case 'Mode': // CA
        this.#clearAll();
        break;
      case 'ChangeSign': // M-CLR
        this.#menu = new Menu('MemoryClear');
        break;
      case 'Delete': // INS
        if (this.#isEquationShown) {
          this.#isOverwriting = !this.#isOverwriting;
        }

        break;
      case 'Up':
        if (this.#isEquationShown) {
          this.#recall(this.#playback.showOldest());
        }

        break;
      case 'Hyperbolic':
        if (this.#isEquationShown) {
          this.#prefix = 'ArcHyperbolic';
        }

        break;
      case 'Digit1':
        if (this.#isEquationShown) {
          this.#calculate(new Ending('Percent'));
        }

        break;
      case 'Digit8':
        if (this.#isEquationShown) {
          this.#calculate(new Ending('ToPolar'));
        }

        break;
      case 'Digit9':
        if (this.#isEquationShown) {
          this.#calculate(new Ending('ToRectangular'));
        }

        break;
      case 'MemoryAdd': // M−
        if (this.#isEquationShown) {
          this.#calculate(new Ending('MemorySubtract'));
        }

        break;
      case 'Pi': // DRG▶
        if (this.#isEquationShown) {
          this.#calculate(new Ending('ConvertAngle', 'A', nextAngularUnit(this.#unit)));
        }

        break;
      case 'Exponent': // ←,→
        if (isResult && this.#shown.other !== null) {
          this.#showResult(this.#shown.exchange());
        }

        break;
      case 'Digit0': // MDF
        if (isResult) {
          this.#showResult(this.#shown.withValue(this.#format.modifyValue(this.#shown.value)));
        }

        break;
      case 'Digit7':
        if (this.#isEquationShown) {
          this.#menu = new Menu('Random');
        }

        break;
      case 'Fraction': // d/c
        if (this.#isAnswerShown) {
          this.#showForm(this.#shown.value.exchangeImproperFraction());
        }

        break;
      case 'Sexagesimal': // ↔DEG
        if (this.#isAnswerShown) {
          this.#exchangeTime();
        } else if (this.#isEquationShown) {
          this.#calculate(new Ending('ConvertTime'));
        }

        break;
    }
  }

  /** The keys that work in each state. False for all others. */
  #pressControl(key: El531thKey): boolean {
    switch (key) {
      case 'OnClear':
        if (this.#menu !== null) {
          this.#menu = null;
        } else {
          this.#clearEquation();
        }

        return true;
      case 'Home':
        this.#returnToNormalMode();
        return true;
      case 'Reset':
        this.#reset();
        return true;
      case 'Mode':
        this.#menu = new Menu('Mode');
        return true;
      case 'SetUp':
        if (this.#state === 'Error' || this.#state === 'Random') {
          return false;
        }

        this.#menu = new Menu('SetUp');
        return true;
      default:
        return false;
    }
  }

  #pressInMenu(menu: Menu, key: El531thKey): void {
    const digit = digitOf(key);
    if (digit !== undefined) {
      if (menu.hasItem(digit)) {
        if (menu.needsConfirmation) {
          this.#menu = menu.select(digit);
        } else {
          this.#choose(menu, digit);
        }
      }

      return;
    }

    switch (key) {
      case 'Equals': // ENT
        if (menu.selectedColumn !== null) {
          this.#choose(menu, menu.selected);
        }

        break;
      case 'Left':
        this.#menu = menu.move(-1);
        break;
      case 'Right':
        this.#menu = menu.move(1);
        break;
      case 'Up':
        this.#menu = menu.showEarlierScreen();
        break;
      case 'Down':
        this.#menu = menu.showLaterScreen();
        break;
    }
  }

  #choose(menu: Menu, item: number): void {
    this.#menu = null;
    const choices: Record<MenuKind, () => void> = {
      SetUp: () => {
        this.#menu = new Menu(item === 0 ? 'Notation' : 'Tab');
      },
      Notation: () => {
        this.#format = new NumberFormat(notations[item]!, this.#format.tab);
      },
      Tab: () => {
        this.#format = new NumberFormat(this.#format.notation, item);
      },
      Mode: () => {
        if (item === 0) {
          this.#returnToNormalMode();
        } else {
          this.#menu = menu; // STAT comes with story 7.
        }
      },
      Statistics: () => {
        this.#menu = menu; // Story 7.
      },
      MemoryClear: () => {
        this.#menu = new Menu(item === 0 ? 'ConfirmMemory' : 'ConfirmReset');
      },
      ConfirmMemory: () => {
        this.#clearAll();
        this.#memories.set('M', zero);
      },
      ConfirmReset: () => this.#reset(),
      Random: () => {
        this.#random.choose(item);
        this.#playback.clear();
        this.#showRandomNumber();
      },
    };
    choices[menu.kind]();
  }

  #pressInEquation(key: El531thKey): void {
    const symbol = findSymbol('None', key);
    if (symbol !== null) {
      this.#enterSymbol(new Symbol(symbol));
      return;
    }

    const digit = findDigit(key);
    if (digit !== null) {
      this.#enterNumberPart((entry) => entry.appendDigit(digit), new Symbol('Digit', { digit }));
      return;
    }

    switch (key) {
      case 'DecimalPoint':
        this.#enterNumberPart((entry) => entry.appendPoint(), new Symbol('Point'), true);
        break;
      case 'Exponent':
        this.#enterNumberPart((entry) => entry.startExponent(), new Symbol('Exponent'), true);
        break;
      case 'ChangeSign':
        this.#enterNumberPart((entry) => entry.changeSign(), new Symbol('Sign'));
        break;
      case 'Fraction':
        if (this.#isAnswerShown) {
          this.#showForm(this.#shown.value.exchangeFraction());
        } else {
          this.#enterFractionSign();
        }

        break;
      case 'Sexagesimal':
        this.#enterSexagesimalSign();
        break;
      case 'Hyperbolic':
        this.#prefix = 'Hyperbolic';
        break;
      case 'Alpha':
        this.#prefix = 'Alpha';
        break;
      case 'Store':
        this.#prefix = 'Store';
        break;
      case 'Recall':
        this.#prefix = 'Recall';
        break;
      case 'MemoryAdd':
        this.#calculate(new Ending('MemoryAdd'));
        break;
      case 'AngularUnit':
        this.#unit = nextAngularUnit(this.#unit);
        break;
      case 'Equals':
        if (this.#state === 'Entry') {
          this.#calculate(new Ending('Equals'));
        }

        break;
      case 'Delete':
        this.#delete();
        break;
      case 'Left':
        if (this.#state !== 'Entry') {
          this.#edit(this.#equation.moveToEnd());
        } else {
          this.#closeEntry();
          this.#equation = this.#equation.moveTo(this.#equation.cursor - 1);
        }

        break;
      case 'Right':
        if (this.#state !== 'Entry') {
          this.#edit(this.#equation.moveTo(0));
        } else {
          this.#equation = this.#equation.moveTo(this.#equation.cursor + 1);
        }

        break;
      case 'Up':
        this.#recall(this.#playback.showEarlier());
        break;
      case 'Down':
        this.#recall(this.#playback.showLater());
        break;
    }
  }

  /**
   * At the end of the equation, a number is typed in the lower line. Inside the equation, or if it ends with a number,
   * the symbol goes into it. With `splitsFraction`, the parts of a fraction before the last one go into the equation,
   * because only whole numbers stay together as a fraction in the lower line.
   */
  #enterNumberPart(change: (entry: NumberEntry) => NumberEntry | null, symbol: Symbol, splitsFraction = false): void {
    this.#startTyping(false);
    const [equation, entry] = [this.#equation, this.#entry];
    if (entry !== null || (equation.isCursorAtEnd && !(equation.beforeCursor?.isPartOfNumber ?? false))) {
      let number = entry ?? new NumberEntry();
      const parts = splitsFraction ? number.splitFraction() : null;
      if (parts !== null) {
        this.#equation = equation.append(parts[0].symbols);
        number = parts[1];
      }

      this.#entry = change(number);
    } else {
      this.#equation = equation.enter(symbol, this.#isOverwriting);
    }

    this.#checkLength(equation, entry);
  }

  /**
   * ab/c continues the number in the lower line, or enters `r` behind a value in the equation. Elsewhere it has no
   * effect.
   */
  #enterFractionSign(): void {
    const [equation, entry] = [this.#equation, this.#entry];
    const fraction = equation.beforeCursor?.kind !== 'Fraction' ? entry?.appendFractionSign() ?? null : null;
    if (fraction !== null) {
      this.#entry = fraction;
    } else {
      this.#closeEntry();
      if (!this.#equation.takesFractionSign) {
        [this.#equation, this.#entry] = [equation, entry];
        return;
      }

      this.#equation = this.#equation.enter(new Symbol('Fraction'), this.#isOverwriting);
    }

    this.#checkLength(equation, entry);
  }

  /** D°M'S continues the number in the lower line, or enters ° behind a digit in the equation. */
  #enterSexagesimalSign(): void {
    if (this.#entry === null && (this.#state === 'Entry' || this.#state === 'Recalled')) {
      const equation = this.#state === 'Recalled' ? this.#equation.moveToEnd() : this.#equation;
      if (equation.beforeCursor?.kind === 'Digit') {
        this.#enterSymbol(new Symbol('Sexagesimal'));
      }
    } else if (this.#entry !== null) {
      const entry = this.#entry;
      this.#entry = entry.appendSexagesimalSign();
      this.#checkLength(this.#equation, entry);
    }
  }

  #enterSymbol(symbol: Symbol): void {
    this.#startTyping(symbol.needsValueBefore);
    const [equation, entry] = [this.#equation, this.#entry];
    this.#closeEntry();
    this.#equation = this.#equation.enter(symbol, this.#isOverwriting);
    this.#checkLength(equation, entry);
  }

  /**
   * A result starts a new equation, a recalled one goes on at its end. What needs a value before it continues with the
   * memory from RCL, or else with the last result.
   */
  #startTyping(needsValueBefore: boolean): void {
    if (this.#state !== 'Entry') {
      const goesOn = this.#state === 'Recalled' || (this.#state === 'Memory' && needsValueBefore);
      this.#edit(goesOn ? this.#equation.moveToEnd() : Equation.empty);
    }

    if (needsValueBefore && this.#isCleared) {
      this.#equation = Equation.empty.append([answer]);
    }
  }

  /** Error 4: the character that is one too many is not entered. */
  #checkLength(equation: Equation, entry: NumberEntry | null): void {
    if (this.#equation.length + (this.#entry?.symbols.length ?? 0) > maxEquationLength) {
      [this.#equation, this.#entry] = [equation, entry];
      this.#closeEntry();
      this.#showError({ number: 4, place: this.#equation.symbols.length });
    }
  }

  #delete(): void {
    if (this.#state !== 'Entry') {
      this.#edit(this.#equation.moveToEnd());
    }

    if (this.#entry !== null) {
      this.#entry = this.#entry.deleteLast();
    } else {
      this.#equation = this.#equation.delete();
    }
  }

  /**
   * Ends the equation. Without an entry, = has no effect, and the other endings take the last result, the memory from
   * RCL, or 0.
   */
  #calculate(ending: Ending): void {
    if (this.#isCleared && ending.takesZero) {
      this.#equation = Equation.empty.append([new Symbol('Digit')]);
    } else if (ending.kind !== 'Equals') {
      this.#startTyping(true);
    }

    this.#closeEntry();
    if (this.#equation.isEmpty) {
      return;
    }

    let completed = this.#equation;
    if (this.#equation.isOnlyAFunctionBeforeArgument) {
      completed = this.#equation.append([answer]);
    } else if (ending.kind === 'Equals' && this.#constant !== null && this.#equation.isOnlyANumber) {
      completed = this.#constant.complete(this.#equation);
    }

    if (completed.length + ending.length > maxEquationLength) {
      this.#showError({ number: 4, place: this.#equation.symbols.length });
      return;
    }

    this.#equation = completed;

    const isStored = ending.keepsStoredEquations && !this.#equation.containsMemory;
    if (!isStored) {
      this.#playback.clear();
    }

    const evaluation = evaluate(this.#equation.symbols, ending, this.#memories, this.#unit);
    const error = evaluation.error ?? this.#store(ending, evaluation);
    if (error !== null) {
      this.#showError(error);
      return;
    }

    this.#constant = ending.kind === 'ConvertTime' ? this.#constant : evaluation.lastOperation ?? this.#constant;
    this.#showResult(new Calculation(this.#equation, ending, evaluation.value, evaluation.other));
    if (isStored) {
      this.#playback.store(this.#shown);
    }

    if (ending.kind === 'ConvertTime') {
      this.#exchangeTime();
    }
  }

  /** What an ending does with the result, except for ANS. The memory M can overflow; then nothing changes. */
  #store(ending: Ending, evaluation: Evaluation): EquationError | null {
    switch (ending.kind) {
      case 'Store':
        this.#memories.set(ending.memory, evaluation.value);
        break;
      case 'MemoryAdd':
      case 'MemorySubtract':
        try {
          const m = this.#memories.get('M');
          const value = ending.kind === 'MemoryAdd' ? evaluation.value : evaluation.value.negate();
          this.#memories.set('M', m.number.isZero ? value : m.toOperand().add(value.toOperand()).toResult());
        } catch (error) {
          if (isArithmeticError(error)) {
            return { number: 2, place: this.#equation.symbols.length };
          }

          throw error;
        }

        break;
      case 'ConvertTime':
        if (!evaluation.value.hasOtherTimeForm) {
          return { number: 2, place: this.#equation.symbols.length };
        }

        break;
      case 'ConvertAngle':
        this.#unit = ending.unit;
        break;
      case 'ToPolar':
      case 'ToRectangular':
        this.#memories.set('X', evaluation.value);
        this.#memories.set('Y', evaluation.other!);
        break;
    }

    return null;
  }

  /** ↔DEG for the value in the display. */
  #exchangeTime(): void {
    if (this.#shown.value.hasOtherTimeForm) {
      this.#showForm(this.#shown.value.exchangeTime());
    } else {
      this.#showError({ number: 2, place: this.#equation.symbols.length });
    }
  }

  /** Shows the value in another form. ANS follows a result; a memory and a stored answer keep their own form. */
  #showForm(value: El531thValue): void {
    const shown = this.#shown.withValue(value);
    if (this.#state === 'Result') {
      this.#showResult(shown);
    } else {
      this.#shown = shown;
    }
  }

  /** The value in the display is the last result, in the form that is shown. */
  #showResult(result: Calculation): void {
    this.#state = 'Result';
    this.#shown = result;
    this.#memories.set('Answer', result.value);
  }

  /** RCL: inside an equation it enters the memory, otherwise it shows its value at once. */
  #recallValue(symbol: Symbol): void {
    if (!this.#isCleared && this.#state !== 'Result' && this.#state !== 'Memory') {
      this.#enterSymbol(symbol);
      return;
    }

    this.#edit(Equation.empty.append([symbol]));
    this.#state = 'Memory';
    this.#shown = new Calculation(this.#equation, new Ending('Equals'), this.#memories.get(symbol.memory));
  }

  /** The number goes into Y, but not into ANS. */
  #showRandomNumber(): void {
    this.#edit(Equation.empty);
    const number = new El531thValue(this.#random.draw());
    this.#memories.set('Y', number);
    this.#state = 'Random';
    this.#shown = new Calculation(this.#equation, new Ending('Equals'), number);
  }

  #showError(error: EquationError): void {
    this.#state = 'Error';
    this.#error = error;
    this.#constant = null;
  }

  #recall(stored: Calculation | null): void {
    if (stored !== null) {
      this.#state = 'Recalled';
      this.#equation = stored.equation;
      this.#entry = null;
      this.#shown = stored;
    }
  }

  /** Leads from a result, a recalled equation, or an error back into the entry. */
  #edit(equation: Equation): void {
    this.#state = 'Entry';
    this.#equation = equation;
    this.#entry = null;
    this.#error = null;
    this.#playback.leave();
  }

  /** The number under entry goes to the end of the equation. */
  #closeEntry(): void {
    if (this.#entry !== null) {
      this.#equation = this.#equation.append(this.#entry.symbols);
      this.#entry = null;
    }
  }

  /** ON/C. */
  #clearEquation(): void {
    this.#edit(Equation.empty);
    this.#constant = null;
  }

  /** CA, M-CLR 0, and the choice of a mode: everything but the settings and M, which only M-CLR clears. */
  #clearAll(): void {
    this.#menu = null;
    this.#clearEquation();
    this.#memories.clearAllButM();
    this.#playback.clear();
  }

  /** MODE 0, HOME, OFF, and also RESET. */
  #returnToNormalMode(): void {
    this.#clearAll();
  }

  /** RESET and M-CLR 1. */
  #reset(): void {
    this.#returnToNormalMode();
    this.#memories.set('M', zero);
    this.#format = NumberFormat.default;
    this.#unit = 'Deg';
    this.#isOverwriting = false;
  }

  /** The part with the cursor is visible; at the end of the equation, the cursor has a place of its own. */
  #showEntry(signs: number): El531thDisplay {
    const column = this.#equation.cursorColumn;
    const start = Math.max(column + this.#equation.cursorWidth - equationPlaces, 0);
    const number = (this.#entry ?? new NumberEntry()).text;
    const [equation, cut] = cutLine(this.#equation.text, start);
    const cursorForm: CursorForm = this.#isOverwriting ? 'Overwrite' : 'Insert';
    return {
      equation, cursorPlace: this.#isCleared ? null : column - start, cursorForm, number: number.number,
      exponent: number.exponent, signs: signs | cut,
    };
  }

  #showAnswer(signs: number): El531thDisplay {
    const number = this.#format.formatValue(this.#shown.value);
    const [equation, cut] = cutLine(this.#state === 'Random' ? this.#random.name : this.#shown.text, 0);
    return {
      equation, cursorPlace: null, cursorForm: 'Insert', number: number.number, exponent: number.exponent,
      signs: signs | cut,
    };
  }
}

/** The visible part of the upper line, and the signs ← and → for the hidden parts. */
function cutLine(text: string, start: number): [text: string, signs: number] {
  const end = Math.min(start + equationPlaces, text.length);
  const signs = (start > 0 ? DisplaySigns.MoreLeft : 0) | (end < text.length ? DisplaySigns.MoreRight : 0);
  return [text.slice(start, end), signs];
}
