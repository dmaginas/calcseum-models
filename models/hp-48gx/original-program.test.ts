import { beforeAll, describe, expect, test } from 'vitest';
import cases from './cases/hp-48gx.json';
import type { DisplayText, TextLine } from './display-reader';
import { Hp48gxAnnunciators, hp48gxKeys } from './emulator';
import { hasRom, OriginalProgram, readRom } from './original-program';
import { type CaseStep, caseFields, expectsSomething, parseKeys, type SharedCase, stepFields } from './shared-cases';

/**
 * The emulator with the original program, see original-program.ts. A port of OriginalProgramTests.cs of Calcseum, and
 * of tests of ClockTests.cs and KeptProgramTests.cs there.
 * The numbers of the requirements are those of the epic of the HP 48GX in Calcseum; "section" means hp48gx-hardware.md
 * there, the pages are those of the guides in hp48gx-behaviour.md.
 */
const all: SharedCase[] = cases;

/** A Monday, as in KeptProgramTests.cs: 2026-12-28, 14:00 local time. */
const monday = new Date(2026, 11, 28, 14, 0, 0);

/** The clock may differ by 1 s (REQ-11). */
const tolerance = 1000;
const step = 25;
const second = 1000;
const minute = 60 * second;

/** Long enough for a start of the program and the keys of a case; the first test also learns the fonts. */
const long = 120_000;

/** REQ-29: notices when cases are lost, also without the ROM. New ones may be added. */
test('the shared cases are complete and name their source', () => {
  // All cases of hp48gx-behaviour.md except C24 and C37, which revision K shows in another way than the guides.
  const known = Array.from({ length: 44 }, (_, i) => i + 1)
    .filter((number) => number !== 24 && number !== 37)
    .map((number) => `C${String(number).padStart(2, '0')}`);
  const ids = all.map((row) => row.id);

  expect(known.filter((id) => !ids.includes(id))).toEqual([]);
  expect(new Set(ids).size).toBe(all.length);
  expect(all.filter((row) => !/^(UG|QSG) \S/.test(row.source))).toEqual([]);
  expect(all.filter((row) => row.steps.length === 0)).toEqual([]);
  const steps = all.flatMap((row) => row.steps);
  expect(steps.filter((step) => !expectsSomething(step)).map((step) => step.keys)).toEqual([]);
  for (const { keys } of steps) {
    expect(() => parseKeys(keys), keys).not.toThrow();
  }

  const fields: readonly string[] = caseFields;
  const stepNames: readonly string[] = stepFields;
  expect(all.flatMap((row) => Object.keys(row).filter((name) => !fields.includes(name)))).toEqual([]);
  expect(steps.flatMap((step) => Object.keys(step).filter((name) => !stepNames.includes(name)))).toEqual([]);
});

