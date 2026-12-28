import { beforeAll, describe, expect, test } from 'vitest';
import { Hp48gxEmulator, type Hp48gxKey, type ObjectExchange } from './emulator';
import { prologues, readNumber, writeNumber, writeObjectFile } from './object-file';
import { hasRom, OriginalProgram } from './original-program';
import { fromLatin1, parseNibbles, toLatin1 } from './own-objects';
import { OwnRom } from './own-rom';

/**
 * Loads and saves objects, a port of ObjectTransferTests.cs of Calcseum and of the tests with an emulator in
 * ObjectFileTests.cs there. The objects are typed into the calculator or written by the test (INV-1). Sources:
 * hp48gx-objects.md, sections 1 to 3 and 9; the keys from hp48gx-behaviour.md, section 1. The reasons are those of
 * ObjectTransfer.cs.
 */

const step = 25;
const long = 120_000;

// hp48gx-objects.md, 1.3, M.
const real42 = '33920 100 000000000524 0';
const twoTimes = 'D9D20 E1632 ED2A2 EEDA1 93632 B2130';

const objectFile = (nibbles: string) => writeObjectFile('K', parseNibbles(nibbles));

/** The names of the pointers of hp48gx-objects.md, 3.1. */
const tempObjects = 0x806e9;
const returnTop = 0x806f3;
const stackTop = 0x806f8;
const stackBottom = 0x806fd;
const freeMemory = 0x807ed;

function readPointer(emulator: Hp48gxEmulator, address: number): number {
  return readNumber((place) => emulator.machine.fetch(place), address, 5);
}

/** hp48gx-objects.md, 3.2. */
const depthOf = (emulator: Hp48gxEmulator) => (readPointer(emulator, stackBottom) - readPointer(emulator, stackTop)) / 5 - 1;

const prologueOf = (emulator: Hp48gxEmulator, level: number) =>
  readPointer(emulator, readPointer(emulator, readPointer(emulator, stackTop) + 5 * (level - 1)));

/** In steps, as the page does, so that the origin of the time moves. */
function advance(emulator: Hp48gxEmulator, milliseconds: number): void {
  for (let time = 0; time < milliseconds; time += step) {
    emulator.advance(step);
  }
}

