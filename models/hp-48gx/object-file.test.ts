import { expect, test } from 'vitest';
import { longestObjectFile, readObjectFile, sizeOfObject, type TextFile, writeObjectFile } from './object-file';
import { fromLatin1, parseNibbles, toLatin1 } from './own-objects';

/**
 * The object files without a ROM, a port of ObjectFileTests.cs of Calcseum. The nibble sequences are those that revision
 * K made (hp48gx-objects.md, 1.3 to 1.5, marked M), or V's example where named.
 */

// hp48gx-objects.md, 1.3, M.
const real42 = '33920 100 000000000524 0';
const stringHi = 'C2A20 90000 8494';
const listOneA = '47A20 9C2A2 C2A20 70000 14 B2130';
const twoTimes = 'D9D20 E1632 ED2A2 EEDA1 93632 B2130';
const nameHello = '84E20 50 8454C4C4F4';

// hp48gx-objects.md, 1.5, M and V.
const emptyDirectory = '69A20 FF7 00000 00000';
const directoryX7 = '69A20 FF7 A0000 00000 10 85 10 33920 000 000000000007 0';
const directoryD3 = '69A20 FF7 A0000 00000 10 44 10 C2A20 70000 33';

function sizeOf(nibbles: string, isFromFile = true): number | undefined {
  const parsed = parseNibbles(nibbles);
  return sizeOfObject((address) => parsed[address]!, 0, parsed.length, isFromFile);
}

function readText(file: string): TextFile {
  const loaded = readObjectFile(fromLatin1(file));
  expect(loaded.reason).toBeUndefined();
  return loaded.text!;
}

test.each([
  [real42, 21],
  [stringHi, 14],
  [listOneA, 27],
  [twoTimes, 30],
  [nameHello, 17],
  [emptyDirectory, 18],
  [directoryX7, 45],
  [directoryD3, 36],
  // hp48gx-objects.md, 1.3: a system binary has 10 nibbles, a tagged object 7 + 2·count + the object (V's example).
  ['11920 00000', 10],
  ['CFA20 40 255454C4 33920 100 000000000524 0', 7 + 8 + 21],
])('the size of %s follows from the prologue', (nibbles, size) => {
  expect(sizeOf(nibbles)).toBe(size);
});

/** hp48gx-objects.md, 1.3 and 1.4: a cut object and an unknown prologue have no size. */
test.each([
  '33920 100 000000000',
  '47A20 9C2A2 C2A20 70000 14',
  'C2A20 90000 84',
  '12345 00000',
])('the damaged object %s has no size', (nibbles) => {
  expect(sizeOf(nibbles)).toBeUndefined();
});

/** Own choice (hp48gx-objects.md, 9, after P 2.5): a composite in a file must not point into the RAM. */
test('a pointer into the RAM damages a loaded composite', () => {
  expect(sizeOf('D9D20 00008 B2130')).toBeUndefined();
  expect(sizeOf('D9D20 00008 B2130', false)).toBe(15);
});

/** Own choice (hp48gx-objects.md, 9): more than 256 levels are taken as damaged. */
test('a composite nests at most 256 levels deep', () => {
  const nest = (levels: number) => '47A20'.repeat(levels) + 'B2130'.repeat(levels);
  expect(sizeOf(nest(257))).toBe(2570);
  expect(sizeOf(nest(258))).toBeUndefined();
});

/** hp48gx-objects.md, 1.1 and 1.2: the header with the revision, two nibbles in each byte; the pad nibble is 0 (9). */
test('a save writes the header and pads with zero', () => {
  const file = writeObjectFile('K', parseNibbles(real42));

  expect(toLatin1(file.subarray(0, 8))).toBe('HPHP48-K');
  expect(file.length).toBe(8 + 11);
  expect(file[8]).toBe(0x33);
  expect(file.at(-1)! & 0xf0).toBe(0);
});

/** hp48gx-objects.md, 1.1 to 1.3: a binary file gives the nibbles of its object. */
test.each([real42, twoTimes, directoryX7])('a binary file gives its object %s', (nibbles) => {
  const loaded = readObjectFile(writeObjectFile('K', parseNibbles(nibbles)));

  expect(loaded.reason).toBeUndefined();
  expect(loaded.nibbles).toEqual(parseNibbles(nibbles));
});

/** Decision of the user (gap 2): bytes after the object are ignored, however many; any letter is accepted (9). */
test('bytes after the object and the letter do not matter', () => {
  const file = Uint8Array.from([...writeObjectFile('M', parseNibbles(stringHi)), ...new Uint8Array(100)]);

  expect(readObjectFile(file).nibbles).toEqual(parseNibbles(stringHi));
});

