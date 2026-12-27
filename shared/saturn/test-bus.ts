import type { SaturnBus } from './bus.ts';
import { SaturnLines } from './lines.ts';

/** Helpers of the tests, as tests/Calcseum.Saturn.Tests/TestBus.cs of Calcseum. */

export const addressMask = 0xfffff;

/** The devices of a case. */
export interface BusSettings {
  /** Nibbles from an address on. */
  memory?: Record<string, string>;
  /** The first and the last address of the hardware registers. */
  registerMemory?: [string, string];
  /** IN for a value of OUT. For another value it is 0. */
  inputs?: Record<string, string>;
  /** The active lines: NINTX, NINT2X, NCD. */
  lines?: string[];
  /** The answer to C=ID, otherwise 0. */
  identity?: string;
  /** The answer to SREQ?, otherwise 0. */
  serviceRequest?: string;
}

export const hex = (value: string): number => {
  if (!/^[0-9A-Fa-f]+$/.test(value)) {
    throw new Error(`Not hexadecimal: ${value}`);
  }

  return Number.parseInt(value, 16);
};

/** Hexadecimal with capital letters and this number of digits, as `X5` in C#. */
export const toHex = (value: number | bigint, digits: number): string =>
  value.toString(16).toUpperCase().padStart(digits, '0');

const lineFlags: Record<string, number> = { NINTX: SaturnLines.Nint, NINT2X: SaturnLines.Nint2, NCD: SaturnLines.Wake };

/** Devices that answer as a case says, and that write down what the processor asks. */
export class TestBus implements SaturnBus {
  readonly memory = new Map<number, number>();

  readonly reads: number[] = [];

  readonly writes: number[] = [];

  /** All calls except those that every step may make: reads, writes, and the questions for keys and lines. */
  readonly calls: string[] = [];

  lines = 0;

  #inputs: Record<string, string> = {};
  #registerMemory: [first: number, last: number] | undefined;
  #identity = 0;
  #serviceRequest = 0;

  set(settings: BusSettings): void {
    for (const [address, nibbles] of Object.entries(settings.memory ?? {})) {
      this.load(hex(address), nibbles);
    }

    if (settings.registerMemory !== undefined) {
      this.#registerMemory = [hex(settings.registerMemory[0]), hex(settings.registerMemory[1])];
    }

    this.#inputs = settings.inputs ?? this.#inputs;
    this.#identity = settings.identity === undefined ? this.#identity : hex(settings.identity);
    this.#serviceRequest = settings.serviceRequest === undefined ? this.#serviceRequest : hex(settings.serviceRequest);
    if (settings.lines !== undefined) {
      this.lines = 0;
      for (const name of settings.lines) {
        const flag = lineFlags[name];
        if (flag === undefined) {
          throw new Error(`Unknown line ${name}`);
        }

        this.lines |= flag;
      }
    }
  }

  /** Puts nibbles into the memory, in the order of rising addresses. */
  load(address: number, nibbles: string): void {
    for (let i = 0; i < nibbles.length; i++) {
      this.memory.set((address + i) & addressMask, hex(nibbles.charAt(i)));
    }
  }

  clearLog(): void {
    this.reads.length = 0;
    this.writes.length = 0;
    this.calls.length = 0;
  }

  read(address: number): number {
    this.reads.push(address);
    return this.memory.get(address) ?? 0;
  }

  write(address: number, nibble: number): void {
    this.writes.push(address);
    this.memory.set(address, nibble);
  }

  configure(address: number): void {
    this.calls.push(`configure ${toHex(address, 5)}`);
  }

  unconfigure(address: number): void {
    this.calls.push(`unconfigure ${toHex(address, 5)}`);
  }

  identify(): number {
    this.calls.push('identify');
    return this.#identity;
  }

  reset(): void {
    this.calls.push('reset');
  }

  requestService(): number {
    this.calls.push('requestService');
    return this.#serviceRequest;
  }

  readInput(output: number): number {
    const input = this.#inputs[toHex(output, 3)];
    return input === undefined ? 0 : hex(input);
  }

  setOutput(output: number): void {
    this.calls.push(`output ${toHex(output, 3)}`);
  }

  isRegisterMemory(address: number): boolean {
    const range = this.#registerMemory;
    return range !== undefined && address >= range[0] && address <= range[1];
  }
}
