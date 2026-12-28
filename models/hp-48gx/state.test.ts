import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import { KeyInterruptState, SaturnProcessor } from '../../shared/saturn/index.ts';
import { Hp48gxEmulator, parseRomFile } from './emulator';
import { Hp48gxMachine } from './machine';
import { createCardContent, OwnRom } from './own-rom';
import { hashRom, stateVersion, unwrapState, wrapState } from './state-frame';
import { StateError, StateReader } from './state-reader';
import { StateWriter } from './state-writer';

/** REQ-13, REQ-14, INV-1: the state as bytes, hp48gx-hardware.md, section 12.4, as StateTests.cs of Calcseum. */

const hashSize = 32;

/** Behind the mark of 8 bytes. */
const versionPlace = 8;

/** Mark, version, and hash of the ROM. */
const headSize = versionPlace + 1 + hashSize;

/** The latch, the card bits, and the sizes of two empty slots. */
const cardPartSize = 10;

const rom = OwnRom.createTimerCounter().toRom();
const romHash = await hashRom(rom);

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest();

function restore(content: Uint8Array, version = stateVersion): Hp48gxEmulator {
  const emulator = Hp48gxEmulator.restore(rom, { version, content });
  expect(emulator).toBeDefined();
  return emulator!;
}

/** `toEqual` is slow for so many bytes. */
function expectSame(actual: Uint8Array, expected: Uint8Array): void {
  expect(actual.length).toBe(expected.length);
  expect(actual.findIndex((value, i) => value !== expected[i])).toBe(-1);
}

/**
 * REQ-13: the C# engine ran the same program for the same times, and these are the SHA-256 of its states
 * (Hp48gxEmulator.Save of Calcseum, measured on 2026-12-28). So both engines give the same bytes, with the frame.
 */
test('the state is byte for byte that of the C# engine', async () => {
  const emulator = new Hp48gxEmulator(rom);
  emulator.advance(343.434);
  const first = await wrapState(romHash, emulator.save());
  expect(first.length).toBe(131_483);
  expect(sha256(first).toString('hex')).toBe('9c1a24290de4b31d9f84399708bf94808bc0295322b3b3e4375dbc1dd07bc13d');

  emulator.setClock(new Date(2026, 11, 27));
  emulator.addTime(1.23);
  emulator.advance(1000.5);
  const later = await wrapState(romHash, emulator.save());
  expect(sha256(later).toString('hex')).toBe('9827579389b3ac627d5d9dfcc2547c894d9e3afe694a2708e8a318b2716b6186');
});

test('a copy goes on like the original at 20 moments', () => {
  for (let moment = 1; moment <= 20; moment++) {
    const original = new Hp48gxEmulator(rom);
    // Not a whole number of units, so that a rest stays.
    original.advance(moment * 17.1717);
    const state = original.save();

    const copy = restore(state);
    expectSame(copy.save(), state);

    original.advance(1000);
    copy.advance(1000);
    const later = original.save();
    expect(later).not.toEqual(state);
    expectSame(copy.save(), later);
  }
}, 60_000);

test.each(['awake', 'asleep', 'just woken', 'in an interrupt', 'half configured'])('a copy of a special moment goes on like the original: %s', (moment) => {
  const original = new Hp48gxMachine(rom);
  let wasAsleep = false;
  const isReached = () => {
    switch (moment) {
      case 'awake':
        return original.ram[OwnRom.counterPlace] === 2 && !original.processor.isAsleep;
      case 'asleep':
        return original.processor.isAsleep;
      case 'just woken':
        return wasAsleep && !original.processor.isAsleep;
      case 'in an interrupt':
        return original.processor.isInInterrupt;
      default:
        // The RAM has its size and waits for its address (section 1.5).
        return (original.identify() & 0xff) === 0xf4;
    }
  };
  for (let steps = 0; !isReached(); steps++) {
    if (steps >= 1_000_000) {
      throw new Error('The moment does not come.');
    }

    wasAsleep = original.processor.isAsleep;
    original.step();
  }

  const start = original.time;
  const copy = copyMachine(original);
  for (let i = 0; i < 200_000; i++) {
    original.step();
    copy.step();
  }

  expect(copy.time).toBe(original.time - start);
  expectSame(saveMachine(copy), saveMachine(original));
});

