import { describe, expect, test } from 'vitest';
import file from './cases/saturn.json';
import { SaturnProcessor } from './processor.ts';
import { addressMask, type BusSettings, hex, TestBus, toHex } from './test-bus.ts';
import { readState, type State, toText, writeState } from './test-state.ts';

/**
 * REQ-02: runs the cases of `cases/saturn.json`, a copy of tests/cases/saturn.json of Calcseum, as
 * tests/Calcseum.Saturn.Tests/SaturnCaseTests.cs does there. The values come from hp48gx-processor.md, whose section
 * each case names, and not from an engine.
 * - `start` is the state before each case. A case names in `before` only what differs.
 * - A case that does not name `carry` in `before` holds for both values of the carry, and one that does not name
 *   `mode` holds for HEX and DEC. So it runs up to four times, each time with a new processor.
 * - All that `after` does not name is unchanged, also the memory.
 * - Without `steps`, `code` is exactly one instruction, and the processor has to read all of its nibbles in rising
 *   order, and no other one.
 */

type Values = Record<string, unknown>;

interface SaturnCaseStep {
  after: Values;
  bus?: BusSettings;
  count?: number;
}

interface SaturnCase {
  group: string;
  source: string;
  name: string;
  code: string;
  before?: Values;
  bus?: BusSettings;
  after?: Values;
  steps?: SaturnCaseStep[];
}

const { start, cases } = file as unknown as { start: Values; cases: SaturnCase[] };

/** Not 0, so that a time that is set instead of added shows. */
const timeBefore = 1000;

const texts = (addresses: readonly number[]) => addresses.map((address) => toHex(address, 5));

const compareLists = (name: string, expected: readonly string[], actual: readonly string[]) => {
  const [left, right] = [expected.join(', '), actual.join(', ')];
  return left === right ? undefined : `${name}: expected [${left}], was [${right}]`;
};

const sorted = (values: readonly string[]) => values.toSorted();

/**
 * What a case or a step expects in `after`. Beside the changed state, it can name `time` (always there: by how many
 * units the time grew), `memory` (nibbles that were written), `reads` and `writes` (the addresses of the data, in any
 * order, without the reads of the instruction itself), `calls` (the other calls to the devices), and `undefined` (the
 * address that the processor reported). A list that is not there has to be empty.
 */
class Expectation {
  readonly #state: State;
  readonly #memory: Map<number, number>;
  readonly #reads: string[] = [];
  readonly #writes: string[] = [];
  readonly #calls: string[] = [];
  readonly #undefined: string[] = [];
  readonly #time: number;