describe('programs of our own', () => {
  function start(rom: OwnRom, revision = 'K'): Hp48gxEmulator {
    const emulator = new Hp48gxEmulator(rom.toRom(revision));
    advance(emulator, 100);
    return emulator;
  }

  /** INV-3: without a ROM of revision K, the engine refuses both with a reason, from bytes only. */
  test('another revision refuses both', () => {
    const emulator = start(OwnRom.createStackWait(), 'Z');
    const reason = 'Objects can be loaded and saved only with revision K of the ROM; this one is revision Z.';

    expect(emulator.loadObject(objectFile(real42))).toEqual({ isDone: true, reason });
    expect(emulator.saveObject()).toEqual({ isDone: true, reason });
    expect(emulator.isExchanging).toBe(false);
  });

  /** INV-3, REQ-20: a busy program keeps a load waiting; a second one is refused, and a cancel ends the first. */
  test('a load waits until it is cancelled', () => {
    const emulator = start(OwnRom.createBusy());

    const load = emulator.loadObject(objectFile(real42));
    advance(emulator, 100);
    expect(load.isDone).toBe(false);
    expect(emulator.isExchanging).toBe(false);
    expect(emulator.saveObject()).toEqual({ isDone: true, reason: 'Another load or save waits.' });
    emulator.cancelExchange();

    expect(load).toEqual({ isDone: true, reason: 'The transfer was cancelled.' });
    // The next one is not refused.
    expect(emulator.saveObject().isDone).toBe(false);
  });

  /**
   * INV-3: at the key wait of the stack (hp48gx-objects.md, 3.6 and 3.8), a binary load puts the object on level 1 (3.7),
   * and a save gives the file back equal. While the engine presses ON, the memory is between two states.
   */
  test('an own program at a key wait loads and saves', () => {
    const emulator = start(OwnRom.createStackWait());
    const file = objectFile(twoTimes);
    expect(depthOf(emulator)).toBe(0);

    const load = emulator.loadObject(file);
    emulator.advance(1);
    expect(load).toEqual({ isDone: true });
    expect(emulator.isExchanging).toBe(true);
    expect(emulator.isIdle).toBe(false);
    advance(emulator, 500);
    expect(emulator.isExchanging).toBe(false);
    expect(emulator.isIdle).toBe(true);
    expect(depthOf(emulator)).toBe(1);

    // 3.6 and 3.7, step 6: B(A) is RSKTOP, and D(A) is AVMEM in units of 5 nibbles.
    const { b, d } = emulator.machine.processor;
    const top = readPointer(emulator, returnTop);
    const free = Math.floor((readPointer(emulator, stackTop) - top) / 5);
    expect(readPointer(emulator, freeMemory)).toBe(free);
    expect([b & 0xfffffn, d & 0xfffffn]).toEqual([BigInt(top), BigInt(free)]);

    const save = emulator.saveObject();
    advance(emulator, 500);
    expect(save).toEqual({ isDone: true, file });
  });

  test('an empty stack has nothing to save', () => {
    const emulator = start(OwnRom.createStackWait());
    const save = emulator.saveObject();
    advance(emulator, 500);
    expect(save).toEqual({ isDone: true, reason: 'The stack is empty, so there is nothing to save.' });
  });

  /**
   * hp48gx-objects.md, 9: this program does nothing with EVAL, so the parse ends 2 s after EVAL and the stack goes back.
   * The emulator moves the origin of the time each second, and the start of the parse has to move with it. The keys of the
   * user wait until then.
   */
  test('a parse without an answer ends after 2 s, wherever the origin of the time is', () => {
    const emulator = start(OwnRom.createStackWait());
    const load = emulator.loadObject(fromLatin1('%%HP: T(3);1'));
    const isKeyDown = () => (emulator.machine.keys.read(0x1ff) & 0x1ff) !== 0;
    advance(emulator, 1000);
    expect(depthOf(emulator)).toBe(2);
    expect(emulator.isExchanging).toBe(true);

    emulator.press('Digit1');
    advance(emulator, 900);
    expect(load.isDone).toBe(false);
    expect(isKeyDown()).toBe(false);

    advance(emulator, 700);
    expect(load).toEqual({ isDone: true, reason: 'The calculator could not read the text.' });
    expect(depthOf(emulator)).toBe(0);
    expect(emulator.isExchanging).toBe(false);
    expect(isKeyDown()).toBe(true);
  });

  test('a cancel during a parse waits for its end and leaves the stack', () => {
    const emulator = start(OwnRom.createStackWait());
    const load = emulator.loadObject(fromLatin1('%%HP: T(3);1'));
    advance(emulator, 1000);
    emulator.cancelExchange();
    expect(load.isDone).toBe(false);
    expect(emulator.isExchanging).toBe(true);

    advance(emulator, 2000);
    expect(load).toEqual({ isDone: true, reason: 'The transfer was cancelled.' });
    expect(depthOf(emulator)).toBe(0);
    expect(emulator.isExchanging).toBe(false);
  });
});

