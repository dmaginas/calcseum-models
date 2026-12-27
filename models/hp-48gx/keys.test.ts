import { expect, test } from 'vitest';
import { Hp48gxEmulator } from './emulator';
import { type Hp48gxKey, hp48gxKeys } from './key';
import { KeyMatrix } from './key-matrix';
import { KeyQueue } from './key-queue';
import { type Hp48gxMachine, unitsPerSecond } from './machine';
import { createMachine, findDarkPixels, sortPixels, writeRegister } from './machines';
import { OwnRom } from './own-rom';
import { Hp48gxPicture } from './picture';
import { parseRomFile } from './rom-file';

/** REQ-05: matrix and key queue, hp48gx-hardware.md, sections 4.1, 4.2, and 12.1, with programs of our own, as KeyTests.cs of Calcseum. */

/** Section 4.1: for each bit of OUT the keys at the bits 5 to 0 of IN. */
const matrix = `
- Tick Digit0 Point Space Add
RightShift A Digit1 Digit2 Digit3 Subtract
LeftShift Mth Digit4 Digit5 Digit6 Multiply
Alpha Sin Digit7 Digit8 Digit9 Divide
- Enter ChangeSign EnterExponent Delete Backspace
- Cos Tan SquareRoot Power Reciprocal
- Sto Eval Left Down Right
- Prg Cst Var Up Nxt
- B C D E F`;

/** The first pixel behind the keys in a row of the recorder. It marks the row as used. */
const usedPixel = 72;

const runningPixel: [number, number] = [130, 63];

/** The place of each key: bit of IN, bit of OUT. ON has the place that the key viewer gives it. */
const places = createPlaces();

const viewer = parseRomFile(OwnRom.create()).rom!;

function createPlaces(): Map<Hp48gxKey, [number, number]> {
  const result = new Map<Hp48gxKey, [number, number]>([['On', [15, 9]]]);
  matrix.trim().split('\n').forEach((row, y) => {
    row.trim().split(' ').forEach((name, column) => {
      if (name !== '-') {
        result.set(name as Hp48gxKey, [5 - column, y]);
      }
    });
  });

  return result;
}

function placeOf(key: Hp48gxKey): [number, number] {
  return places.get(key)!;
}

function run(machine: Hp48gxMachine, queue: KeyQueue, seconds: number): void {
  const end = machine.time + Math.trunc(seconds * unitsPerSecond);
  while (machine.time < end) {
    queue.update();
    machine.step();
  }
}

/**
 * A program that sleeps and writes the matrix into the next row of the picture at each interrupt: the pixel
 * x + 8y is the key at IN bit x and OUT bit y.
 */
function createRecorder({ sleepingOutput = 0x1ff, busyLoops = 0 } = {}): Hp48gxEmulator {
  const record = 0x00300;
  const rom = OwnRom.createWithDisplay().add('1F', '00008').add(OwnRom.maskKeys).loadC(busyLoops, 5);

  // C=C-1 A until it falls below 0. Then OUT, INTON, and sleep.
  const busy = rom.here;
  rom.add('CE').gotoIf('5', busy).loadC(sleepingOutput, 3).add(OwnRom.setOutput, '8080');
  const sleep = rom.here;
  rom.add(OwnRom.sleep).goto(sleep);

  rom.at(OwnRom.interrupt).goto(record).at(record).loadC(1, 5);
  const nextRow = rom.here;
  // B keeps OUT. DAT1=C with the byte of the keys, D1=D1+ 2, then the next bit of OUT.
  rom.add('D5', OwnRom.setOutput, OwnRom.readInputToC, '14D', '171', 'C5', 'D9').gotoIf('808A9', nextRow);
  // The mark of the row, and D1=D1+ 16 to the next one.
  rom.loadC(1, 1).add('15D0', '17F').loadC(0x1ff, 3).add(OwnRom.setOutput);
  // ON would interrupt again, so wait until it is up.
  const waitForOn = rom.here;
  rom.add(OwnRom.readInputToC).gotoIf('808BF', waitForOn).add(OwnRom.returnFromInterrupt);
  return new Hp48gxEmulator(rom.toRom());
}

/** The first key of each row that the program has written. A row without a key is ON. */
function readRecord(emulator: Hp48gxEmulator): Hp48gxKey[] {
  const picture = emulator.readPicture();
  const keys: Hp48gxKey[] = [];
  for (let y = 0; y < Hp48gxPicture.height && picture.isDark(usedPixel, y); y++) {
    const down = [...places].filter(([key, [x, row]]) => key !== 'On' && picture.isDark(x + 8 * row, y));
    expect(down.length).toBeLessThanOrEqual(1);
    keys.push(down.length === 0 ? 'On' : down[0]![0]);
  }

  return keys;
}

