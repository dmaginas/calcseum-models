import { KeyInterruptState } from './lines.ts';
import type { SaturnProcessor } from './processor.ts';
import { hex, toHex } from './test-bus.ts';

/**
 * The state of a processor under the names of the case file, as text, as tests/Calcseum.Saturn.Tests/ProcessorState.cs
 * of Calcseum.
 */

const scratchRegisters = 5;
const stackLevels = 8;

export type State = Record<string, string>;

/** All of the state except the time. */
export function readState(processor: SaturnProcessor): State {
  const state: State = {
    A: toHex(processor.a, 16),
    B: toHex(processor.b, 16),
    C: toHex(processor.c, 16),
    D: toHex(processor.d, 16),
    D0: toHex(processor.d0, 5),
    D1: toHex(processor.d1, 5),
    PC: toHex(processor.pc, 5),
    P: toHex(processor.p, 1),
    ST: toHex(processor.st, 4),
    HST: toHex(processor.hst, 1),
    carry: processor.carry ? '1' : '0',
    mode: processor.isDecimal ? 'DEC' : 'HEX',
    out: toHex(processor.out, 3),
    stack: processor.returnStack.map((level) => toHex(level, 5)).join(' '),
    isAsleep: String(processor.isAsleep),
    isInInterrupt: String(processor.isInInterrupt),
    areKeyInterruptsOn: String(processor.areKeyInterruptsOn),
    keyInterruptState: processor.keyInterruptState,
  };
  for (let i = 0; i < scratchRegisters; i++) {
    state[`R${i}`] = toHex(processor.r[i] as bigint, 16);
  }

  return state;
}

/** The value of the case file in the form of `readState`. */
export const toText = (value: unknown): string => (Array.isArray(value) ? value.join(' ') : String(value));

const register = (value: string): bigint => {
  hex(value);
  return BigInt(`0x${value}`);
};

const flag = (value: string): boolean => {
  if (value !== 'true' && value !== 'false') {
    throw new Error(`Not a flag: ${value}`);
  }

  return value === 'true';
};

const keyStates: readonly string[] = Object.values(KeyInterruptState);

export function writeState(processor: SaturnProcessor, name: string, value: string): void {
  switch (name) {
    case 'A': processor.a = register(value); break;
    case 'B': processor.b = register(value); break;
    case 'C': processor.c = register(value); break;
    case 'D': processor.d = register(value); break;
    case 'R0': case 'R1': case 'R2': case 'R3': case 'R4':
      processor.r[Number(name.charAt(1))] = register(value);
      break;
    case 'D0': processor.d0 = hex(value); break;
    case 'D1': processor.d1 = hex(value); break;
    case 'PC': processor.pc = hex(value); break;
    case 'P': processor.p = hex(value); break;
    case 'ST': processor.st = hex(value); break;
    case 'HST': processor.hst = hex(value); break;
    case 'carry': processor.carry = value === '1'; break;
    case 'mode': processor.isDecimal = value === 'DEC'; break;
    case 'out': processor.out = hex(value); break;
    case 'stack': {
      const levels = value.split(' ');
      if (levels.length !== stackLevels) {
        throw new Error(`The stack needs ${stackLevels} levels: ${value}`);
      }

      processor.returnStack = levels.map(hex);
      break;
    }
    case 'isAsleep': processor.isAsleep = flag(value); break;
    case 'isInInterrupt': processor.isInInterrupt = flag(value); break;
    case 'areKeyInterruptsOn': processor.areKeyInterruptsOn = flag(value); break;
    case 'keyInterruptState':
      if (!keyStates.includes(value)) {
        throw new Error(`Unknown key interrupt state ${value}`);
      }

      processor.keyInterruptState = value as KeyInterruptState;
      break;
    default:
      throw new Error(`Unknown state ${name}`);
  }
}