  constructor(stateBefore: State, memoryBefore: ReadonlyMap<number, number>, after: Values) {
    this.#state = { ...stateBefore };
    this.#memory = new Map(memoryBefore);
    if (typeof after.time !== 'number') {
      throw new Error('The time is missing');
    }

    this.#time = after.time;
    for (const [name, value] of Object.entries(after)) {
      switch (name) {
        case 'time':
          break;
        case 'memory': {
          const bus = new TestBus();
          for (const [address, nibbles] of Object.entries(value as Record<string, string>)) {
            bus.load(hex(address), nibbles);
          }

          for (const [address, nibble] of bus.memory) {
            this.#memory.set(address, nibble);
          }

          break;
        }
        case 'reads': this.#reads.push(...(value as string[])); break;
        case 'writes': this.#writes.push(...(value as string[])); break;
        case 'calls': this.#calls.push(...(value as string[])); break;
        case 'undefined': this.#undefined.push(value as string); break;
        default:
          if (!(name in this.#state)) {
            throw new Error(`Unknown expectation ${name}`);
          }

          this.#state[name] = toText(value);
      }
    }
  }

  /** All differences between the expectation and what happened. `codeReads` is undefined if the reads are not checked. */
  findDifferences(
    processor: SaturnProcessor, bus: TestBus, codeReads: number[] | undefined, reported: number[], passedTime: number,
  ): string[] {
    const differences: string[] = [];
    for (const [name, actual] of Object.entries(readState(processor))) {
      if (this.#state[name] !== actual) {
        differences.push(`${name}: expected ${this.#state[name]}, was ${actual}`);
      }
    }

    if (this.#time !== passedTime) {
      differences.push(`time: expected ${this.#time}, was ${passedTime}`);
    }

    const addresses = [...new Set([...this.#memory.keys(), ...bus.memory.keys()])].toSorted((x, y) => x - y);
    for (const address of addresses) {
      const [expected, actual] = [this.#memory.get(address) ?? 0, bus.memory.get(address) ?? 0];
      if (expected !== actual) {
        differences.push(`memory ${toHex(address, 5)}: expected ${toHex(expected, 1)}, was ${toHex(actual, 1)}`);
      }
    }

    if (codeReads !== undefined) {
      const code = bus.reads.slice(0, codeReads.length);
      if (code.join(' ') !== codeReads.join(' ')) {
        differences.push(`nibbles of the instruction: expected ${texts(codeReads).join(' ')}, was ${texts(code).join(' ')}`);
      }

      const reads = compareLists('reads', sorted(this.#reads), sorted(texts(bus.reads.slice(codeReads.length))));
      if (reads !== undefined) {
        differences.push(reads);
      }
    }

    for (const difference of [
      compareLists('writes', sorted(this.#writes), sorted(texts(bus.writes))),
      compareLists('calls', this.#calls, bus.calls),
      compareLists('undefined', this.#undefined, texts(reported)),
    ]) {
      if (difference !== undefined) {
        differences.push(difference);
      }
    }

    return differences;
  }
}

const variants = (item: SaturnCase, name: string, ...all: string[]) =>
  item.before !== undefined && name in item.before ? [toText(item.before[name])] : all;

function run(item: SaturnCase, carry: string, mode: string): string[] {
  const bus = new TestBus();
  const processor = new SaturnProcessor(bus);
  const reported: number[] = [];
  processor.onUndefinedCode = (address) => reported.push(address);
  for (const [name, value] of [...Object.entries(start), ...Object.entries(item.before ?? {})]) {
    writeState(processor, name, toText(value));
  }

  writeState(processor, 'carry', carry);
  writeState(processor, 'mode', mode);
  processor.time = timeBefore;
  bus.set(item.bus ?? {});
  bus.load(processor.pc, item.code);

  // With steps, the code is a program, and an interrupt can lead to another place. So only one instruction alone
  // shows which nibbles it reads.
  const first = processor.pc;
  const codeReads = item.steps === undefined
    ? Array.from(item.code, (_, i) => (first + i) & addressMask)
    : undefined;
  const differences: string[] = [];
  let number = 0;
  for (const step of item.steps ?? [{ after: item.after as Values }]) {
    number++;
    bus.set(step.bus ?? {});
    bus.clearLog();
    reported.length = 0;
    const expectation = new Expectation(readState(processor), bus.memory, step.after);
    const time = processor.time;
    for (let i = 0; i < (step.count ?? 1); i++) {
      processor.step();
    }

    differences.push(...expectation
      .findDifferences(processor, bus, codeReads, reported, processor.time - time)
      .map((difference) => (item.steps === undefined ? difference : `step ${number}: ${difference}`)));
    if (differences.length > 0) {
      break;
    }
  }

  return differences;
}

const caseKeys = new Set(['group', 'source', 'name', 'code', 'before', 'bus', 'after', 'steps']);
const stepKeys = new Set(['after', 'bus', 'count']);
const busKeys = new Set(['memory', 'registerMemory', 'inputs', 'lines', 'identity', 'serviceRequest']);

describe('REQ-02: the processor behaves as hp48gx-processor.md says', () => {
  test.each([...new Set(cases.map((item) => item.group))])('%s', (group) => {
    const failures: string[] = [];
    for (const item of cases.filter((each) => each.group === group)) {
      // One failed variant for each case is enough to find the cause.
      found: for (const carry of variants(item, 'carry', '0', '1')) {
        for (const mode of variants(item, 'mode', 'HEX', 'DEC')) {
          const differences = run(item, carry, mode);
          if (differences.length > 0) {
            failures.push(`${item.name} (${item.code}, carry ${carry}, ${mode}, before ${JSON.stringify(item.before)}; `
              + `${item.source}): ${differences.join('; ')}`);
            break found;
          }
        }
      }
    }

    expect(failures.length === 0, `${failures.length} cases differ:\n${failures.slice(0, 100).join('\n')}`).toBe(true);
  }, 60_000);

  test('each case has one form and its own content', () => {
    expect(cases.length).toBeGreaterThan(0);
    for (const item of cases) {
      const unknown = [
        ...Object.keys(item).filter((key) => !caseKeys.has(key)),
        ...(item.steps ?? []).flatMap((step) => Object.keys(step).filter((key) => !stepKeys.has(key))),
        ...[item.bus, ...(item.steps ?? []).map((step) => step.bus)]
          .flatMap((bus) => Object.keys(bus ?? {}).filter((key) => !busKeys.has(key))),
      ];
      expect(unknown, item.name).toEqual([]);
      expect(item.after === undefined, item.name).not.toBe(item.steps === undefined);
      for (const text of [item.group, item.source, item.name, item.code]) {
        expect(typeof text === 'string' && text !== '', `${JSON.stringify(item)} needs group, source, name, and code`)
          .toBe(true);
      }
      for (const after of item.steps?.map((step) => step.after) ?? [item.after as Values]) {
        expect('PC' in after && 'time' in after, item.name).toBe(true);
      }
    }
  });
});