describe.skipIf(!hasRom)('the original program, only with roms/gxrom-k in Calcseum', () => {
  // The reader learns the fonts from the program once; this takes some seconds.
  beforeAll(() => {
    expect(OriginalProgram.reader).toBeDefined();
  }, long);

  /** REQ-06, REQ-07, REQ-29: the results that the guides of HP print; the C# emulator passes the same cases. */
  test.each(all)('$id, $source', (row) => {
    const program = OriginalProgram.startWithEmptyStack();
    for (const step of row.steps) {
      program.press(step.keys);
      const actual = program.read();
      const expected = describeStep(step);
      expect(isAsExpected(step, actual), `${row.id}, ${row.source}: ${step.keys}\nexpected ${expected}\nactual\n${actual}`).toBe(true);
    }
  }, long);

  /** REQ-06: UG 5-18 and A-10 (question, YES and NO), UG B-5 (message), section 8 (order). */
  test('the first start asks and clears the memory', () => {
    const program = OriginalProgram.start();
    const question = program.read();
    expect(question.shows('Try To Recover Memory?'), question.toString()).toBe(true);
    expect(question.menu).toEqual(['YES', '', '', '', '', 'NO']);

    program.answerNo();
    const message = program.read();
    expect(message.shows('Memory Clear'), message.toString()).toBe(true);

    program.press('ON');
    const stack = program.read();
    expect(stack.shows('Memory Clear'), stack.toString()).toBe(false);
    expect(stack.shows('{ HOME }'), stack.toString()).toBe(true);
    expect(texts(stack.lines)).toEqual(['4:', '3:', '2:', '1:']);
  }, long);

  /** REQ-06, REQ-07: section 8, and UG A-11. */
  test('the own test of the ROM passes', () => {
    const program = OriginalProgram.startWithEmptyStack();

    program.tapWithOn('D');
    program.tap('C');
    program.emulator.advance(20 * second);

    const text = program.read();
    expect(text.shows('IROM OK'), text.toString()).toBe(true);
  }, long);

  /** REQ-05: UG A-11: the keyboard test of the calculator wants the 49 keys row by row from the upper left. */
  test('the keyboard test of the program finds all keys', () => {
    const program = OriginalProgram.startWithEmptyStack();
    program.tapWithOn('D');
    program.tap('E');
    expect(program.read().shows('KBD1'), program.read().toString()).toBe(true);

    for (const key of hp48gxKeys) {
      expect(program.read().shows('KBD1 OK'), `The test ends before ${key}.`).toBe(false);
      program.tap(key);
    }

    const text = program.read();
    expect(text.shows('KBD1 OK'), text.toString()).toBe(true);
  }, long);

  /** REQ-05, own choice: hp48gx-hardware.md, key queue. */
  test('a short press counts once', () => {
    const program = OriginalProgram.startWithEmptyStack();
    const emulator = program.emulator;

    emulator.press('Digit7');
    emulator.advance(1);
    emulator.release('Digit7');

    expect(readCommandLine(program)).toBe('7◆');
  }, long);

  /** REQ-05: section 4.3: holding causes no further interrupt. */
  test('a held digit counts once', () => {
    const program = OriginalProgram.startWithEmptyStack();
    const emulator = program.emulator;

    emulator.press('Digit7');
    emulator.advance(3 * second);
    emulator.release('Digit7');

    expect(readCommandLine(program)).toBe('7◆');
  }, long);

  /** REQ-05, own choice: hp48gx-hardware.md, key queue. No time passes between the keys. */
  test.each([
    ['1234567890', '1234567890◆'],
    ['55', '55◆'],
    ['11223344', '11223344◆'],
    ['1111111111', '1111111111◆'],
  ])('quick keys all count in their order: %s', (keys, expected) => {
    const program = OriginalProgram.startWithEmptyStack();
    const emulator = program.emulator;

    for (const { key } of parseKeys(keys)) {
      emulator.press(key!);
      emulator.release(key!);
    }

    emulator.advance(5 * second);

    expect(readCommandLine(program)).toBe(expected);
  }, long);

  /**
   * REQ-05, own choice: hp48gx-hardware.md, key queue. Switched off (QSG 1-3), the display shows nothing, and the
   * program looks only at ON (section 5.3).
   */
  test('the switched-off program sees only ON', () => {
    const program = OriginalProgram.startWithEmptyStack();
    const emulator = program.emulator;
    program.press('RS(ON)');
    expect(program.look().isLight).toBe(true);

    emulator.press('Digit7');
    emulator.release('Digit7');
    emulator.advance(second);
    expect(program.look().isLight).toBe(true);

    program.press('ON');
    expect(texts(program.read().lines)).toEqual(['4:', '3:', '2:', '1:']);

    program.press('8');
    expect(readCommandLine(program)).toBe('8◆');
  }, long);

  /** REQ-12: QSG 1-3 (switching off), section 5.3 (the program looks only at ON); KeptProgramTests.cs. */
  test('the switched-off program stays dark until ON', () => {
    const program = OriginalProgram.startWithEmptyStack();
    program.press('7 ENTER 8 ENTER RS(ON)');
    expect(isDark(program)).toBe(true);
    expect(program.emulator.isSwitchedOff).toBe(true);

    program.press('5');
    expect(isDark(program)).toBe(true);

    program.press('ON');
    expect(isDark(program)).toBe(false);
    expect(program.emulator.isSwitchedOff).toBe(false);
    assertStack(program, '4:', '3:', '2: 7', '1: 8');
  }, long);

  /** REQ-09: section 9.2: the file in the folder is revision K. */
  test('the ROM file names its revision', () => {
    expect(readRom().revision).toBe('K');
  });

  /** REQ-11: section 6.1: a time that is set at the question stays after NO; KeptProgramTests.cs. */
  test('the first start keeps the given time', () => {
    const program = OriginalProgram.startWithEmptyStack(monday);

    assertClock(program, monday, 0);
  }, long);

  /** REQ-11: section 6.1: the time that the calculator missed, and a clock of the computer that was set back; KeptProgramTests.cs. */
  test.each([1, -1])('the clock follows a jump of %i hours', (hours) => {
    const program = OriginalProgram.startWithEmptyStack(monday);

    program.emulator.addTime(hours * 60 * minute);

    program.advance(5 * second);
    expect(isDark(program)).toBe(false);
    assertClock(program, monday, hours * 60 * minute);
  }, long);

  /**
   * REQ-11: section 12.3: after the first change, the original program sleeps with an interrupt in service while it is
   * off. A second change must still reach it, so that it reports its alarm (ClockTests.cs).
   */
  test.each([10, -3600])('a second change reaches the switched-off program, %i s before the alarm', (secondsToAlarm) => {
    const noon = new Date(2026, 11, 28, 12, 0, 0);
    let program = OriginalProgram.startWithEmptyStack(noon);
    program.press('14.3 SPC α α S T O A L A R M ENTER RS(ON)');
    const alarm = noon.getTime() + 2.5 * 60 * minute;

    program.emulator.setClock(new Date(noon.getTime() + 60 * minute));
    program.advance(5 * second);
    program = program.closeAndOpen();
    program.emulator.setClock(new Date(alarm - secondsToAlarm * second));

    program.advance((Math.max(secondsToAlarm, 0) + 1) * second);
    expect(program.readPicture().hasAnnunciator(Hp48gxAnnunciators.Alert)).toBe(true);

    program.advance(30 * second);
    program.press('ON');
    expect(program.look().isLight).toBe(false);
  }, long);

  /**
   * REQ-11, REQ-13: section 6.1. The program does not ask for the memory, the stack is there, and the calculator is on or
   * off as before. That it stays on is an own choice (section 12.3, automatic switch-off); KeptProgramTests.cs.
   */
  test.each([
    [2, true], [2, false], [-365, true], [-365, false],
  ])('a state that is opened %i days later has the new time and the old stack (on: %s)', (days, isOn) => {
    const before = OriginalProgram.startWithEmptyStack(monday);
    before.press('7 ENTER 8 ENTER');
    if (!isOn) {
      before.press('RS(ON)');
    }

    const program = before.closeAndOpen();
    const time = new Date(2026, 11, 28 + days, 17, 0, 0);
    program.emulator.setClock(time);

    program.advance(5 * second);
    expect(isDark(program)).toBe(!isOn);
    if (!isOn) {
      program.press('ON');
    }

    assertStack(program, '4:', '3:', '2: 7', '1: 8');
    assertClock(program, time, 0);
  }, long);

  /** REQ-13: section 6.1 allows the setting of the clock only while the processor sleeps; KeptProgramTests.cs. */
  test('a calculation goes on in the kept state and ends before the clock is set', () => {
    const before = OriginalProgram.startWithEmptyStack(monday);
    before.press('LS(−) 0 SPC 1 SPC 2000 SPC α α F O R SPC I SPC I SPC α + SPC α α N E X T ENTER');
    before.emulator.press('Eval');
    before.advance(50);
    before.emulator.release('Eval');
    before.advance(1100);
    expect(before.isBusy).toBe(true);

    const program = before.closeAndOpen();
    const time = new Date(2026, 11, 30, 14, 0, 0);
    program.emulator.setClock(time);
    program.advance(2 * second);
    expect(program.isBusy).toBe(true);
    program.emulator.addTime(60 * minute);
    program.advance(second);
    expect(program.isBusy).toBe(true);
    program.waitUntilIdle();

    // The sum of 1 to 2000 is 2000 × 2001 / 2.
    assertStack(program, '1: 2001000');
    assertClock(program, time, 60 * minute);
  }, long);

  /**
   * REQ-11, decision of 2026-12-27 in the story: while the page is hidden, the emulator stands still, and at the return
   * the clock gets the missed time. Built from the tests of KeptProgramTests.cs: an alarm that has passed is reported
   * at once (section 6.1, measured with revision K), ON acknowledges it (OnCountsWhileAnAlarmComes), and DATE and TIME
   * show the clock (AssertClock). STOALARM takes the time as HH.MMSS, for the present day.
   */
  test('a hidden page stands still and then gets the missed minute', () => {
    const program = OriginalProgram.startWithEmptyStack(monday);
    program.press('14.01 SPC α α S T O A L A R M ENTER');
    assertStack(program, '1: 1');
    // The alarm at 14:01 is still to come, and due while the page is hidden.
    expect(program.elapsed).toBeLessThan(55 * second);
    expect(isAlertShown(program)).toBe(false);

    // Hidden for a minute: the page does not advance the emulator. At the return, the clock gets the minute.
    program.emulator.addTime(minute);

    const returned = program.elapsed;
    while (!isAlertShown(program)) {
      expect(program.elapsed - returned, 'The alarm does not come.').toBeLessThanOrEqual(second);
      program.advance(step);
    }

    program.emulator.press('On');
    program.advance(80);
    program.emulator.release('On');
    program.advance(60 * second);
    expect(isDark(program)).toBe(false);
    assertStack(program, '1: 1');
    assertClock(program, monday, minute);
  }, long);
});

