import { expect, test } from 'vitest';
import type { SaturnBus } from './bus.ts';
import { KeyInterruptState } from './lines.ts';
import { canJump, getLength, isUndefined, nibble } from './opcode-map.ts';
import { SaturnProcessor } from './processor.ts';
import { toHex } from './test-bus.ts';
import { readState } from './test-state.ts';

/**
 * REQ-02: the processor knows every code and reads exactly the nibbles that belong to it, as
 * tests/Calcseum.Saturn.Tests/AllCodesTests.cs of Calcseum. Sources: hp48gx-processor.md, sections Opcode map and
 * Undefined codes.
 */

const codeCount = 1 << 20;
const undefinedTime = 22;

/** The code stands here. The data addresses below are far away from it. */
const start = 0x40000;

const maxFailures = 50;

/** A code and nothing else. Behind its five nibbles stand different ones that are not 0. */
class CodeBus implements SaturnBus {
  static readonly #window = 0x100;

  #code = 0;

  /** The number of reads near the code. */
  codeReads = 0;

  isInOrder = true;

  hasOtherCalls = false;

  readonly lines = 0;

  begin(code: number): void {
    this.#code = code;
    this.codeReads = 0;
    this.isInOrder = true;
    this.hasOtherCalls = false;
  }

  read(address: number): number {
    const offset = address - start;
    if (offset < -CodeBus.#window || offset >= CodeBus.#window) {
      this.hasOtherCalls = true;
      return 0;
    }

    this.isInOrder &&= offset === this.codeReads;
    this.codeReads++;
    return offset >= 0 && offset < 5 ? nibble(this.#code, offset) : (offset & 7) + 1;
  }

  write(): void {
    this.hasOtherCalls = true;
  }

  configure(): void {
    this.hasOtherCalls = true;
  }

  unconfigure(): void {
    this.hasOtherCalls = true;
  }

  identify(): number {
    this.hasOtherCalls = true;
    return 0;
  }

  reset(): void {
    this.hasOtherCalls = true;
  }

  requestService(): number {
    this.hasOtherCalls = true;
    return 0;
  }

  readInput(): number {
    return 0;
  }

  setOutput(): void {
    this.hasOtherCalls = true;
  }

  isRegisterMemory(): boolean {
    return false;
  }
}

/** Sets all of the state, because the code before may have changed it. */
function fill(processor: SaturnProcessor): void {
  processor.a = 0x123456789ab81230n;
  processor.b = 0x23456789abc92341n;
  processor.c = 0x3456789abcda3452n;
  processor.d = 0x456789abcdeb4563n;
  for (let i = 0; i < 5; i++) {
    processor.r[i] = 0x56789abcdef01234n + BigInt(i);
  }

  processor.d0 = 0xb2000;
  processor.d1 = 0xc3001;
  processor.pc = start;
  processor.p = 3;
  processor.st = 0x5a5a;
  processor.hst = 0;
  processor.carry = false;
  processor.isDecimal = false;
  processor.out = 0;
  for (let i = 0; i < 8; i++) {
    processor.returnStack[i] = 0xd0000 + i;
  }

  processor.time = 0;
  processor.isAsleep = false;
  processor.isInInterrupt = false;
  processor.areKeyInterruptsOn = true;
  processor.keyInterruptState = KeyInterruptState.Waiting;
}

test('REQ-02: every code has the length of the map', () => {
  const bus = new CodeBus();
  const processor = new SaturnProcessor(bus);
  const reported: number[] = [];
  processor.onUndefinedCode = (address) => reported.push(address);
  const failures: string[] = [];
  for (let code = 0; code < codeCount && failures.length < maxFailures; code++) {
    bus.begin(code);
    fill(processor);
    reported.length = 0;
    const isUndefinedCode = isUndefined(code);
    const before = isUndefinedCode ? readState(processor) : undefined;

    processor.step();

    const name = toHex(code, 5);
    const length = getLength(code);
    if (bus.codeReads !== length || !bus.isInOrder) {
      failures.push(`${name}: read ${bus.codeReads} nibbles, in order: ${bus.isInOrder}, expected ${length}`);
    }

    if (!canJump(code) && processor.pc !== start + length) {
      failures.push(`${name}: PC ${toHex(processor.pc, 5)}, expected ${toHex(start + length, 5)}`);
    }

    if (reported.join() !== (isUndefinedCode ? String(start) : '')) {
      failures.push(`${name}: undefined ${isUndefinedCode}, but reported ${reported.length} times`);
    }

    if (before !== undefined) {
      before.PC = toHex(start + length, 5);
      const after = readState(processor);
      if (processor.time !== undefinedTime || bus.hasOtherCalls
        || Object.entries(after).some(([key, value]) => before[key] !== value)) {
        failures.push(`${name}: undefined, but it has an effect or the time ${processor.time}`);
      }
    } else if (processor.time <= 0) {
      failures.push(`${name}: takes no time`);
    }
  }

  expect(failures.length === 0, failures.join('\n')).toBe(true);
}, 120_000);