/** REQ-20: a reason for each file that holds no object (hp48gx-objects.md, 1.1, 1.3, 9), in the words of ObjectFile.cs. */
test.each([
  ['no header', fromLatin1('« 2 * »'), 'The file starts neither with HPHP48- nor with %%HP:, so it holds no object of the HP 48.'],
  ['a header without a letter', fromLatin1('HPHP48-'), 'The file starts neither with HPHP48- nor with %%HP:, so it holds no object of the HP 48.'],
  ['an object of the HP 49', fromLatin1('HPHP49-X33'), 'The file holds an object of the HP 49, not of the HP 48.'],
  ['a cut object', writeObjectFile('K', parseNibbles(twoTimes).slice(0, 20)), 'The object in the file is damaged: it is shorter than its size, or it holds an unknown prologue or a pointer into the RAM.'],
  ['an unknown prologue', writeObjectFile('K', parseNibbles('A2345 00000')), 'The object in the file has the unknown prologue 5432A.'],
  ['a small unknown prologue', writeObjectFile('K', parseNibbles('12000 00000')), 'The object in the file has the unknown prologue 00021.'],
  ['only a header', fromLatin1('HPHP48-K'), 'The file has a header, but no object.'],
  ['more than 512 KB', new Uint8Array(longestObjectFile + 1), 'The file is larger than 512 KB.'],
])('a file with %s is refused', (_, file, reason) => {
  expect(readObjectFile(file)).toEqual({ reason });
});

/** hp48gx-objects.md, 2.1 and 2.2: a missing T counts as 1 (own choice, 9), so CR LF becomes LF. */
test('a text without a mode translates line ends', () => {
  const text = readText('%%HP: ;\r\n« 2\r\n* »');

  expect(toLatin1(text.characters)).toBe('\n« 2\n* »');
  expect(text.mark).toBeUndefined();
});

/** hp48gx-objects.md, 2.2: mode 0 changes nothing, also no trigraph. */
test('mode 0 changes nothing', () => {
  expect(toLatin1(readText('%%HP: T(0);\r\n\\<<').characters)).toBe('\r\n\\<<');
});

/** hp48gx-objects.md, 2.2 and 2.3: mode 3 translates trigraphs, \nnn, and \\ up to 255. */
test('mode 3 translates trigraphs', () => {
  const text = readText('%%HP: T(3)A(D)F(.);\\<< 2 \\-> \\\\ \\065 \\171 \\O/ \\0/ \\? \\>>');

  expect(toLatin1(text.characters)).toBe('« 2 \u008d \\ A « Ø Ø \\? »');
  expect(text.mark).toBe('.');
});

/** hp48gx-objects.md, 2.2: what is no code and no trigraph stays, also at the end of the file. */
test.each(['\\', '\\<', '\\25', '\\256', '\\12a'])('%s stays as it is', (characters) => {
  expect(toLatin1(readText(`%%HP: T(3);${characters}`).characters)).toBe(characters);
});

/** hp48gx-objects.md, 2.2: mode 2 translates only the codes up to 159. */
test('mode 2 stops at 159', () => {
  expect(toLatin1(readText('%%HP: T(2);\\-> \\<< \\159 \\160').characters)).toBe('\u008d \\<< \u009f \\160');
});

/** hp48gx-objects.md, 2.1: the fraction mark of the header; the swap stays out of strings (9). */
test('the fraction mark is swapped outside of strings', () => {
  const text = readText('%%HP: T(3)F(,);{ 3,5 "3,5." 1.2 }');

  expect(text.mark).toBe(',');
  expect(toLatin1(text.forCalculator('.'))).toBe('{ 3.5 "3,5." 1,2 }');
  expect(toLatin1(text.forCalculator(','))).toBe('{ 3,5 "3,5." 1.2 }');
});

/** Own choice (9): the position of a character is the line and the column in the file, counted from 1. */
test('a position is a line and a column of the file', () => {
  const text = readText('%%HP: T(3);\r\n\\<< 2\r\n  ) \\>>');

  // The translated text is "\n« 2\n  ) »"; the parenthesis is its 8th character.
  expect(text.position(7)).toEqual({ line: 3, column: 3 });
  expect(text.position(1)).toEqual({ line: 2, column: 1 });
  expect(text.position(100)).toEqual({ line: 3, column: 8 });
});

/** Own choice, hp48gx-objects.md, section 9: an unknown T or F is refused, in the words of ObjectFile.cs. */
test.each([
  ['%%HP: T(7);1', 'The header of the text names an unknown translation mode T.'],
  ['%%HP: T(3;1', 'The header of the text names an unknown translation mode T.'],
  ['%%HP: F(x);1', 'The header of the text names an unknown fraction mark F.'],
])('the header of %s is refused', (file, reason) => {
  expect(readObjectFile(fromLatin1(file))).toEqual({ reason });
});

/** Own choice, hp48gx-objects.md, section 9: a text of only spaces and line ends holds no object. */
test('a text of spaces is empty', () => {
  expect(readText('%%HP: T(3);\r\n  \r\n').isEmpty).toBe(true);
  expect(readText('%%HP: T(3);1').isEmpty).toBe(false);
});
