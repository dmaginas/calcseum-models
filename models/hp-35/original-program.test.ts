import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { calcseum } from '../../tests/calcseum';
import cases from './cases/hp-35-rom.json';
import { Hp35Emulator } from './emulator';
import { parseRomFile } from './rom-file';
import { parse, type SharedCase, shorten } from './shared-cases';

/**
 * The emulator with the ROM v2 that a person has put into the folder `roms` of Calcseum, where Git ignores it. Without
 * the file, as on GitHub, these tests are skipped. In the sources, "M p." is a page of the HP-35 Operating Manual, and
 * "E v2" is the emulator of hp35-processor.md with ROM v2, observed on 2026-12-23.
 */
const all: SharedCase[] = cases;
const romPath = join(calcseum, 'roms/hp-35-v2.rom');
const second = 1_000_000;

/** Notices when cases are lost, also without the ROM. New ones may be added. */
test('the shared cases with a ROM are complete and name their source', () => {
  expect(all.length).toBeGreaterThanOrEqual(92);
  expect(all.filter(({ source, displays }) => !source?.trim() || !displays)).toEqual([]);
});

describe.skipIf(!existsSync(romPath))('the original program, only with roms/hp-35-v2.rom in Calcseum', () => {
  /** REQ-11, REQ-14: the C# emulator passes the same cases, see tests/Calcseum.Hp35.Tests in Calcseum. */
  test.each(all)('$group, $source: $keys', ({ keys, displays }) => {
    const emulator = start();
    const actual = [readDisplay(emulator), ...press(emulator, keys)];
    expect(actual.slice(-displays!.split(' ').length).join(' ')).toBe(displays);
  });

  /** hp35-processor.md, Keys (P 25). */
  test('a held key counts once', () => {
    const emulator = start();
    emulator.press('5');
    emulator.advance(2 * second);
    emulator.release('5');
    expect(readDisplay(emulator)).toBe('5.');
  });

  /** Own choice (decision of 2026-12-23); the results: M p. 1 and M p. 19. The program needs time for the sine. */
  test.each([['12 ↑ 3 +', '15.'], ['.5 arc sin CLx 12 ↑ 3 +', '15.']])('quick keys all count in their order: %s', (keys, expected) => {
    const emulator = start();
    for (const key of parse(keys)) {
      emulator.press(key);
      emulator.release(key);
    }

    emulator.advance(5 * second);
    expect(readDisplay(emulator)).toBe(expected);
  });

  /** hp35-processor.md, Time and start (L). */
  test('sine takes about half a second', () => {
    const emulator = start();
    press(emulator, '30');
    emulator.press('sin');
    emulator.release('sin');

    let time = 0;
    while (emulator.display.trim() !== '.5' && time < 5 * second) {
      emulator.advance(second / 100);
      time += second / 100;
    }

    expect(time / second).toBeGreaterThanOrEqual(0.3);
    expect(time / second).toBeLessThanOrEqual(0.8);
  });
});

function start(): Hp35Emulator {
  const { rom, problem } = parseRomFile('hp-35-v2.rom', readFileSync(romPath, 'utf8'));
  expect(problem).toBeUndefined();
  return new Hp35Emulator(rom!);
}

function press(emulator: Hp35Emulator, keys: string): string[] {
  return parse(keys).map((key) => {
    emulator.press(key);
    emulator.release(key);
    return readDisplay(emulator);
  });
}

/** Waits until the longest calculation is over, then watches for a second whether the display blinks. */
function readDisplay(emulator: Hp35Emulator): string {
  emulator.advance(3 * second);
  const displays = new Set<string>();
  for (let i = 0; i < 100; i++) {
    emulator.advance(second / 100);
    displays.add(emulator.display);
  }

  const lit = [...displays].filter((display) => display.trim());
  expect(lit).toHaveLength(1);
  return shorten(lit[0]!, lit.length < displays.size);
}
