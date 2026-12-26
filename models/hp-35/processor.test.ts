import { describe, expect, test } from 'vitest';
import {
  calculate, call, clearC, clearRegisters, clearStatus, copyAToB, copyCToA, copyMToC, decreasePointer, displayOff,
  exchangeBAndC, exchangeCAndM, fields, goToIfNoCarry, goToKey, increaseC, increasePointer, loadDigit, noOperation,
  OwnProgram, resetStatus, returnToCaller, rotateDown, selectBank, setPointer, setStatus, shiftALeft, stackDown, stackUp,
  testPointer, testStatus, toggleDisplay,
} from './own-program';
import { Hp35Processor } from './processor';

/**
 * Small programs of our own for each instruction, as in tests/Calcseum.Hp35.Tests of Calcseum. The source of each test
 * is a section of hp35-processor.md: "P" is the patent, "L" is Jacques Laporte, "ROM v2" is a rule that the original
 * program showed.
 */

const digits = '91234567890123';
const { P, mantissa, X, W, WP, MS, XS, S } = fields;

/** Executes the words that the program has added, or as many instructions as the test says. */
function run(program: OwnProgram, steps = program.here): Hp35Processor {
  const processor = new Hp35Processor(program.toRom());
  for (let i = 0; i < steps; i++) {
    processor.step();
  }

  return processor;
}

/** The highest digit first. */
const text = (register: readonly number[]) => register.toReversed().join('');

const findSetBits = ({ status }: Hp35Processor) => [...status.keys()].filter((bit) => status[bit]);

/**
 * P 17, 20, Arithmetic operations. The registers A, B, and C before and after; the operation works on the field M,
 * so the first and the last three digits stay. The results were calculated separately with whole numbers.
 */
