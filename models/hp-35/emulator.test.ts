import { expect, test } from 'vitest';
import { Hp35Emulator, instructionTime } from './emulator';
import { type Hp35Key, hp35Keys } from './key';
import {
  calculate, copyCToA, createCounter, createKeyRecorder, displayOff, fields, goToIfNoCarry, goToKey, loadDigit, noOperation,
  OwnProgram, selectBank, setPointer, testStatus, toggleDisplay,
} from './own-program';

/** Time, keys, and display of the emulator with programs of our own. The sources are sections of hp35-processor.md. */

const second = 1_000_000;
const dark = ' '.repeat(15);

const createRecorder = () => new Hp35Emulator(createKeyRecorder().toRom());

const readMantissa = ({ display }: Hp35Emulator) => display.slice(1, 11);

function pressShortly(emulator: Hp35Emulator, ...keys: Hp35Key[]): void {
  for (const key of keys) {
    emulator.press(key);
    emulator.release(key);
  }
}

/**
 * REQ-07, Time and start (L). The program counts every second instruction, so the count with and without a delay
 * of one instruction shows that there were neither 3570 nor 3572. 60 pieces are no whole microseconds.
 */
test.each([1, 60, 144, 100_000].flatMap((pieces) => [[pieces, 0], [pieces, 1]] as const))(
  'a second in %i pieces has 3571 instructions, delay %i',
  (pieces, delay) => {
    const emulator = new Hp35Emulator(createCounter(delay).toRom());
    for (let i = 0; i < pieces; i++) {
      emulator.advance(second / pieces);
    }

    expect(readMantissa(emulator)).toBe('0000001785');
  },
);

/** REQ-10, Display (P 11). The registers A and B with the sign of the mantissa first. */
test.each([
  ['01234567890012', '00000000000000', ' 1234567890  12'],
  ['91234567890912', '00200000000000', '-12.34567890-12'],
  ['91234567890912', '02000000000999', '-1.234567890   '],
  ['91234567890912', '00000000002000', '-1234567890.-12'],
  ['04200000000000', '20099999999999', ' .42           '],
  ['91234567890912', '92999999999999', ' 1.            '],
  ['91234567890912', '99999999999999', '               '],
  ['50000000000500', '00000000000000', ' 0000000000  00'], // Own choice: only 9 is a sign.
  ['01234567890012', '02200000000222', ' 1.234567890 12'], // Own choice: the display has one place for a point.
])('the display shows the registers %s and %s', (a, b, expected) => {
  const emulator = new Hp35Emulator(new OwnProgram().load(a, b, a).add(toggleDisplay).stop().toRom());
  emulator.advance(second);
  expect(emulator.display).toBe(expected);
});

/** Own choice: the program can load a digit above 9, and the display has no character for it. */
test('a digit above nine is dark', () => {
  const emulator = new Hp35Emulator(new OwnProgram()
    .add(setPointer(12), loadDigit(8), loadDigit(12), calculate(copyCToA, fields.W), toggleDisplay).stop().toRom());
  emulator.advance(second);
  expect(emulator.display).toBe(' 8 00000000  00');
});

/** REQ-10, Display (P 11): dark from the start until the program switches it on, and when it switches it off. */
test('the display is dark when the program switches it off', () => {
  const emulator = new Hp35Emulator(
    new OwnProgram().wait(20).add(toggleDisplay).wait(20).add(displayOff).stop().toRom(),
  );
  expect(emulator.display).toBe(dark);
  emulator.advance(20 * instructionTime);
  expect(emulator.display).toBe(dark);
  emulator.advance(instructionTime);
  expect(emulator.display).toBe(' 0000000000  00');
  emulator.advance(40 * instructionTime);
  expect(emulator.display).toBe(dark);
});

/** Display, ROM v2: while a key is held, the program darkens the display for 3 instructions, too short to be seen. */
test('a short dark moment is not shown', () => {
  const emulator = new Hp35Emulator(new OwnProgram()
    .add(toggleDisplay).wait(10).add(displayOff, noOperation, noOperation, toggleDisplay, goToIfNoCarry(1)).toRom());
  for (let i = 0; i < 100; i++) {
    emulator.advance(instructionTime);
    expect(emulator.display).toBe(' 0000000000  00');
  }
});

