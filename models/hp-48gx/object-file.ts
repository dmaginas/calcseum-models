import { unpackNibbles } from './nibbles';

/**
 * The two kinds of object files of the HP 48 (hp48gx-objects.md, sections 1 and 2): their headers, the size of an object,
 * the packing of nibbles into bytes, and the translation of a text file. It knows nothing of the machine.
 * ObjectFile.cs of Calcseum is the reference.
 */

/** Larger files are refused before they are read (hp48gx-objects.md, 9). */
export const longestObjectFile = 512 * 1024;

const binaryHeader = 'HPHP48-';
const textHeader = '%%HP:';
const hp49Header = 'HPHP49-';

/** The header and the revision letter. */
const binaryHeaderLength = 8;

export const semi = 0x0312b;

/** hp48gx-objects.md, 1.3. */
export const prologues = {
  systemBinary: 0x02911, real: 0x02933, longReal: 0x02955, complex: 0x02977, longComplex: 0x0299d, character: 0x029bf,
  array: 0x029e8, linkedArray: 0x02a0a, string: 0x02a2c, binaryInteger: 0x02a4e, list: 0x02a74, directory: 0x02a96,
  algebraic: 0x02ab8, unit: 0x02ada, tagged: 0x02afc, graphics: 0x02b1e, library: 0x02b40, backup: 0x02b62,
  libraryData: 0x02b88, accessPointer: 0x02baa, external2: 0x02bcc, external3: 0x02bee, external4: 0x02c10,
  program: 0x02d9d, code: 0x02dcc, globalName: 0x02e48, localName: 0x02e6d, romPointer: 0x02e92,
} as const;

const knownPrologues = new Set<number>(Object.values(prologues));

const composites = new Set<number>([prologues.list, prologues.algebraic, prologues.unit, prologues.program]);

const withSizeField = new Set<number>([
  prologues.array, prologues.linkedArray, prologues.string, prologues.binaryInteger, prologues.graphics, prologues.library,
  prologues.backup, prologues.libraryData, prologues.external2, prologues.external3, prologues.external4, prologues.code,
]);

const fixedSizes = new Map<number, number>([
  [prologues.systemBinary, 10],
  [prologues.real, 21],
  [prologues.longReal, 26],
  [prologues.complex, 37],
  [prologues.longComplex, 47],
  [prologues.character, 7],
  [prologues.accessPointer, 15],
  [prologues.romPointer, 11],
]);

/** Where the RAM starts. A composite in a file must not point there (P 2.5; hp48gx-objects.md, 9). */
const ramStart = 0x80000;

/** Deeper objects are taken as damaged, so that the walk cannot run out of stack. */
const deepestNesting = 256;

/** The empty directory: prologue, attachments, offset, end marker (hp48gx-objects.md, 1.5). */
const emptyDirectorySize = 18;

/** Trigraphs for the codes 128 to 255 (hp48gx-objects.md, 2.3). Code 216 is read both ways (gap 4). */
const trigraphs = new Map<string, number>([
  ['<)', 128], ['x-', 129], ['.V', 130], ['v/', 131], ['.S', 132], ['GS', 133], ['|>', 134], ['pi', 135],
  ['.d', 136], ['<=', 137], ['>=', 138], ['=/', 139], ['Ga', 140], ['->', 141], ['<-', 142], ['|v', 143],
  ['|^', 144], ['Gg', 145], ['Gd', 146], ['Ge', 147], ['Gn', 148], ['Gh', 149], ['Gl', 150], ['Gr', 151],
  ['Gs', 152], ['Gt', 153], ['Gw', 154], ['GD', 155], ['PI', 156], ['GW', 157], ['[]', 158], ['oo', 159],
  ['<<', 171], ['^o', 176], ['Gm', 181], ['>>', 187], ['.x', 215], ['O/', 216], ['0/', 216], ['Gb', 223],
  [':-', 247],
]);

const codeOf = (character: string): number => character.charCodeAt(0);