describe.skipIf(!hasRom)('the original program, only with roms/gxrom-k in Calcseum', () => {
  // The reader learns the fonts from the program once; this takes some seconds.
  beforeAll(() => {
    expect(OriginalProgram.reader).toBeDefined();
  }, long);

  function finish(program: OriginalProgram, exchange: ObjectExchange, waitUntilIdle = true): ObjectExchange {
    for (let time = 0; !exchange.isDone; time += step) {
      if (time >= 30_000) {
        throw new Error('The exchange did not end.');
      }

      program.advance(step);
    }

    if (waitUntilIdle) {
      program.waitUntilIdle();
    }

    return exchange;
  }

  const load = (program: OriginalProgram, file: Uint8Array) => finish(program, program.emulator.loadObject(file));

  const loadText = (program: OriginalProgram, text: string) => load(program, fromLatin1(text));

  function save(program: OriginalProgram): Uint8Array {
    const { file, reason } = finish(program, program.emulator.saveObject());
    if (file === undefined) {
      throw new Error(reason);
    }

    return file;
  }

  /** Does not wait until the program is idle. */
  function tap(program: OriginalProgram, key: Hp48gxKey): void {
    program.emulator.press(key);
    program.advance(50);
    program.emulator.release(key);
    program.advance(100);
  }

  const clear = (program: OriginalProgram) => program.press('α α C L E A R ENTER');

  const depth = (program: OriginalProgram) => depthOf(program.emulator);

  const lines = (program: OriginalProgram, count: number) => program.read().lines.slice(-count).map((line) => line.text);

  /**
   * The pointers of 3.1, the temporary objects with the return stack, and the stack with everything above it
   * (hp48gx-objects.md, 3.1). The free memory between them and the reserved RAM below are left out.
   */
  function memory({ emulator }: OriginalProgram): string[] {
    const part = (from: number, to: number) =>
      Buffer.from(emulator.machine.ram.subarray(from - 0x80000, to - 0x80000)).toString('hex');
    return [
      part(tempObjects, 0x80702),
      part(readPointer(emulator, tempObjects), readPointer(emulator, returnTop)),
      part(readPointer(emulator, stackTop), 0xc0000),
      part(freeMemory, freeMemory + 5),
    ];
  }

  /** REQ-18, REQ-19: objects typed and saved by one calculator load into an empty one, equal nibble for nibble. */
  test('objects go from one calculator to another', () => {
    const source = OriginalProgram.startWithEmptyStack();
    const files = [
      '42.5 ENTER',
      'RS(−) α α H I ENTER',
      'LS(−) 2 × ENTER',
      'LS(+) 1 SPC RS(−) α A ENTER',
      "' α D ENTER α α C R D I R ENTER α α D ENTER 7 SPC ' α X STO α α U P D I R ENTER ' α D ENTER α α R C L ENTER",
    ].map((keys) => {
      source.press(keys);
      return save(source);
    });

    // hp48gx-objects.md, 1.2, 1.3, and 1.5 (M): the layouts that revision K makes.
    expect(files[0]).toEqual(objectFile(real42));
    expect(files[2]).toEqual(objectFile(twoTimes));
    expect(files[4]).toEqual(objectFile('69A20 FF7 A0000 00000 10 85 10 33920 000 000000000007 0'));

    const target = OriginalProgram.startWithEmptyStack();
    for (const file of files) {
      expect(load(target, file).reason).toBeUndefined();
      expect(save(target)).toEqual(file);
    }

    expect(depth(target)).toBe(5);

    // MEM collects the garbage (3.3), and the objects stay.
    target.press('α α M E M ENTER ←');
    expect(depth(target)).toBe(5);
    expect(save(target)).toEqual(files[4]);
  }, long);

  /** REQ-18: a saved program, loaded again, still runs: 5 and EVAL give 10; then MEM collects garbage (3.3, 3.7). */
  test('a loaded program runs', () => {
    const program = OriginalProgram.startWithEmptyStack();
    load(program, objectFile(twoTimes));
    expect(lines(program, 1)).toEqual(['1: « 2 * »']);

    program.press('5 ENTER ▶ EVAL');
    expect(lines(program, 1)).toEqual(['1: 10']);

    program.press('α α M E M ENTER');
    expect(depth(program)).toBe(2);
    expect(prologueOf(program.emulator, 1)).toBe(prologues.real);
  }, long);

  /** REQ-18: text is parsed, not evaluated, by palparse (2.4), with the header applied (2.1 to 2.3). */
  test('text files give their parsed object', () => {
    const program = OriginalProgram.startWithEmptyStack();
    program.press('LS(−) 2 × ENTER');
    const typedProgram = save(program);
    program.press("' α P STO LS(+) 1 SPC RS(−) α A ENTER");
    const typedList = save(program);
    program.press('ON');
    clear(program);

    // One program: the program itself, not the wrapper of palparse (9).
    loadText(program, '%%HP: T(3)A(D)F(.);\r\n« 2 * »');
    expect(save(program)).toEqual(typedProgram);
    expect(lines(program, 1)).toEqual(['1: « 2 * »']);

    // Several objects: one program-like secondary, not evaluated (2.4).
    loadText(program, '%%HP: T(3);\r\n1 2 +');
    expect(depth(program)).toBe(2);
    expect(prologueOf(program.emulator, 1)).toBe(prologues.program);
    expect(lines(program, 1)).toEqual(['1: 1 2 +']);

    loadText(program, '%%HP: T(3);\r\n{ 1 "A" }');
    expect(save(program)).toEqual(typedList);

    // The name of a stored program stays a name; the program does not run.
    loadText(program, '%%HP: T(3);\r\nP');
    expect(depth(program)).toBe(4);
    expect(prologueOf(program.emulator, 1)).toBe(prologues.globalName);

    // Trigraphs of mode 3 (2.3).
    loadText(program, '%%HP: T(3);\r\n\\<< 2 * \\>>');
    expect(save(program)).toEqual(typedProgram);

    // F(,) on a calculator with the dot: 3,5 is 3.5 (2.1).
    loadText(program, '%%HP: T(3)F(,);\r\n3,5');
    expect(save(program)).toEqual(objectFile('33920 000 000000000053 0'));
  }, long);

  /**
   * REQ-18: a pending alpha or left shift is the stack state (3.8), but would change EVAL; the engine presses ON first
   * (4), so the text still gives its parsed object, not evaluated (2.4).
   */
  test('a pending shift or alpha does not change the parse', () => {
    const program = OriginalProgram.startWithEmptyStack();
    program.press('LS(−) 2 × ENTER');
    const typedProgram = save(program);
    clear(program);

    program.press('α');
    loadText(program, '%%HP: T(3);\r\n« 2 * »');
    expect(depth(program)).toBe(1);
    expect(save(program)).toEqual(typedProgram);

    program.press('LS');
    loadText(program, '%%HP: T(3);\r\n1 2 +');
    expect(depth(program)).toBe(2);
    expect(prologueOf(program.emulator, 1)).toBe(prologues.program);
    expect(lines(program, 1)).toEqual(['1: 1 2 +']);
  }, long);

  /** hp48gx-objects.md, 3.1 (M): with flag −51 set, the calculator's mark is the comma, and F(.) is swapped. */
  test('the fraction mark of the calculator is flag −51', () => {
    const program = OriginalProgram.startWithEmptyStack();
    program.press('51 +/- SPC α α S F ENTER');

    loadText(program, '%%HP: T(3)F(.);\r\n3.5');
    expect(save(program)).toEqual(objectFile('33920 000 000000000053 0'));

    loadText(program, '%%HP: T(3);\r\n2,5');
    expect(save(program)).toEqual(objectFile('33920 000 000000000052 0'));
  }, long);

  /** REQ-19: the header HPHP48-K and the object; the stack and the memory stay unchanged (1.1, 1.2). */
  test('a save changes nothing', () => {
    const program = OriginalProgram.startWithEmptyStack();
    program.press('LS(−) 2 × ENTER');
    const before = memory(program);

    const file = save(program);

    expect(toLatin1(file.subarray(0, 8))).toBe('HPHP48-K');
    expect(file).toEqual(objectFile(twoTimes));
    expect(memory(program)).toEqual(before);
  }, long);

  /** REQ-20: a reason for each refused file, and the stack and the memory stay unchanged. */
  test('refused files change nothing', () => {
    const program = OriginalProgram.startWithEmptyStack();
    program.press('7 ENTER');
    const before = memory(program);

    // hp48gx-objects.md, 1.1, 1.3, 2.4, 3.7 step 1, and 9.
    const tooLarge = new Uint8Array(5 + 5 + 260_000);
    writeNumber(tooLarge, 0, prologues.string);
    writeNumber(tooLarge, 5, 5 + 260_000);
    for (const [file, reason] of [
      [fromLatin1('« 2 * »'), 'starts neither'],
      [fromLatin1('HPHP49-C'), 'HP 49'],
      [writeObjectFile('K', parseNibbles(twoTimes).slice(0, 20)), 'damaged'],
      [objectFile('12345 00000'), 'unknown prologue 54321'],
      [writeObjectFile('K', tooLarge), 'Insufficient Memory'],
      [fromLatin1('%%HP: T(3);\r\n  '), 'The text in the file holds no object.'],
    ] as const) {
      expect(load(program, file).reason).toContain(reason);
      expect(memory(program)).toEqual(before);
    }

    expect(lines(program, 1)).toEqual(['1: 7']);
  }, long);

  /** REQ-20: palparse refuses the text (2.4); the reason names the line and the column in the file (9). */
  test('invalid text names the position', () => {
    const program = OriginalProgram.startWithEmptyStack();
    program.press('7 ENTER');

    expect(loadText(program, '%%HP: T(3);\r\n{ 1 ]').reason).toBe('The text is not valid at line 2, column 5.');
    expect(loadText(program, '%%HP: T(3);\r\n1\r\n 2 }').reason).toBe('The text is not valid at line 3, column 4.');
    expect(depth(program)).toBe(1);
    expect(lines(program, 1)).toEqual(['1: 7']);
  }, long);

  /** REQ-20: an open command line, the calculator off, and other environments of 3.8 refuse; nothing changes. */
  test('a wrong moment gives a reason', () => {
    const program = OriginalProgram.startWithEmptyStack();
    const file = objectFile(real42);
    const commandLine = 'A command line is open. Enter it or cancel it with ON first.';
    const otherEnvironment = 'The calculator does not show the stack, for example because an input form or a program waits for a key. Leave it with ON first.';

    program.press('1');
    expect(load(program, file).reason).toBe(commandLine);
    expect(finish(program, program.emulator.saveObject()).reason).toBe(commandLine);
    program.press('ON');

    program.press('RS(ON)');
    expect(load(program, file).reason).toBe('The calculator is off. Switch it on with ON first.');
    program.press('ON');

    program.press('RS(CST)');
    expect(load(program, file).reason).toBe(otherEnvironment);
    program.press('ON');

    program.press('RS(ENTER)');
    expect(load(program, file).reason).toBe(otherEnvironment);
    program.press('ON');

    // 0 WAIT waits for a key in a program (3.8).
    program.press('0 SPC α α W A I T');
    tap(program, 'Enter');
    program.advance(1000);
    expect(finish(program, program.emulator.loadObject(file), false).reason).toBe(otherEnvironment);
    tap(program, 'Digit1');
    program.press('ON');

    // An empty stack has nothing to save (3.2).
    clear(program);
    expect(finish(program, program.emulator.saveObject())).toEqual({
      isDone: true, reason: 'The stack is empty, so there is nothing to save.',
    });
    expect(depth(program)).toBe(0);
  }, long);

  /** REQ-20: TRUE is a primitive code object of the ROM (1.3, M), and cannot be saved. */
  test('a primitive cannot be saved', () => {
    const program = OriginalProgram.startWithEmptyStack();
    program.press('7 ENTER');

    // Level 1 points to TRUE, as palparse leaves it (2.4); a stack level may point into the ROM (3.2).
    const { emulator } = program;
    writeNumber(emulator.machine.ram, readPointer(emulator, stackTop) - 0x80000, 0x03a81);

    expect(finish(program, emulator.saveObject())).toEqual({
      isDone: true, reason: 'The object on level 1 is a part of the ROM that cannot be saved.',
    });
  }, long);

  /** REQ-18: during 4 WAIT the program runs (3.6), so the load waits until the program waits for a key. */
  test('a load waits for a running program', () => {
    const program = OriginalProgram.startWithEmptyStack();
    program.press('4 SPC α α W A I T');
    tap(program, 'Enter');

    const start = program.elapsed;
    const exchange = finish(program, program.emulator.loadObject(objectFile(real42)), false);

    expect(exchange.reason).toBeUndefined();
    expect(program.elapsed - start).toBeGreaterThanOrEqual(3500);
    expect(program.elapsed - start).toBeLessThan(10_000);
    program.waitUntilIdle();
    expect(lines(program, 1)).toEqual(['1: 42.5']);
  }, long);

  /** REQ-18: a halted program allows a load at once, and CONT goes on (3.8, rule 4; decision of story 4). */
  test('a halted program allows a load', () => {
    const program = OriginalProgram.startWithEmptyStack();
    program.press('LS(−) 1 SPC α α H A L T SPC 2 ENTER EVAL');

    const exchange = program.emulator.loadObject(objectFile(real42));
    program.advance(100);
    expect(exchange).toEqual({ isDone: true });
    program.waitUntilIdle();
    expect(lines(program, 1)).toEqual(['1: 42.5']);

    program.press('LS(ON)');
    expect(lines(program, 3)).toEqual(['3: 1', '2: 42.5', '1: 2']);
  }, long);

  /** REQ-18: while a key is held, the load waits; keys of the user during a parse come after it. */
  test('an exchange waits for held keys', () => {
    const program = OriginalProgram.startWithEmptyStack();
    program.emulator.press('Digit7');
    const exchange = program.emulator.loadObject(objectFile(real42));
    program.advance(1000);
    expect(exchange.isDone).toBe(false);

    program.emulator.release('Digit7');
    program.press('ON');
    expect(finish(program, exchange).reason).toBeUndefined();

    const text = program.emulator.loadObject(fromLatin1('%%HP: T(3);\r\n« 2 * »'));
    program.advance(5);
    tap(program, 'Digit3');
    tap(program, 'Enter');
    finish(program, text);

    expect(text.reason).toBeUndefined();
    expect(lines(program, 3)).toEqual(['3: 42.5', '2: « 2 * »', '1: 3']);
  }, long);

  /** REQ-20: a cancel during a parse finishes it and leaves the stack as before. */
  test('a cancel during a parse leaves the stack', () => {
    const program = OriginalProgram.startWithEmptyStack();
    program.press('7 ENTER');

    const exchange = program.emulator.loadObject(fromLatin1('%%HP: T(3);\r\n« 2 * »'));
    while (!exchange.isDone && depth(program) === 1) {
      program.advance(1);
    }

    program.emulator.cancelExchange();
    expect(program.emulator.isExchanging).toBe(true);
    expect(finish(program, exchange).reason).toBe('The transfer was cancelled.');
    expect(program.emulator.isExchanging).toBe(false);
    expect(depth(program)).toBe(1);
    expect(lines(program, 1)).toEqual(['1: 7']);
  }, long);
});