/** Section Keys (L), in octal. */
const codes: [key: Hp35Key, octalCode: string][] = [
  ['x^y', '06'], ['log', '04'], ['ln', '03'], ['e^x', '02'], ['CLR', '00'],
  ['√x', '56'], ['arc', '54'], ['sin', '53'], ['cos', '52'], ['tan', '50'],
  ['1/x', '16'], ['x⇄y', '14'], ['R↓', '13'], ['STO', '12'], ['RCL', '10'],
  ['↑', '76'], ['CHS', '73'], ['EEX', '72'], ['CLx', '70'],
  ['−', '66'], ['7', '64'], ['8', '63'], ['9', '62'],
  ['+', '26'], ['4', '24'], ['5', '23'], ['6', '22'],
  ['×', '36'], ['1', '34'], ['2', '33'], ['3', '32'],
  ['÷', '46'], ['0', '44'], ['.', '43'], ['π', '42'],
];

test('the code of each key is tested', () => expect(codes.map(([key]) => key).sort()).toEqual([...hp35Keys].sort()));

/** The word at the address of the key code switches the display on; all others stop in the dark. */
test.each(codes)('the key %s has the code %s', (key, octalCode) => {
  // Bank 0 waits for the key; the key instruction is in bank 1, so all codes are free there.
  const program = new OwnProgram()
    .add(goToIfNoCarry(100))
    .at(0, 100).add(testStatus(0), goToIfNoCarry(100), selectBank(1))
    .at(1, 0);
  for (let address = 0; address < 100; address++) {
    program.stop();
  }

  program.at(1, 103).add(goToKey).at(1, parseInt(octalCode, 8)).add(toggleDisplay);
  const emulator = new Hp35Emulator(program.toRom());
  emulator.advance(second);
  expect(emulator.display).toBe(dark);

  emulator.press(key);
  emulator.advance(second);
  expect(emulator.display).not.toBe(dark);
});

/** REQ-08, section Keys: the program serves each key once. */
test('a held key counts once', () => {
  const emulator = createRecorder();
  emulator.press('1');
  emulator.advance(2 * second);
  expect(readMantissa(emulator)).toBe('0000000001');

  emulator.release('1');
  emulator.advance(second);
  expect(readMantissa(emulator)).toBe('0000000001');

  emulator.press('1');
  emulator.advance(second);
  expect(readMantissa(emulator)).toBe('0000000011');
});

/** REQ-09, own choice (decision of 2026-12-23): short and quick presses count, also during a calculation. */
test('short presses wait in their order', () => {
  const emulator = createRecorder();
  pressShortly(emulator, '1', '3', '2', '2', '1');

  // The program is busy with the key 3 now.
  emulator.advance(second / 4);
  expect(readMantissa(emulator)).toBe('0000000013');
  pressShortly(emulator, '3');

  emulator.advance(3 * second);
  expect(readMantissa(emulator)).toBe('0000132213');
});

/** REQ-08, own choice: the device has one key code, so a second key waits until the first one is up. */
test('a second key waits for the first one', () => {
  const emulator = createRecorder();
  emulator.press('1');
  emulator.press('2');
  emulator.advance(second);
  expect(readMantissa(emulator)).toBe('0000000001');

  emulator.release('1');
  emulator.advance(second);
  expect(readMantissa(emulator)).toBe('0000000012');
});

/** Own choice: a key can go up that was pressed before the switch was ON. */
test('a release without a press does nothing', () => {
  const emulator = createRecorder();
  emulator.release('1');
  emulator.advance(second);
  expect(readMantissa(emulator)).toBe('0000000000');
});

/** INV-3: there is no global state, and without time nothing happens. */
test('two emulators are independent', () => {
  const rom = createKeyRecorder().toRom();
  const first = new Hp35Emulator(rom);
  const other = new Hp35Emulator(rom);
  first.press('1');
  other.press('2');

  first.advance(second);
  expect(readMantissa(first)).toBe('0000000001');
  expect(other.display).toBe(dark);
  other.advance(second);
  expect(readMantissa(other)).toBe('0000000002');
});