function click(emulator: Hp48gxEmulator, key: Hp48gxKey): void {
  emulator.press(key);
  emulator.release(key);
}

test('the matrix has all 49 keys', () => expect([...places.keys()].sort()).toEqual([...hp48gxKeys].sort()));

test('each key alone has its place', () => {
  for (const key of hp48gxKeys) {
    const emulator = new Hp48gxEmulator(viewer);
    emulator.press(key);
    emulator.advance(20);
    expect(findDarkPixels(emulator.readPicture()), key).toEqual([placeOf(key), runningPixel]);

    emulator.release(key);
    emulator.advance(100);
    expect(findDarkPixels(emulator.readPicture()), key).toEqual([runningPixel]);
  }
});

/** New in the port, REQ-05: each of the 49 keys sets its bit of IN for its bit of OUT, and only there. */
test('each key sets its bit of the matrix', () => {
  for (const key of hp48gxKeys) {
    const keys = new KeyMatrix();
    keys.set(key, true);
    const [x, y] = placeOf(key);
    const bit = key === 'On' ? 0x8000 : 1 << x;
    const row = key === 'On' ? 0 : 1 << y;

    expect([keys.read(row), keys.read(0x1ff), keys.read(0x1ff & ~row)], key).toEqual([bit, bit, key === 'On' ? bit : 0]);
    keys.set(key, false);
    expect(keys.read(0x1ff), key).toBe(0);
  }
});

test.each<[Hp48gxKey, Hp48gxKey]>([
  ['Digit5', 'Digit6'],
  ['Digit5', 'F'],
  ['On', 'D'],
])('two keys combine (%s and %s)', (first, second) => {
  const emulator = new Hp48gxEmulator(viewer);
  emulator.press(first);
  emulator.press(second);

  emulator.advance(100);

  expect(findDarkPixels(emulator.readPicture())).toEqual(sortPixels([placeOf(first), placeOf(second), runningPixel]));
});

/** Section 4.2: the rows combine by OR, and ON needs none. */
test('the input combines the selected rows', () => {
  const keys = new KeyMatrix();
  keys.set('Digit5', true);
  keys.set('F', true);
  keys.set('A', true);

  expect([0x801, 0x004, 0x100, 0x002, 0x1ff].map((output) => keys.read(output))).toEqual([0, 0x04, 0x01, 0x10, 0x15]);
  keys.set('On', true);
  expect([0x000, 0x004].map((output) => keys.read(output))).toEqual([0x8000, 0x8004]);
});

test('a short press counts once', () => {
  const emulator = createRecorder();
  emulator.press('Digit7');
  emulator.advance(1);
  emulator.release('Digit7');

  emulator.advance(1000);

  expect(readRecord(emulator)).toEqual(['Digit7']);
});

test('quick keys count in their order', () => {
  const emulator = createRecorder();
  const keys: Hp48gxKey[] = [
    'Digit3', 'Digit1', 'Digit4', 'Digit1', 'Digit5',
    'Digit9', 'Digit2', 'Digit6', 'Digit5', 'Digit5',
  ];

  keys.forEach((key) => click(emulator, key));
  emulator.advance(1200);

  expect(readRecord(emulator)).toEqual(keys);
});

test('the next key waits 30 milliseconds after a press and 70 after a release', () => {
  const emulator = createRecorder();
  click(emulator, 'Digit1');
  click(emulator, 'Digit2');

  emulator.advance(99);
  expect(readRecord(emulator)).toEqual(['Digit1']);
  emulator.advance(4);
  expect(readRecord(emulator)).toEqual(['Digit1', 'Digit2']);
});

/**
 * New in the port: the emulator moves the origin of the machine time back by a whole second while the next key waits.
 * The wait of the previous test stays the same.
 */
test('the next key waits the same time when the origin of the time moves', () => {
  const emulator = createRecorder();
  emulator.advance(990);
  click(emulator, 'Digit1');
  click(emulator, 'Digit2');

  // At 1.04 s the origin moves by one second.
  emulator.advance(50);
  expect(emulator.machine.time).toBeLessThan(unitsPerSecond);
  emulator.advance(49);
  expect(readRecord(emulator)).toEqual(['Digit1']);
  emulator.advance(4);
  expect(readRecord(emulator)).toEqual(['Digit1', 'Digit2']);
});

/** The program blocks the interrupts of the keys for about 0.3 s. */
test('keys wait until the program allows their interrupt', () => {
  const emulator = createRecorder({ busyLoops: 43_000 });
  click(emulator, 'Digit1');
  click(emulator, 'Digit2');

  emulator.advance(250);
  expect(readRecord(emulator)).toEqual([]);
  emulator.advance(250);
  expect(readRecord(emulator)).toEqual(['Digit1', 'Digit2']);
});