function texts(lines: readonly TextLine[]): string[] {
  return lines.map((line) => line.text);
}

function readCommandLine(program: OriginalProgram): string {
  const lines = program.read().lines;
  return lines[lines.length - 1]!.text;
}

function isAlertShown(program: OriginalProgram): boolean {
  return program.readPicture().hasAnnunciator(Hp48gxAnnunciators.Alert);
}

/** No pixel and no annunciator. */
function isDark(program: OriginalProgram): boolean {
  const screen = program.look();
  return screen.isLight && screen.picture.annunciators === Hp48gxAnnunciators.None;
}

function assertStack(program: OriginalProgram, ...lines: string[]): void {
  const text = program.read();
  expect(texts(text.lines).slice(-lines.length), text.toString()).toEqual(lines);
}

/**
 * DATE gives MM.DDYYYY and TIME gives HH.MMSS with the parts of a second behind it (section 4 of the behaviour).
 * @param start The local time of the clock when `program` was at zero.
 * @param jump The milliseconds that were added since then.
 */
function assertClock(program: OriginalProgram, start: Date, jump: number): void {
  program.press('α α D A T E ENTER');
  const date = readNumber(program);
  program.press('α α T I M E');
  const earliest = start.getTime() + jump + program.elapsed - tolerance;
  program.press('ENTER');
  const latest = start.getTime() + jump + program.elapsed + tolerance;
  const time = readNumber(program);

  const [month, rest] = splitNumber(date, 6);
  const [hours, fraction] = splitNumber(time, 4);
  const shown = new Date(
    Number(rest.slice(2, 6)), month - 1, Number(rest.slice(0, 2)),
    hours, Number(fraction.slice(0, 2)), 0,
  ).getTime() + Number(`${fraction.slice(2, 4)}.${fraction.slice(4) || '0'}`) * 1000;
  expect(shown, `${date} ${time}`).toBeGreaterThanOrEqual(earliest);
  expect(shown, `${date} ${time}`).toBeLessThanOrEqual(latest);
}