/** Finds a value of the processor that is forgotten, also a new one. */
test('all values of the processor are kept', () => {
  const original = new Hp48gxMachine(rom);
  const processor = original.processor as unknown as Record<string, unknown>;
  const accessors = Object.entries(Object.getOwnPropertyDescriptors(SaturnProcessor.prototype))
    .filter(([, { set }]) => set).map(([name]) => name);
  // The time counts only as a difference, and the listener is not a part of the state.
  const names = [...accessors, ...Object.keys(processor)].filter((name) => name !== 'time' && name !== 'onUndefinedCode');
  expect(names.length).toBeGreaterThanOrEqual(21);
  const readAll = (values: Record<string, unknown>) =>
    Object.fromEntries(names.map((name) => [name, name === 'r' ? Array.from(values[name] as ArrayLike<bigint>) : values[name]]));

  let number = 1;
  for (const name of names) {
    number++;
    const value = processor[name];
    if (typeof value === 'boolean') {
      processor[name] = !value;
    } else if (typeof value === 'number') {
      processor[name] = number % 15;
    } else if (typeof value === 'bigint') {
      processor[name] = 2n ** 64n - 1n - BigInt(number);
    } else if (value === KeyInterruptState.Waiting) {
      processor[name] = KeyInterruptState.Served;
    } else if (name === 'r') {
      processor[name] = Array.from(value as ArrayLike<bigint>, (_, i) => 2n ** 64n - 1n - BigInt(number * (i + 2)));
    } else if (name === 'returnStack') {
      processor[name] = Array.from(value as number[], (_, i) => 0xf0000 + number * (i + 1));
    } else {
      throw new Error(`${name} has an unknown type.`);
    }
  }

  const copy = copyMachine(original).processor as unknown as Record<string, unknown>;

  expect(readAll(copy)).toEqual(readAll(processor));
});

/** A change of the clock that still waits is not lost. */
test('a waiting time is kept', () => {
  const original = new Hp48gxEmulator(rom);
  const plain = original.save();
  original.setClock(new Date(2026, 11, 27));
  original.addTime(1.23);
  const state = original.save();

  expect(state).not.toEqual(plain);
  expectSame(restore(state).save(), state);
});

test('the state has no held and no waiting key', () => {
  // This program shows the keys: OUT bit 2 and IN bit 2 are the key 5 (section 4.1).
  const viewer = parseRomFile(OwnRom.create()).rom!;
  const reopen = (emulator: Hp48gxEmulator) =>
    Hp48gxEmulator.restore(viewer, { version: stateVersion, content: emulator.save() })!;
  const original = new Hp48gxEmulator(viewer);
  original.advance(100);
  const before = original.save();

  original.press('Digit5');
  original.press('On');
  expectSame(original.save(), before);

  original.advance(100);
  expect(original.readPicture().isDark(2, 2)).toBe(true);
  const copy = reopen(original);
  copy.advance(100);
  expect(copy.readPicture().isDark(2, 2)).toBe(false);
  expect(copy.readPicture().isDark(15, 9)).toBe(false);

  copy.press('Digit5');
  copy.advance(100);
  expect(copy.readPicture().isDark(2, 2)).toBe(true);

  // The first key waits 70 ms, because the program has not seen the release yet.
  const next = reopen(original);
  next.press('Digit5');
  next.advance(65);
  expect(next.readPicture().isDark(2, 2)).toBe(false);
  next.advance(15);
  expect(next.readPicture().isDark(2, 2)).toBe(true);
});