/** A program that is switched off sleeps with OUT = 0. Then only ON counts, here by an empty row. */
test('a key that nobody looks at is dropped and does not block ON', () => {
  const emulator = createRecorder({ sleepingOutput: 0 });
  emulator.advance(10);
  click(emulator, 'Digit1');
  emulator.press('Digit2');
  click(emulator, 'On');
  emulator.advance(200);
  expect(readRecord(emulator)).toEqual(['On']);

  // From now on, the program looks at all keys. The one that is still held stays dropped.
  emulator.release('Digit2');
  click(emulator, 'Digit3');
  emulator.advance(200);
  expect(readRecord(emulator)).toEqual(['On', 'Digit3']);
});

test('a key that waits when the program switches off does not block ON', () => {
  const emulator = createRecorder({ sleepingOutput: 0, busyLoops: 1000 });
  click(emulator, 'Digit1');
  click(emulator, 'On');

  emulator.advance(300);

  expect(readRecord(emulator)).toEqual(['On']);
});

/** A program that sleeps with an interrupt in service gets no other one, so ON must not wait for it. */
test.each([true, false])('ON wakes and is released although no interrupt can come (asleep %s)', (startsAsleep) => {
  const machine = createMachine();
  machine.processor.isInInterrupt = true;
  machine.processor.areKeyInterruptsOn = false;
  machine.processor.isAsleep = startsAsleep;
  const queue = new KeyQueue(machine);
  queue.press('On');
  queue.release('On');
  if (!startsAsleep) {
    // ON goes down too early, and then the program goes to sleep.
    run(machine, queue, 0.4);
    expect(machine.readInput(0)).toBe(0x8000);
    machine.processor.isAsleep = true;
  }

  run(machine, queue, 0.025);
  expect(machine.readInput(0)).toBe(0x8000);
  expect(machine.processor.isAsleep).toBe(false);
  run(machine, queue, 0.010);
  expect(machine.readInput(0)).toBe(0);
});

/** ON goes up for one step, and a timer wakes the program in this step. ON still goes down again, and no later key is lost. */
test('ON goes down again although a timer wakes the program', () => {
  const allRows = 0x1ff;
  const machine = createMachine();
  machine.processor.isInInterrupt = true;
  machine.processor.areKeyInterruptsOn = false;
  const queue = new KeyQueue(machine);
  queue.press('On');
  queue.release('On');
  queue.press('Digit5');
  run(machine, queue, 0.1);

  // TIMER1 has expired, and WKE is set.
  writeRegister(machine, 0x37, 8);
  writeRegister(machine, 0x2e, 4);
  machine.processor.isAsleep = true;
  queue.update();
  expect(machine.readInput(0)).toBe(0);
  machine.step();
  expect(machine.processor.isAsleep).toBe(false);
  queue.update();
  expect(machine.readInput(0)).toBe(0x8000);

  // The program leaves its interrupt. ON gets its own one and goes up, and the next key follows.
  machine.processor.isInInterrupt = false;
  machine.processor.out = allRows;
  run(machine, queue, 0.05);
  expect(machine.readInput(allRows)).toBe(0);
  run(machine, queue, 0.07);
  expect(machine.readInput(allRows)).not.toBe(0);
});

/**
 * A program with an interrupt in service waits for the release of a key. ON goes up after 500 ms, but another key
 * waits for its interrupt, because a calculation can take longer.
 */
test.each<[Hp48gxKey, boolean]>([
  ['On', false],
  ['Digit5', true],
])('only ON goes up without its interrupt (%s)', (key, staysDown) => {
  const allRows = 0x1ff;
  const machine = createMachine();
  machine.processor.isInInterrupt = true;
  const queue = new KeyQueue(machine);
  queue.press(key);
  queue.release(key);

  run(machine, queue, 0.49);
  expect(machine.readInput(allRows)).not.toBe(0);
  run(machine, queue, 0.02);
  expect(machine.readInput(allRows) !== 0).toBe(staysDown);
});

test('a repeated press and an unknown release are ignored', () => {
  const emulator = createRecorder();
  emulator.release('Digit1');
  emulator.press('Digit2');
  emulator.press('Digit2');
  emulator.release('Digit2');
  click(emulator, 'Digit3');

  emulator.advance(500);

  expect(readRecord(emulator)).toEqual(['Digit2', 'Digit3']);
});

/** Many short times are as long as one long time. TimeSpan.FromTicks(1) is 100 ns, 0.0001 ms. */
test('parts of the time are not lost', () => {
  const emulator = createRecorder();
  click(emulator, 'Digit1');
  click(emulator, 'Digit2');

  for (let i = 0; i < 1_030_000; i++) {
    emulator.advance(0.0001);
  }

  expect(readRecord(emulator)).toEqual(['Digit1', 'Digit2']);
});