const lineFeed = codeOf('\n');
const carriageReturn = codeOf('\r');
const backslash = codeOf('\\');
const semicolon = codeOf(';');
const quote = codeOf('"');
const dot = codeOf('.');
const comma = codeOf(',');
const zero = codeOf('0');
const spaces = new Set([codeOf(' '), lineFeed, carriageReturn, codeOf('\t')]);

export type FractionMark = '.' | ',';

/** Reads the nibble at an address. */
export type ReadNibble = (address: number) => number;

/** What a file holds: the nibbles of a binary object, a text to parse, or the reason why it holds no object. */
export type LoadedFile =
  | { nibbles: Uint8Array; text?: undefined; reason?: undefined }
  | { nibbles?: undefined; text: TextFile; reason?: undefined }
  | { nibbles?: undefined; text?: undefined; reason: string };

const refused = (reason: string): LoadedFile => ({ reason });

/** Reads a file: a binary object, a text to parse, or the reason why it holds no object. */
export function readObjectFile(file: Uint8Array): LoadedFile {
  if (file.length > longestObjectFile) {
    return refused(`The file is larger than ${longestObjectFile / 1024} KB.`);
  }

  if (startsWith(file, hp49Header)) {
    return refused('The file holds an object of the HP 49, not of the HP 48.');
  }

  if (startsWith(file, binaryHeader) && file.length >= binaryHeaderLength) {
    return readBinary(file);
  }

  if (startsWith(file, textHeader)) {
    return readText(file);
  }

  return refused(`The file starts neither with ${binaryHeader} nor with ${textHeader}, so it holds no object of the HP 48.`);
}

/** The file of a save: the header with the revision, then the object; an odd count of nibbles ends with a 0. */
export function writeObjectFile(revision: string, nibbles: Uint8Array): Uint8Array<ArrayBuffer> {
  const file = new Uint8Array(binaryHeaderLength + Math.ceil(nibbles.length / 2));
  file.set(Array.from(binaryHeader + revision, codeOf));
  for (let i = 0; i < nibbles.length; i++) {
    file[binaryHeaderLength + (i >> 1)]! |= nibbles[i]! << (4 * (i % 2));
  }

  return file;
}

/**
 * The size of the object at this address in nibbles (hp48gx-objects.md, 1.3 to 1.5), or undefined if a prologue is
 * unknown or the object reaches the end.
 * @param end The first address that does not belong to the object any more.
 * @param isFromFile Whether a pointer to the RAM inside a composite makes the object damaged.
 */
export function sizeOfObject(read: ReadNibble, address: number, end: number, isFromFile: boolean): number | undefined {
  return new Walker(read, end, isFromFile).size(address, 0);
}

/** Whether the object is a primitive code object: its first 5 nibbles are its address + 5 (P 3.1.16). */
export const isPrimitive = (read: ReadNibble, address: number): boolean => readNumber(read, address, 5) === address + 5;

/** The number in at most 7 nibbles, the lowest first. */
export function readNumber(read: ReadNibble, address: number, nibbles: number): number {
  let value = 0;
  for (let i = 0; i < nibbles; i++) {
    value |= read(address + i) << (4 * i);
  }

  return value;
}

/** Writes a number of 5 nibbles, the lowest first. */
export function writeNumber(nibbles: Uint8Array, place: number, value: number): void {
  for (let i = 0; i < 5; i++) {
    nibbles[place + i] = (value >> (4 * i)) & 0xf;
  }
}

/** The translated text of a text file, with the place in the file of each character. */
export class TextFile {
  readonly #file: Uint8Array;

  /** The characters in the codes of the HP 48. */
  readonly characters: Uint8Array;

  readonly #origins: readonly number[];

  /** The fraction mark of the header, or undefined if the header has none. */
  readonly mark: FractionMark | undefined;

  constructor(file: Uint8Array, characters: Uint8Array, origins: readonly number[], mark: FractionMark | undefined) {
    this.#file = file;
    this.characters = characters;
    this.#origins = origins;
    this.mark = mark;
  }