const operations: [name: string, operation: number, before: string, after: string, carry: boolean][] = [
  ['0 - B, compare', 0b00000, '71234567890471 80987654321582 66000000005693', '71234567890471 80987654321582 66000000005693', true],
  ['0 - B, compare', 0b00000, '70000000000471 80000000000582 60000000000693', '70000000000471 80000000000582 60000000000693', false],
  ['0 to B', 0b00001, '71234567890471 80987654321582 66000000005693', '71234567890471 80000000000582 66000000005693', false],
  ['A - C, compare', 0b00010, '71234567890471 80987654321582 66000000005693', '71234567890471 80987654321582 66000000005693', true],
  ['A - C, compare', 0b00010, '79999999999471 80000000001582 60000000001693', '79999999999471 80000000001582 60000000001693', false],
  ['C - 1, compare', 0b00011, '71234567890471 80987654321582 66000000005693', '71234567890471 80987654321582 66000000005693', false],
  ['C - 1, compare', 0b00011, '70000000000471 80000000000582 60000000000693', '70000000000471 80000000000582 60000000000693', true],
  ['B to C', 0b00100, '71234567890471 80987654321582 66000000005693', '71234567890471 80987654321582 60987654321693', false],
  ['0 - C to C', 0b00101, '71234567890471 80987654321582 66000000005693', '71234567890471 80987654321582 63999999995693', true],
  ['0 - C to C', 0b00101, '70000000000471 80000000000582 60000000000693', '70000000000471 80000000000582 60000000000693', false],
  ['0 to C', 0b00110, '71234567890471 80987654321582 66000000005693', '71234567890471 80987654321582 60000000000693', false],
  ['0 - C - 1 to C', 0b00111, '71234567890471 80987654321582 66000000005693', '71234567890471 80987654321582 63999999994693', true],
  ['shift A left', 0b01000, '71234567890471 80987654321582 66000000005693', '72345678900471 80987654321582 66000000005693', false],
  ['A to B', 0b01001, '71234567890471 80987654321582 66000000005693', '71234567890471 81234567890582 66000000005693', false],
  ['A - C to C', 0b01010, '71234567890471 80987654321582 66000000005693', '71234567890471 80987654321582 65234567885693', true],
  ['A - C to C', 0b01010, '79999999999471 80000000001582 60000000001693', '79999999999471 80000000001582 69999999998693', false],
  ['C - 1 to C', 0b01011, '71234567890471 80987654321582 66000000005693', '71234567890471 80987654321582 66000000004693', false],
  ['C - 1 to C', 0b01011, '70000000000471 80000000000582 60000000000693', '70000000000471 80000000000582 69999999999693', true],
  ['C to A', 0b01100, '71234567890471 80987654321582 66000000005693', '76000000005471 80987654321582 66000000005693', false],
  ['0 - C, compare', 0b01101, '71234567890471 80987654321582 66000000005693', '71234567890471 80987654321582 66000000005693', true],
  ['0 - C, compare', 0b01101, '70000000000471 80000000000582 60000000000693', '70000000000471 80000000000582 60000000000693', false],
  ['A + C to C', 0b01110, '71234567890471 80987654321582 66000000005693', '71234567890471 80987654321582 67234567895693', false],
  ['A + C to C', 0b01110, '79999999999471 80000000001582 60000000001693', '79999999999471 80000000001582 60000000000693', true],
  ['C + 1 to C', 0b01111, '71234567890471 80987654321582 66000000005693', '71234567890471 80987654321582 66000000006693', false],
  ['C + 1 to C', 0b01111, '70000000000471 80987654321582 69999999999693', '70000000000471 80987654321582 60000000000693', true],
  ['A - B, compare', 0b10000, '71234567890471 80987654321582 66000000005693', '71234567890471 80987654321582 66000000005693', false],
  ['A - B, compare', 0b10000, '70000000000471 80987654321582 69999999999693', '70000000000471 80987654321582 69999999999693', true],
  ['exchange B and C', 0b10001, '71234567890471 80987654321582 66000000005693', '71234567890471 86000000005582 60987654321693', false],
  ['shift C right', 0b10010, '71234567890471 80987654321582 66000000005693', '71234567890471 80987654321582 60600000000693', false],
  ['A - 1, compare', 0b10011, '71234567890471 80987654321582 66000000005693', '71234567890471 80987654321582 66000000005693', false],
  ['A - 1, compare', 0b10011, '70000000000471 80000000000582 60000000000693', '70000000000471 80000000000582 60000000000693', true],
  ['shift B right', 0b10100, '71234567890471 80987654321582 66000000005693', '71234567890471 80098765432582 66000000005693', false],
  ['C + C to C', 0b10101, '71234567890471 80987654321582 66000000005693', '71234567890471 80987654321582 62000000010693', true],
  ['C + C to C', 0b10101, '79999999999471 80000000001582 60000000001693', '79999999999471 80000000001582 60000000002693', false],
  ['shift A right', 0b10110, '71234567890471 80987654321582 66000000005693', '70123456789471 80987654321582 66000000005693', false],
  ['0 to A', 0b10111, '71234567890471 80987654321582 66000000005693', '70000000000471 80987654321582 66000000005693', false],
  ['A - B to A', 0b11000, '71234567890471 80987654321582 66000000005693', '70246913569471 80987654321582 66000000005693', false],
  ['A - B to A', 0b11000, '70000000000471 80987654321582 69999999999693', '79012345679471 80987654321582 69999999999693', true],
  ['exchange A and B', 0b11001, '71234567890471 80987654321582 66000000005693', '70987654321471 81234567890582 66000000005693', false],
  ['A - C to A', 0b11010, '71234567890471 80987654321582 66000000005693', '75234567885471 80987654321582 66000000005693', true],
  ['A - C to A', 0b11010, '79999999999471 80000000001582 60000000001693', '79999999998471 80000000001582 60000000001693', false],
  ['A - 1 to A', 0b11011, '71234567890471 80987654321582 66000000005693', '71234567889471 80987654321582 66000000005693', false],
  ['A - 1 to A', 0b11011, '70000000000471 80000000000582 60000000000693', '79999999999471 80000000000582 60000000000693', true],
  ['A + B to A', 0b11100, '71234567890471 80987654321582 66000000005693', '72222222211471 80987654321582 66000000005693', false],
  ['A + B to A', 0b11100, '79999999999471 80000000001582 60000000001693', '70000000000471 80000000001582 60000000001693', true],
  ['exchange A and C', 0b11101, '71234567890471 80987654321582 66000000005693', '76000000005471 80987654321582 61234567890693', false],
  ['A + C to A', 0b11110, '71234567890471 80987654321582 66000000005693', '77234567895471 80987654321582 66000000005693', false],
  ['A + C to A', 0b11110, '79999999999471 80000000001582 60000000001693', '70000000000471 80000000001582 60000000001693', true],
  ['A + 1 to A', 0b11111, '71234567890471 80987654321582 66000000005693', '71234567891471 80987654321582 66000000005693', false],
  ['A + 1 to A', 0b11111, '79999999999471 80000000001582 60000000001693', '70000000000471 80000000001582 60000000001693', true],
];

