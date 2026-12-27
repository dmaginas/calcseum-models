import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { calcseum } from '../../tests/calcseum.ts';
import { OwnRom } from './own-rom';
import { parseRomFile, type RomFileResult } from './rom-file';

/**
 * REQ-08 and REQ-09: the ROM file, hp48gx-hardware.md, sections 9.2 to 9.4, with a file of our own, as
 * Hp48gxRomFileTests.cs of Calcseum. The name is the one of the C# texts; the page gives the name of the chosen file.
 */

const name = 'rom/hp-48gx.rom';

const parse = (bytes: Uint8Array) => parseRomFile(bytes, name);

function expectInvalid(file: RomFileResult, problem: string): void {
  expect(file.rom).toBeUndefined();
  expect(file.problem).toBe(problem);
}

test('a valid file has its revision', () => {
  const file = parse(new OwnRom().toFile('R'));

  expect(file.problem).toBeUndefined();
  expect(file.rom?.revision).toBe('R');
});

test.each([0, 262144, 524287, 1048576])('the size must be right: %s bytes', (size) =>
  expectInvalid(parse(new Uint8Array(size)), `rom/hp-48gx.rom has ${size} bytes instead of 524288`));

test('the text of the version must be there', () =>
  expectInvalid(parse(new Uint8Array(524288)), 'rom/hp-48gx.rom is not a program of the HP 48GX'));

/** Section 9.4: the upper nibble first. */
test('exchanged nibbles are refused', () =>
  expectInvalid(
    parse(OwnRom.create().map((value) => ((value << 4) | (value >> 4)) & 0xff)),
    'rom/hp-48gx.rom is not a program of the HP 48GX'));

/** Each quarter of the ROM counts, and so do the bytes beside the hardware registers. */
test.each([0x00000, 0x0007f, 0x000a0, 0x20000, 0x40000, 0x7ffff])('a changed byte is found at %s', (place) => {
  const bytes = OwnRom.create();
  bytes[place]! ^= 0x10;

  expectInvalid(parse(bytes), 'rom/hp-48gx.rom is damaged, its checksum is wrong');
});

/**
 * Section 9.3: a file read out of a calculator holds the hardware registers at 00100–0013F. They do not count, and
 * the program gets zeros there.
 */
test('the hardware registers in the file are ignored', () => {
  const bytes = OwnRom.create();
  bytes.fill(0x8e, 0x80, 0xa0);

  const file = parse(bytes);

  expect(file.problem).toBeUndefined();
  expect([...file.rom!.nibbles.subarray(0x100, 0x140)]).toEqual(new Array<number>(0x40).fill(0));
});

/**
 * From FileIsReadAndChecked of Calcseum, without the file: the web model reads no file, the page gives it the bytes.
 * MissingFileOrFolderIsNamed and LockedFileIsNamed are left out for the same reason.
 */
test('the bytes are checked', () => {
  expect(parse(OwnRom.create()).rom?.revision).toBe('Z');
  expectInvalid(parse(new Uint8Array(3)), 'rom/hp-48gx.rom has 3 bytes instead of 524288');
});

/**
 * Section 9.3, with files that a person has put into the folder `roms` of Calcseum; skipped without them. gxrom-k is
 * new in the port: it is the file of the shared cases (REQ-09).
 */
test.for([
  ['gxrom-k', 'K'],
  ['gxrom-l', 'L'],
  ['gxrom-m', 'M'],
  ['gxrom-r', 'R'],
] as const)('the file %s read out of a calculator is valid', ([file, revision], context) => {
  const path = join(calcseum, 'roms', file);
  context.skip(!existsSync(path), `There is no file roms/${file}.`);

  const result = parseRomFile(new Uint8Array(readFileSync(path)), file);

  expect(result.problem).toBeUndefined();
  expect(result.rom?.revision).toBe(revision);
});
