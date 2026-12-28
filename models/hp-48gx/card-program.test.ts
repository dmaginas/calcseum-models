import { describe, expect, test } from 'vitest';
import { Hp48gxEmulator } from './emulator';
import { hasRom, OriginalProgram, readRom } from './original-program';
import { stateVersion } from './state-frame';

/**
 * REQ-23, REQ-24, REQ-25 with the original program, as CardProgramTests.cs of Calcseum. The expected values come from the
 * User's Guide (tagged names of ports, PVARS) and from revision K, measured on 2026-12-27 (hp48gx-hardware.md, 11 and
 * 12.6, marked K). The cards are made by the tests, as zeros or as the bytes that a test saved.
 */

const kilobyte = 1024;
const bankSize = 128 * kilobyte;

/** The latch, the seen card bits, and the sizes of two empty slots (hp48gx-hardware.md, 12.4). */
const cardPartSize = 10;

const longTime = 120_000;

describe.skipIf(!hasRom)('cards with the original program', () => {
  /**
   * REQ-23, REQ-24: a new card of 128 KB in slot 1 holds a variable of port 1, which has about 128 KB free (K: 131048.5).
   * Removed, the port is missing: K notes no card (section 7) and shows `Port Not Available`, measured on 2026-12-28.
   * Inserted again from its bytes, the variable is back. With ON between the check and the insert, the card is refused.
   */
  test('port 1 holds a variable until the card is removed', () => {
    const program = OriginalProgram.startWithEmptyStack();
    const emulator = program.emulator;
    program.press('RS(ON)');
    expect(emulator.insertCard(1, undefined, bankSize)).toBeUndefined();
    program.press('ON ON');

    program.press('1 RS(+) 1 ▶ α A SPC α α S T O ENTER');
    expect(recall(program, 1)).toBe('1: 1');
    program.press('ON LS(DEL) 1 SPC α α P V A R S ENTER');
    const lines = program.read().lines;
    expect(lines.at(-2)!.text).toBe('2: { :1: A }');
    const free = Number(lines.at(-1)!.text.replace(/^.*: */, ''));
    expect(free).toBeGreaterThanOrEqual(128_000);
    expect(free).toBeLessThanOrEqual(131_072);

    program.press('ON LS(DEL) RS(ON)');
    const card = emulator.readCard(1)!;
    expect(emulator.removeCard(1)).toBeUndefined();
    expect(emulator.checkCardSize(1, card.length)).toBeUndefined();
    program.press('ON ON');
    expect(emulator.insertCard(1, card, card.length)).toBe('Switch the HP 48GX off before you insert a card into slot 1.');
    expect(emulator.hasCard(1)).toBe(false);
    expect(readNotes(program)).toBe('000000F');
    recall(program, 1);
    const missing = program.read();
    expect(missing.shows('RCL Error:')).toBe(true);
    expect(missing.shows('Port Not Available')).toBe(true);

    program.press('ON LS(DEL) RS(ON)');
    expect(emulator.insertCard(1, card, card.length)).toBeUndefined();
    program.press('ON ON');
    expect(recall(program, 1)).toBe('1: 1');
  }, longTime);

  /**
   * REQ-23, REQ-25: a new card of 512 KB in slot 2 gives the ports 2 to 5 with 128 KB each. Each keeps its variable, also
   * after the state was kept. K: the reads of 7F040 + 2n select bank n, so port k lies in bank k − 2 of the card.
   */
  test('each bank of port 2 keeps its variable', () => {
    const program = OriginalProgram.startWithEmptyStack();
    program.press('RS(ON)');
    expect(program.emulator.insertCard(2, undefined, 512 * kilobyte)).toBeUndefined();
    program.press('ON ON');

    for (const port of [2, 3, 4, 5]) {
      program.press(`${port}${port} RS(+) ${port} ▶ α A SPC α α S T O ENTER`);
      const card = program.emulator.readCard(2)!;
      const usedBanks = [0, 1, 2, 3].map((bank) => card.subarray(bank * bankSize, (bank + 1) * bankSize).some((value) => value !== 0));
      expect(usedBanks).toEqual([2, 3, 4, 5].map((other) => other <= port));
    }

    program.press('ON LS(DEL) 3 SPC α α P V A R S ENTER');
    expect(program.read().lines.at(-1)!.text).toBe('1: 131048.5');

    program.press('ON LS(DEL) RS(ON)');
    const copy = program.closeAndOpen();
    expect(Buffer.from(copy.emulator.readCard(2)!).equals(program.emulator.readCard(2)!)).toBe(true);
    copy.press('ON');
    for (const port of [5, 2, 4, 3]) {
      expect(recall(copy, port)).toBe(`1: ${port}${port}`);
    }
  }, longTime);

  /**
   * REQ-25: the states from before the cards go on with their variable and without cards. Version 1 has no card part;
   * version 1.3.0 of the web model wrote empty slots, and 0 for the latch and the seen bits, wherever they were.
   */
  test.each(['version 1 of the state', 'version 1.3.0 of the web model'])('an earlier state keeps its variable: %s', (origin) => {
    const program = OriginalProgram.startWithEmptyStack();
    program.press("7 ENTER ' α A STO");
    const content = program.emulator.save();
    const earlier = origin === 'version 1 of the state'
      ? { version: 1, content: content.subarray(0, -cardPartSize) }
      : { version: stateVersion, content: content.fill(0, -cardPartSize) };

    const emulator = Hp48gxEmulator.restore(readRom(), earlier)!;

    expect(emulator.hasCard(1)).toBe(false);
    expect(emulator.hasCard(2)).toBe(false);
    const copy = OriginalProgram.continue(emulator);
    copy.press('ON α A ENTER');
    expect(copy.read().lines.at(-1)!.text).toBe('1: 7');
  }, longTime);

  /**
   * REQ-23: after ON, the program notes the cards at 8052F–80535: 7 nibbles in address order. Source: the table of
   * hp48gx-hardware.md, 7 (K), its rows without write protection.
   */
  test.each([
    [0, 0, '000000F'],
    [32, 0, 'C100001'],
    [128, 0, 'C200002'],
    [0, 128, '00C2108'],
    [128, 512, 'C2C240A'],
  ])('the program notes the cards of %s KB and %s KB', (port1, port2, notes) => {
    const program = OriginalProgram.startWithEmptyStack();
    program.press('RS(ON)');
    for (const [slot, size] of [[1, port1], [2, port2]] as const) {
      if (size > 0) {
        expect(program.emulator.insertCard(slot, undefined, size * kilobyte)).toBeUndefined();
      }
    }

    program.press('ON ON');

    expect(readNotes(program)).toBe(notes);
  }, longTime);
});

/** What the program notes about the cards at 8052F–80535 (hp48gx-hardware.md, 7). */
function readNotes(program: OriginalProgram): string {
  const nibbles = program.emulator.machine.ram.subarray(0x52f, 0x52f + 7);
  return Array.from(nibbles, (nibble) => nibble.toString(16).toUpperCase()).join('');
}

function recall(program: OriginalProgram, port: number): string {
  program.press(`ON LS(DEL) RS(+) ${port} ▶ α A SPC α α R C L ENTER`);
  return program.read().lines.at(-1)!.text;
}