test.each(operations)('%s works on its field (%i, %s)', (_, operation, before, after, carry) => {
  const [a, b, c] = before.split(' ') as [string, string, string];
  const processor = run(new OwnProgram().load(a, b, c).add(calculate(operation, mantissa)));
  expect([processor.a, processor.b, processor.c].map(text).join(' ')).toBe(after);
  expect(processor.carry).toBe(carry);
});

test('each arithmetic operation has a test', () =>
  expect(new Set(operations.map(([, operation]) => operation)).size).toBe(32));

/** Section Fields: 0 to C clears the digits of the field. The pointer stands at 5. */
test.each([
  ['P', 'L', P, '91234567090123'],
  ['M', 'L', mantissa, '90000000000123'],
  ['X', 'ROM v2', X, '91234567890000'],
  ['W', 'L', W, '00000000000000'],
  ['WP', 'L', WP, '91234567000000'],
  ['MS', 'ROM v2', MS, '00000000000123'],
  ['XS', 'ROM v2', XS, '91234567890023'],
  ['S', 'L', S, '01234567890123'],
])('the field %s has its digits (%s)', (_, _source, field, expected) =>
  expect(text(run(new OwnProgram().loadC(digits).add(setPointer(5), calculate(clearC, field))).c)).toBe(expected));

/** P 17: the carry comes out of the highest digit of the field, not of the register. */
test.each([
  [X, '00000000000999', true],
  [X, '00000000000899', false],
  [XS, '00000000000900', true],
  [W, '00000000000999', false],
])('the carry comes out of the field %i of %s: %s', (field, c, carry) =>
  expect(run(new OwnProgram().loadC(c).add(calculate(increaseC, field))).carry).toBe(carry));

describe('pointer', () => {
  /** Own choice: at 14 and 15 is no digit, so P is empty and WP is the whole register. */
  test.each([[14, P, digits], [14, WP, '00000000000000'], [15, P, digits], [15, WP, '00000000000000']])(
    'can stand at %i, above the digits, with the field %i',
    (pointer, field, expected) =>
      expect(text(run(new OwnProgram().loadC(digits).add(setPointer(pointer), calculate(clearC, field))).c)).toBe(expected),
  );

  /** P 18, 19: load a digit at the pointer, then pointer - 1. */
  test('moves when a digit is loaded', () => {
    const processor = run(new OwnProgram().add(setPointer(12), loadDigit(4), loadDigit(7)));
    expect([text(processor.c), processor.pointer]).toEqual(['04700000000000', 10]);
  });

  /** ROM v2: the pointer counts from 0 down to 15, and a digit that is loaded there is lost. */
  test('counts from 0 down to 15', () => {
    const processor = run(new OwnProgram().add(setPointer(0), loadDigit(4), loadDigit(7), loadDigit(8), loadDigit(9)));
    expect([text(processor.c), processor.pointer]).toEqual(['90000000000004', 12]);
  });

  /** P 17 to 19, section Instructions. */
  test.each([
    [7, [setPointer(7)]],
    [6, [setPointer(7), decreasePointer]],
    [8, [setPointer(7), increasePointer]],
    [15, [setPointer(0), decreasePointer]], // ROM v2
    [0, [setPointer(15), increasePointer]], // Own choice, the reverse of the line before.
  ])('is set and moves to %i', (expected, words) =>
    expect(run(new OwnProgram().add(...words)).pointer).toBe(expected));

  /** P 17 to 19. */
  test.each([[6, false], [7, true], [8, false]])('at 7 is compared with %i: %s', (digit, carry) =>
    expect(run(new OwnProgram().add(setPointer(7), testPointer(digit))).carry).toBe(carry));
});

