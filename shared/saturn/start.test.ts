import { expect, test } from 'vitest';
import file from './cases/saturn.json';
import { KeyInterruptState } from './lines.ts';
import { SaturnProcessor } from './processor.ts';
import { TestBus } from './test-bus.ts';
import { readState, toText, writeState } from './test-state.ts';

/** REQ-02: the state after a hardware reset, hp48gx-processor.md, section Start, as StartTests.cs of Calcseum. */

const zero = '0000000000000000';

const expected = {
  A: zero, B: zero, C: zero, D: zero,
  R0: zero, R1: zero, R2: zero, R3: zero, R4: zero,
  D0: '00000', D1: '00000', PC: '00000', P: '0', ST: '0000', HST: '0',
  carry: '0', mode: 'HEX', out: '000',
  stack: '00000 00000 00000 00000 00000 00000 00000 00000',
  isAsleep: 'false', isInInterrupt: 'false', areKeyInterruptsOn: 'true', keyInterruptState: 'Waiting',
};

test('REQ-02: a new processor has the state of the start', () => {
  const processor = new SaturnProcessor(new TestBus());

  expect(readState(processor)).toEqual(expected);
  expect(processor.time).toBe(0);
});

test('REQ-02: reset restores the start and resets the devices', () => {
  const bus = new TestBus();
  const processor = new SaturnProcessor(bus);
  for (const [name, value] of Object.entries(file.start)) {
    writeState(processor, name, toText(value));
  }

  processor.carry = true;
  processor.isDecimal = true;
  processor.isAsleep = true;
  processor.isInInterrupt = true;
  processor.areKeyInterruptsOn = false;
  processor.keyInterruptState = KeyInterruptState.Served;
  processor.time = 1000;
  processor.wasNintActive = true;
  processor.wasOnActive = true;
  bus.clearLog();

  processor.reset();

  expect(readState(processor)).toEqual(expected);
  expect(processor.time).toBe(0);
  expect(processor.wasNintActive).toBe(false);
  expect(processor.wasOnActive).toBe(false);
  expect(bus.calls).toEqual(['reset']);
});