  /** The characters for the parser: `.` and `,` are swapped outside of strings if the marks differ. */
  forCalculator(calculatorMark: FractionMark): Uint8Array {
    const characters = this.characters.slice();
    if (this.mark === undefined || this.mark === calculatorMark) {
      return characters;
    }

    let isInString = false;
    for (let i = 0; i < characters.length; i++) {
      const character = characters[i];
      if (character === quote) {
        isInString = !isInString;
      } else if (!isInString && character === dot) {
        characters[i] = comma;
      } else if (!isInString && character === comma) {
        characters[i] = dot;
      }
    }

    return characters;
  }

  /** Whether the text holds nothing but spaces and line ends. */
  get isEmpty(): boolean {
    return this.characters.every((character) => spaces.has(character));
  }

  /** The line and the column in the file of the character at this index of {@link characters}, from 1. */
  position(index: number): { line: number; column: number } {
    const offset = index < 0 ? 0 : (this.#origins[index] ?? this.#file.length);
    let line = 1;
    let lineStart = 0;
    for (let i = 0; i < offset; i++) {
      if (this.#file[i] === lineFeed) {
        line++;
        lineStart = i + 1;
      }
    }

    return { line, column: offset - lineStart + 1 };
  }
}

/** Translates the text after the header by its translation mode (hp48gx-objects.md, 2.2 and 2.3). */
function readText(file: Uint8Array): LoadedFile {
  const headerEnd = findHeaderEnd(file);
  const header = toText(file.subarray(textHeader.length, headerEnd));
  const modeField = findField(header, 'T') ?? '1';
  if (!/^[0-3]$/.test(modeField)) {
    return refused('The header of the text names an unknown translation mode T.');
  }

  const mark = findField(header, 'F');
  if (mark !== undefined && mark !== '.' && mark !== ',') {
    return refused('The header of the text names an unknown fraction mark F.');
  }

  const mode = Number(modeField);
  const highest = mode === 2 ? 159 : 255;
  const characters: number[] = [];
  const origins: number[] = [];
  let i = file[headerEnd] === semicolon ? headerEnd + 1 : headerEnd;
  while (i < file.length) {
    const { code, length } = translate(file, i, mode, highest);
    characters.push(code);
    origins.push(i);
    i += length;
  }

  return { text: new TextFile(file, Uint8Array.from(characters), origins, mark) };
}

function translate(file: Uint8Array, i: number, mode: number, highest: number): { code: number; length: number } {
  const character = file[i]!;
  if (mode >= 1 && character === carriageReturn && file[i + 1] === lineFeed) {
    return { code: lineFeed, length: 2 };
  }

  if (mode < 2 || character !== backslash) {
    return { code: character, length: 1 };
  }

  if (file[i + 1] === backslash) {
    return { code: backslash, length: 2 };
  }

  const digits = file.subarray(i + 1, i + 4);
  if (digits.length === 3 && digits.every((digit) => digit >= zero && digit <= zero + 9)) {
    const code = Number(toText(digits));
    if (code <= highest) {
      return { code, length: 4 };
    }
  }

  const trigraph = trigraphs.get(toText(file.subarray(i + 1, i + 3)));
  return trigraph !== undefined && trigraph <= highest ? { code: trigraph, length: 3 } : { code: character, length: 1 };
}

/** The header ends at its first semicolon, or at the end of its line if it has none (hp48gx-objects.md, 9). */
function findHeaderEnd(file: Uint8Array): number {
  for (let i = textHeader.length; i < file.length; i++) {
    if (file[i] === semicolon || file[i] === lineFeed || file[i] === carriageReturn) {
      return i;
    }
  }

  return file.length;
}

/** The value in the parentheses of a field such as `T(3)`, or undefined if the header does not have it. */
function findField(header: string, name: string): string | undefined {
  const start = header.indexOf(`${name}(`);
  if (start < 0) {
    return undefined;
  }

  const close = header.indexOf(')', start + 2);
  // Without the parenthesis at its end, the field is unknown.
  return close < 0 ? `${header.slice(start + 2)}?` : header.slice(start + 2, close);
}

function readBinary(file: Uint8Array): LoadedFile {
  const nibbles = new Uint8Array((file.length - binaryHeaderLength) * 2);
  unpackNibbles(file.subarray(binaryHeaderLength), nibbles);
  if (nibbles.length < 5) {
    return refused('The file has a header, but no object.');
  }

  const read = (address: number) => nibbles[address]!;
  const prologue = readNumber(read, 0, 5);
  if (!knownPrologues.has(prologue)) {
    return refused(`The object in the file has the unknown prologue ${prologue.toString(16).toUpperCase().padStart(5, '0')}.`);
  }

  // The bytes after the object are ignored (hp48gx-objects.md, 9).
  const size = sizeOfObject(read, 0, nibbles.length, true);
  return size === undefined
    ? refused('The object in the file is damaged: it is shorter than its size, or it holds an unknown prologue or a pointer into the RAM.')
    : { nibbles: nibbles.slice(0, size) };
}

/** The bytes as Latin-1. */
function toText(bytes: Uint8Array): string {
  let text = '';
  for (const byte of bytes) {
    text += String.fromCharCode(byte);
  }

  return text;
}

const startsWith = (file: Uint8Array, text: string): boolean => toText(file.subarray(0, text.length)) === text;

/** Finds the end of an object. */
class Walker {
  readonly #read: ReadNibble;
  readonly #end: number;
  readonly #isFromFile: boolean;