describe('status bits', () => {
  /** P 17, 18. */
  test('are set and reset', () => {
    const all = Array.from({ length: 12 }, (_, bit) => bit);
    const program = new OwnProgram().add(...all.map(setStatus));
    expect(findSetBits(run(program))).toEqual(all);
    expect(findSetBits(run(program.add(resetStatus(7))))).toEqual(all.filter((bit) => bit !== 7));
    expect(findSetBits(run(program.add(clearStatus)))).toEqual([]);
  });

  /** P 17, 18. The question does not change the bit. */
  test('go into the carry', () => {
    const set = run(new OwnProgram().add(setStatus(11), testStatus(11)));
    expect([set.carry, set.status[11]]).toEqual([true, true]);
    expect(run(new OwnProgram().add(setStatus(11), testStatus(10))).carry).toBe(false);
  });
});

/** P 18, REQ-01: the next instruction resets the carry, so only a jump directly after it stays away. */
test('a jump needs a reset carry', () => {
  const setCarry = [setPointer(3), testPointer(3)];
  expect(run(new OwnProgram().add(...setCarry, goToIfNoCarry(200))).address).toBe(3);
  expect(run(new OwnProgram().add(...setCarry, noOperation, goToIfNoCarry(200))).address).toBe(200);
  expect(run(new OwnProgram().add(...setCarry, goToIfNoCarry(200), goToIfNoCarry(201))).address).toBe(201);
});

/** P 18: every instruction resets the carry, except those that set it. */
test.each(Object.entries({
  noOperation, clearStatus, decreasePointer, increasePointer, toggleDisplay, displayOff, exchangeCAndM, stackUp, stackDown,
  copyMToC, rotateDown, clearRegisters, returnToCaller, goToKey,
  setStatus: setStatus(3), resetStatus: resetStatus(3), setPointer: setPointer(3), loadDigit: loadDigit(3),
  selectBank: selectBank(1), call: call(10), copyAToB: calculate(copyAToB, W), shiftALeft: calculate(shiftALeft, W),
}))('%s resets the carry', (_, word) => {
  const program = new OwnProgram().add(setPointer(3), testPointer(3), word);
  expect(run(program, 2).carry).toBe(true);
  expect(run(program).carry).toBe(false);
});

/** P 15, 16: the subroutine returns to the word after the call. A call does not ask for the carry. */
test('a subroutine returns to the next word', () => {
  const program = new OwnProgram()
    .add(setPointer(3), testPointer(3), call(100), setStatus(5))
    .at(0, 100).add(setStatus(4), returnToCaller);

  const called = run(program, 3);
  expect([called.address, called.returnAddress]).toEqual([100, 3]);

  const returned = run(program, 6);
  expect([returned.address, findSetBits(returned)]).toEqual([4, [4, 5]]);
});