/** The whole part of a number and its digits after the point, filled up with zeros to at least `digits`. */
function splitNumber(number: string, digits: number): [number, string] {
  const [whole, fraction = ''] = number.split('.');
  return [Number(whole || '0'), fraction.padEnd(digits, '0')];
}

function readNumber(program: OriginalProgram): string {
  const text = program.read();
  const line = text.lines[text.lines.length - 1]?.text ?? '';
  expect(line.startsWith('1: '), text.toString()).toBe(true);
  const number = line.slice(3);
  expect(number, text.toString()).toMatch(/^\d*\.?\d*$/);
  return number;
}

function describeStep(step: CaseStep): string {
  return [
    (step.lines ?? []).join('\n'),
    step.text,
    (step.shows ?? []).join('\n'),
    step.menu ? `menu ${step.menu.join(' | ')}` : undefined,
  ].filter((text) => text).join('\n');
}

function isAsExpected(step: CaseStep, actual: DisplayText): boolean {
  const lines = step.lines ?? [];
  const last = actual.lines[actual.lines.length - 1];
  const areLinesRight = actual.lines.length >= lines.length
    && lines.every((line, i) => isLine(line, actual.lines[actual.lines.length - lines.length + i]!));
  const isTextRight = step.text === undefined || (last !== undefined
    && actual.lines.map((line) => withoutSpaces(line.text)).join('').endsWith(withoutSpaces(last.font.simplify(step.text))));
  const menu = step.menu ?? [];
  const isMenuRight = menu.slice(0, actual.menu.length).every((label, i) => actual.isLabel(label)(actual.menu[i]!));
  return areLinesRight && isTextRight && isMenuRight && (step.shows ?? []).every((text) => actual.shows(text));
}

