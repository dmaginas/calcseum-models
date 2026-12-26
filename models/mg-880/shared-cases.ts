import { type Mg880Key, mg880Keys } from './key';
import { Mg880Simulator } from './simulator';

/** Helpers for the tests that read the shared cases in the folder `cases`. */

export interface SharedCase {
  group: string;
  source: string;

  /**
   * Keys as in mg880-behaviour.md. A display in brackets is expected at this point, with the signs that are lit after a
   * colon: `23++[23.:K]12=[35.:K]`. Spaces do not count, except between `E` and its number.
   */
  steps: string;
}

/** Presses the keys on a new calculator and checks each display in brackets. The error names the case. */
export function checkDisplays({ group, source, steps }: SharedCase): void {
  const fail = (problem: string): never => {
    throw new Error(`${group}, ${source}: ${steps} ${problem}`);
  };
  const simulator = new Mg880Simulator(() => 0);
  let end = 0;
  let checks = 0;
  for (const step of steps.matchAll(/\[([^\]]+)\]|GAME|MR|M\+|M-|AC|[C0-9.+\-×÷%=]/g)) {
    if (steps.slice(end, step.index).trim() !== '') {
      fail('has an unknown key');
    }

    end = step.index + step[0].length;
    const expected = step[1];
    if (expected === undefined) {
      simulator.press(findKey(step[0]));
      continue;
    }

    if (simulator.display.replaceAll('.', '').length !== 8) {
      fail(`does not show 8 positions after ${steps.slice(0, end)}`);
    }

    const actual = readDisplay(simulator);
    if (actual !== expected) {
      fail(`shows ${actual} after ${steps.slice(0, end)}`);
    }

    checks++;
  }

  if (end !== steps.length) {
    fail('has an unknown key at the end');
  }

  if (checks === 0) {
    fail('has no display');
  }
}

function findKey(name: string): Mg880Key {
  return mg880Keys.find((key) => key === name)!;
}

/** The display without dark positions; one space stays after `E`. */
function readDisplay({ display, hasMemory, hasConstant }: Mg880Simulator): string {
  const signs = (hasMemory ? 'M' : '') + (hasConstant ? 'K' : '');
  const text = display.startsWith('E') ? `E ${display.slice(1).trim()}` : display.trim();
  return text + (signs && `:${signs}`);
}