/** Section Instructions: the address goes on with the next word. Calls and jumps stay in the bank. */
test.each([1, 2])('the selected bank %i goes on with the next word', (bank) => {
  const program = new OwnProgram()
    .add(noOperation, selectBank(bank))
    .at(bank, 2).add(setStatus(bank), call(50), goToIfNoCarry(60))
    .at(bank, 50).add(returnToCaller)
    .at(bank, 60).add(setStatus(bank + 5), selectBank(0))
    .at(0, 62).add(setStatus(9));

  const processor = run(program, 9);
  expect([processor.bank, processor.address]).toEqual([0, 63]);
  expect(findSetBits(processor)).toEqual([bank, bank + 5, 9]);
});

/** Own choice: a bank without a ROM contains only "no operation". */
test('a missing bank does nothing', () => {
  const processor = run(new OwnProgram().add(selectBank(7)), 1000);
  expect([processor.bank, processor.isDisplayOn]).toEqual([7, false]);
});

/**
 * P 22, 26, section Instructions. The program loads 1 into C, 2 into D, 3 into E, 4 into F, 5 into M, 6 into A,
 * and 7 into B, each at digit 0. The result has the order A, B, C, D, E, F, M.
 */
test.each(Object.entries({
  noOperation: [noOperation, '6712345'],
  exchangeCAndM: [exchangeCAndM, '6752341'],
  stackUp: [stackUp, '6711235'],
  stackDown: [stackDown, '2713445'],
  copyMToC: [copyMToC, '6752345'],
  rotateDown: [rotateDown, '6723415'],
  clearRegisters: [clearRegisters, '0000000'],
} satisfies Record<string, [number, string]>))('%s moves the registers', (_, [word, expected]) => {
  const program = new OwnProgram();
  const copies = [
    [7, calculate(exchangeBAndC, W)], [6, calculate(copyCToA, W)], [5, exchangeCAndM],
    [4, stackUp], [3, stackUp], [2, stackUp], [1, noOperation],
  ] as const;
  for (const [digit, copy] of copies) {
    program.add(setPointer(0), loadDigit(digit), copy);
  }

  const { a, b, c, d, e, f, m } = run(program.add(word as number));
  expect([a, b, c, d, e, f, m].map((register) => register[0]).join('')).toBe(expected);
});

/** Section Instructions: toggle and off. */
test.each([
  ['nothing', [], false],
  ['toggle', [toggleDisplay], true],
  ['toggle twice', [toggleDisplay, toggleDisplay], false],
  ['toggle and off', [toggleDisplay, displayOff], false],
  ['off twice', [displayOff, displayOff], false],
])('the program switches the display: %s', (_, words, isOn) =>
  expect(run(new OwnProgram().add(...words)).isDisplayOn).toBe(isOn));

/** P 21: S0 is set again with every instruction while the key is down. The code stays stored. */
test('a key sets its status bit while it is down', () => {
  const processor = new Hp35Processor(new OwnProgram()
    .add(noOperation, resetStatus(0), noOperation, testStatus(0), resetStatus(0), testStatus(0), goToKey).toRom());
  processor.pressKey(33);

  processor.step();
  expect(processor.status[0]).toBe(true);
  processor.step();
  expect(processor.status[0]).toBe(false);
  processor.step();
  expect(processor.status[0]).toBe(true);

  processor.releaseKey();
  expect([processor.step(), processor.carry]).toEqual(['none', true]);
  processor.step();
  expect([processor.step(), processor.carry]).toEqual(['no key found', false]);
  expect([processor.step(), processor.address]).toEqual(['key fetched', 33]);
});

/** Address 0 of bank 0: L, P 13. The rest: own choice, section Time and start. */
test('everything starts with zero', () => {
  const processor = run(new OwnProgram());
  const { bank, address, pointer, carry, isDisplayOn, a, b, c, d, e, f, m } = processor;
  expect({ bank, address, pointer, carry, isDisplayOn })
    .toEqual({ bank: 0, address: 0, pointer: 0, carry: false, isDisplayOn: false });
  expect(findSetBits(processor)).toEqual([]);
  expect([a, b, c, d, e, f, m].map(text)).toEqual(Array(7).fill('0'.repeat(14)));
});