function isLine(expected: string, actual: TextLine): boolean {
  if (expected.endsWith('…')) {
    return actual.text.startsWith(actual.font.simplify(expected.slice(0, -1)));
  }

  const parts = expected.split('≈');
  if (parts.length !== 2) {
    return actual.text === actual.font.simplify(expected);
  }

  const [level, number] = parts as [string, string];
  const decimals = number.length - number.indexOf('.') - 1;
  if (!actual.text.startsWith(level)) {
    return false;
  }

  const value = roundDecimal(actual.text.slice(level.length), decimals);
  return value !== undefined && value === roundDecimal(number, decimals);
}

function withoutSpaces(text: string): string {
  return text.replaceAll(' ', '');
}

/**
 * The number as a whole count of 10^-decimals, rounded half away from zero, as `decimal` does in C#. Exact, without
 * binary fractions; undefined if the text is no number.
 */
function roundDecimal(text: string, decimals: number): bigint | undefined {
  const match = /^\s*([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?\s*$/.exec(text);
  if (!match || (match[2] === '' && (match[3] ?? '') === '')) {
    return undefined;
  }

  const [, sign, whole, fraction = '', exponent = '0'] = match;
  const digits = BigInt(`${whole}${fraction}` || '0');
  // The value is digits × 10^shift; the result is it × 10^decimals.
  const shift = Number(exponent) - fraction.length + decimals;
  let result: bigint;
  if (shift >= 0) {
    result = digits * 10n ** BigInt(shift);
  } else {
    const divisor = 10n ** BigInt(-shift);
    result = digits / divisor;
    if ((digits % divisor) * 2n >= divisor) {
      result += 1n;
    }
  }

  return sign === '-' ? -result : result;
}