/**
 * The processor does not note a key that goes down while the interrupt of a timer is in service. The first key after the
 * return waits 70 ms all the same.
 */
test('the first key waits also after ON in an interrupt', () => {
  // TIMER1 interrupts once. The routine never ends and shows IN in the first row, with ON at pixel 15.
  const program = OwnRom.createWithDisplay().store(0x0012f, 1).store(0x00137, 0).store(0x0012e, 2);
  program.goto(program.here).at(OwnRom.interrupt).pointTo(OwnRom.ram);
  const round = program.here;
  const other = program.add(OwnRom.readInputToC, '15C3').goto(round).toRom();
  const original = new Hp48gxEmulator(other);
  original.advance(200);
  original.press('On');
  original.advance(100);
  expect(original.readPicture().isDark(15, 0)).toBe(true);

  const copy = Hp48gxEmulator.restore(other, { version: stateVersion, content: original.save() })!;
  copy.press('On');
  copy.advance(65);
  expect(copy.readPicture().isDark(15, 0)).toBe(false);
  copy.advance(15);
  expect(copy.readPicture().isDark(15, 0)).toBe(true);
});

test('a damaged state is not usable', async () => {
  const state = await wrapState(romHash, new Hp48gxEmulator(rom).save());
  expect(await unwrapState(romHash, state)).toEqual({ version: 2, content: state.subarray(headSize, -hashSize) });

  expect(await unwrapState(romHash, new Uint8Array(0))).toBe('damaged');
  expect(await unwrapState(romHash, new Uint8Array(state.length))).toBe('damaged');
  expect(await unwrapState(romHash, new Uint8Array([...state, 0]))).toBe('damaged');
  for (const length of [1, hashSize, 2 * hashSize, state.length / 2, state.length - 1]) {
    expect(await unwrapState(romHash, state.subarray(0, length))).toBe('damaged');
  }

  for (const place of [0, versionPlace, versionPlace + 1, 100, state.length >> 1, state.length - hashSize - 1, state.length - 1]) {
    const changed = state.slice();
    changed[place]! ^= 1;
    expect(await unwrapState(romHash, changed)).toBe('damaged');
  }
});

/** Whole, but not from this engine: such a state is kept and not replaced. */
test('a state with another mark, version, or ROM is unknown', async () => {
  const content = new Hp48gxEmulator(rom).save();
  expect(await unwrapState(romHash, await wrapState(romHash, content, 0))).toBe('unknown');
  expect(await unwrapState(romHash, await wrapState(romHash, content, 3))).toBe('unknown');

  const marked = await wrapState(romHash, content);
  marked[0]!++;
  marked.set(sha256(marked.subarray(0, -hashSize)), marked.length - hashSize);
  expect(await unwrapState(romHash, marked)).toBe('unknown');

  const other = await hashRom(OwnRom.createTimerCounter().toRom('Y'));
  expect(await unwrapState(other, await wrapState(romHash, content))).toBe('unknown');
});

/** Section 12.4: the state before the cards opens too. */
test('a state of version 1 opens and is written as version 2', () => {
  const original = new Hp48gxEmulator(rom);
  original.advance(100);
  const content = original.save();

  expectSame(restore(content.subarray(0, -cardPartSize), 1).save(), content);
  expect(Hp48gxEmulator.restore(rom, { version: 1, content })).toBeUndefined();
});

/** Section 12.4, card part. The latch and the seen bits keep their values also without a card. */
test('the card part keeps its values', () => {
  const content = new Hp48gxEmulator(rom).save();
  const cards = content.length - cardPartSize;
  content[cards] = 0x3f;
  content[cards + 1] = 0xa;
  expectSame(restore(content).save(), content);
});