  constructor(read: ReadNibble, end: number, isFromFile: boolean) {
    this.#read = read;
    this.#end = end;
    this.#isFromFile = isFromFile;
  }

  size(address: number, depth: number): number | undefined {
    if (depth > deepestNesting || address + 5 > this.#end) {
      return undefined;
    }

    const prologue = this.#number(address, 5);
    const fixedSize = fixedSizes.get(prologue);
    if (fixedSize !== undefined) {
      return this.#fit(address, fixedSize);
    }

    if (withSizeField.has(prologue)) {
      if (address + 10 > this.#end) {
        return undefined;
      }

      const field = this.#number(address + 5, 5);
      return field < 5 ? undefined : this.#fit(address, 5 + field);
    }

    if (composites.has(prologue)) {
      return this.#sizeOfComposite(address, depth);
    }

    switch (prologue) {
      case prologues.globalName:
      case prologues.localName:
        return address + 7 > this.#end ? undefined : this.#fit(address, 7 + 2 * this.#number(address + 5, 2));
      case prologues.tagged:
        return this.#sizeOfTagged(address, depth);
      case prologues.directory:
        return this.#sizeOfDirectory(address, depth);
      default:
        return undefined;
    }
  }

  #number(address: number, nibbles: number): number {
    return readNumber(this.#read, address, nibbles);
  }

  #fit(address: number, size: number): number | undefined {
    return address + size <= this.#end ? size : undefined;
  }

  #sizeOfTagged(address: number, depth: number): number | undefined {
    if (address + 7 > this.#end) {
      return undefined;
    }

    const tag = 7 + 2 * this.#number(address + 5, 2);
    const inner = this.size(address + tag, depth + 1);
    return inner === undefined ? undefined : tag + inner;
  }

  #sizeOfComposite(address: number, depth: number): number | undefined {
    let position = address + 5;
    while (position + 5 <= this.#end) {
      const element = this.#number(position, 5);
      if (element === semi) {
        return position + 5 - address;
      }

      if (knownPrologues.has(element)) {
        const size = this.size(position, depth + 1);
        if (size === undefined) {
          return undefined;
        }

        position += size;
      } else if (this.#isFromFile && element >= ramStart) {
        return undefined;
      } else {
        position += 5;
      }
    }

    return undefined;
  }

  #sizeOfDirectory(address: number, depth: number): number | undefined {
    if (address + emptyDirectorySize > this.#end) {
      return undefined;
    }

    const offsetField = address + 8;
    const offset = this.#number(offsetField, 5);
    if (offset === 0) {
      return emptyDirectorySize;
    }

    // The last name lies behind the end marker.
    const name = offsetField + offset;
    if (name < address + emptyDirectorySize || name + 2 > this.#end) {
      return undefined;
    }

    const content = name + 2 + 2 * this.#number(name, 2) + 2;
    const size = this.size(content, depth + 1);
    return size === undefined ? undefined : content + size - address;
  }
}
