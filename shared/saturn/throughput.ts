import type { SaturnBus } from './bus.ts';
import { SaturnProcessor } from './processor.ts';

/**
 * REQ-02: how fast the processor runs, with the loop of ThroughputTests.cs of Calcseum. The page in `throughput`
 * measures it by hand; a unit test only checks that the loop runs.
 */

const program = [
  '1B00001', // 00000 D0=(5) 10000
  '142', //     00007 A=DAT0 A
  'E4', //      0000A A=A+1 A
  '140', //     0000C DAT0=A A
  'A70', //     0000F A=A+B W
  'BF4', //     00012 ASR W
  'CE', //      00015 C=C-1 A
  '5FE', //     00017 GONC 00007: 00018 - 17
  '6CEF', //    0001A GOTO 00007: 0001B - 20
];

/** The first and the last address of the loop. */
export const loop = { first: 0x00007, last: 0x0001a } as const;

/** The whole address space as RAM, without a log. */
class RamBus implements SaturnBus {
  readonly #memory = new Uint8Array(1 << 20);

  readonly lines = 0;

  constructor(nibbles: string) {
    for (let i = 0; i < nibbles.length; i++) {
      this.#memory[i] = Number.parseInt(nibbles.charAt(i), 16);
    }
  }

  read(address: number): number {
    return this.#memory[address] as number;
  }

  write(address: number, nibble: number): void {
    this.#memory[address] = nibble;
  }

  configure(): void {}

  unconfigure(): void {}

  identify(): number {
    return 0;
  }

  reset(): void {}

  requestService(): number {
    return 0;
  }

  readInput(): number {
    return 0;
  }

  setOutput(): void {}

  /** No hardware registers: the loop reads and writes only RAM. */
  isRegisterMemory(): boolean {
    return false;
  }
}

/** A processor with the loop in its memory. */
export const createLoop = (): SaturnProcessor => new SaturnProcessor(new RamBus(program.join('')));

/** Runs at least this number of GX units. */
export function run(processor: SaturnProcessor, units: number): void {
  const end = processor.time + units;
  while (processor.time < end) {
    processor.step();
  }
}

/**
 * Runs the loop for about this many milliseconds after a warm-up that gives the compiler time to optimize, and returns
 * the GX units per second. `now` is the clock in milliseconds.
 */
export function measure(milliseconds: number, now: () => number): number {
  const processor = createLoop();
  const chunk = 100_000;
  const runFor = (duration: number) => {
    const begin = now();
    const before = processor.time;
    while (now() - begin < duration) {
      run(processor, chunk);
    }

    return (processor.time - before) / ((now() - begin) / 1000);
  };

  runFor(milliseconds / 4);
  return runFor(milliseconds);
}