/** Section 12.6: a slot does not take each size, so a content with another one is not from the engine. */
test('a card that does not fit its slot is not usable', () => {
  const content = new Hp48gxEmulator(rom).save();
  const cards = content.length - cardPartSize;
  const openWithCard = (slot: number, size: number, length = size) => {
    const sizeBytes = new Uint8Array(4);
    new DataView(sizeBytes.buffer).setInt32(0, size, true);
    const place = cards + 2 + 4 * (slot - 1);
    const withCard = new Uint8Array([...content.subarray(0, place), ...sizeBytes, ...new Uint8Array(length), ...content.subarray(place + 4)]);
    return Hp48gxEmulator.restore(rom, { version: 2, content: withCard });
  };

  expect(openWithCard(1, 32_768)?.readCard(1)?.length).toBe(32_768);
  expect(openWithCard(2, 524_288)?.readCard(2)?.length).toBe(524_288);
  expect(openWithCard(1, 65_536)).toBeUndefined();
  expect(openWithCard(1, 524_288)).toBeUndefined();
  expect(openWithCard(2, 32_768, 1000)).toBeUndefined();
  expect(openWithCard(2, -1, 0)).toBeUndefined();
});

/**
 * REQ-25: the C# engine ran the same program with the same cards and keys for the same times, and these are the SHA-256
 * of its states (Hp48gxEmulator.Save of Calcseum, measured on 2026-12-28). So both engines give the same bytes, with the
 * content of the cards, the latch, and the seen card bits; and this engine writes again what it read.
 */
test('a state with two cards is byte for byte that of the C# engine', async () => {
  const cardRom = OwnRom.createCardCounter().toRom();
  const cardRomHash = await hashRom(cardRom);
  const card1 = createCardContent(131_072, 1);
  const card2 = createCardContent(524_288, 2);
  const emulator = new Hp48gxEmulator(cardRom);
  emulator.advance(10);
  expect(emulator.insertCard(1, card1, card1.length)).toBeUndefined();
  emulator.advance(10);
  expect(emulator.insertCard(2, card2, card2.length)).toBeUndefined();
  pressOn(emulator);
  emulator.advance(100.25);
  // The program has written into both cards.
  expect(emulator.readCard(1)![0]).not.toBe(card1[0]);
  expect(emulator.readCard(2)![3 * 131_072]).not.toBe(card2[3 * 131_072]);

  const content = emulator.save();
  const both = await wrapState(cardRomHash, content);
  expect(sha256(both).toString('hex')).toBe('d2bd7b38ab9dff50139486d60af697b6539fbf467858ea6ba80f454fd8b50aad');
  expectSame(Hp48gxEmulator.restore(cardRom, { version: stateVersion, content })!.save(), content);

  expect(emulator.removeCard(1)).toBeUndefined();
  emulator.advance(10);
  const one = await wrapState(cardRomHash, emulator.save());
  expect(sha256(one).toString('hex')).toBe('9e9648c328c968c04f00540a22c6ce59a6522247aff6ef17cb24685919b93c9c');

  // REQ-25, State not usable: a changed byte in a card.
  both[both.length - 100_000]! ^= 1;
  expect(await unwrapState(cardRomHash, both)).toBe('damaged');
});

/**
 * REQ-25: version 1.3.0 of the web model did not follow the latch, but wrote 0. The SHA-256 is the one of the state that
 * its engine wrote with this program (commit e310abe, measured on 2026-12-28). It goes on with both slots empty.
 */
test('a state of version 1.3.0 of the web model opens', async () => {
  const cardRom = OwnRom.createCardCounter().toRom();
  const emulator = new Hp48gxEmulator(cardRom);
  emulator.advance(40.5);
  pressOn(emulator);
  emulator.advance(100);
  expect(emulator.machine.bankLatch).toBe(0x23);
  const content = emulator.save().fill(0, -cardPartSize);
  const state = await wrapState(await hashRom(cardRom), content);
  expect(sha256(state).toString('hex')).toBe('2efe75edeb4656c50667440f634c7fe3b7cdcf820f042fb55fb783e36f2199de');

  const copy = Hp48gxEmulator.restore(cardRom, { version: stateVersion, content })!;

  expect([copy.hasCard(1), copy.hasCard(2)]).toEqual([false, false]);
  expectSame(copy.save(), content);
  expect(copy.insertCard(1, undefined, 32_768)).toBeUndefined();
});

test('a content with a wrong length is not usable', () => {
  const content = new Hp48gxEmulator(rom).save();
  for (const length of [0, 1, 200, content.length - cardPartSize, content.length - 1]) {
    expect(Hp48gxEmulator.restore(rom, { version: 2, content: content.subarray(0, length) }), `${length}`).toBeUndefined();
  }

  expect(Hp48gxEmulator.restore(rom, { version: 2, content: new Uint8Array([...content, 0]) })).toBeUndefined();
});

/** BinaryWriter of .NET: the lowest byte first, a boolean is one byte. */
test('values are written as in C#', () => {
  const writer = new StateWriter();
  writer.byte(0xfe);
  writer.boolean(true);
  writer.int32(-2);
  writer.uint32(0x89abcdef);
  writer.int64(-3);
  writer.uint64(0x0123456789abcdefn);
  writer.bytes(new Uint8Array(300_000).fill(7));
  const bytes = writer.toBytes();
  expect(Buffer.from(bytes.subarray(0, 26)).toString('hex')).toBe('fe01feffffffefcdab89fdffffffffffffffefcdab8967452301');

  const reader = new StateReader(bytes);
  expect([reader.byte(), reader.boolean(), reader.int32(), reader.uint32(), reader.int64(), reader.uint64()])
    .toEqual([0xfe, true, -2, 0x89abcdef, -3n, 0x0123456789abcdefn]);
  expect(reader.isAtEnd).toBe(false);
  expect(reader.bytes(300_000).every((value) => value === 7)).toBe(true);
  expect(reader.isAtEnd).toBe(true);
  expect(() => reader.byte()).toThrow(StateError);
});

/**
 * INV-1: no 64 successive nibbles of the ROM. It has different nibbles everywhere, except the zeros in the window of the
 * registers; so parts with only one or two values do not count.
 */
test('the state holds no part of the ROM', async () => {
  const length = 64;
  const filled = new OwnRom();
  let random = 48;
  let digits = '';
  for (let i = 0; i < 1 << 20; i++) {
    random = (Math.imul(random, 1_103_515_245) + 12_345) >>> 0;
    digits += (random >>> 28).toString(16);
  }

  const file = filled.add(digits).at(0).goto(0).toFile();
  const other = parseRomFile(file).rom!;
  const emulator = new Hp48gxEmulator(other);
  emulator.advance(100);

  const toDigits = (bytes: Uint8Array) => Array.from(bytes, (value) => (value & 0xf).toString(16) + (value >> 4).toString(16)).join('');
  const parts = new Set<string>();
  const program = toDigits(file);
  for (let start = 0; start <= program.length - length; start++) {
    parts.add(program.slice(start, start + length));
  }

  const state = toDigits(await wrapState(await hashRom(other), emulator.save()));
  for (let start = 0; start <= state.length - length; start++) {
    const part = state.slice(start, start + length);
    if (new Set(part).size > 2 && parts.has(part)) {
      throw new Error(`The nibbles from ${start} are in the ROM.`);
    }
  }
}, 60_000);

/** For 50.5 ms, as in the C# run. */
function pressOn(emulator: Hp48gxEmulator): void {
  emulator.press('On');
  emulator.advance(50.5);
  emulator.release('On');
}

function saveMachine(machine: Hp48gxMachine): Uint8Array {
  const writer = new StateWriter();
  machine.save(writer);
  return writer.toBytes();
}

function copyMachine(machine: Hp48gxMachine): Hp48gxMachine {
  const copy = new Hp48gxMachine(rom);
  copy.load(new StateReader(saveMachine(machine)));
  return copy;
}
