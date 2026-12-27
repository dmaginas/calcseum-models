import { addToChecksum } from './checksum';

/** The original program: 2^20 nibbles, the lower nibble of each byte of the file first. */
export class Hp48gxRom {
  static readonly size = 1 << 20;

  /** The nibbles of the program. Nobody may change them. */
  readonly nibbles: Uint8Array;

  /** The letter in the text of the version, for example K. */
  readonly revision: string;

  constructor(nibbles: Uint8Array, revision: string) {
    if (nibbles.length !== Hp48gxRom.size) {
      throw new RangeError(`A ROM has ${Hp48gxRom.size} nibbles.`);
    }

    this.nibbles = nibbles;
    this.revision = revision;
  }
}

/** What a ROM file contains: either the program, or what is wrong with it, as a text for the user. */
export type RomFileResult = { rom: Hp48gxRom; problem?: undefined } | { rom?: undefined; problem: string };

const fileSize = Hp48gxRom.size / 2;
const versionText = 'Version HP48-';
const validChecksum = 0xffff;
const registerWindow = 0x00100;
const registerWindowSize = 0x40;

/**
 * Checks the size, the text of the version, and the checksums (hp48gx-hardware.md, 9.2 and 9.3), as Hp48gxRomFile.cs of
 * Calcseum does.
 * @param name The name of the file, for the text about a problem.
 */
export function parseRomFile(bytes: Uint8Array, name = 'the file'): RomFileResult {
  if (bytes.length !== fileSize) {
    return { problem: `${name} has ${bytes.length} bytes instead of ${fileSize}` };
  }

  const nibbles = new Uint8Array(Hp48gxRom.size);
  for (let i = 0; i < bytes.length; i++) {
    nibbles[2 * i] = bytes[i]! & 0xf;
    nibbles[2 * i + 1] = bytes[i]! >> 4;
  }

  const revision = findRevision(nibbles);
  if (revision === undefined) {
    return { problem: `${name} is not a program of the HP 48GX` };
  }

  // A file read out of a calculator holds the hardware registers there; the ROM itself has zeros (section 9.3).
  nibbles.fill(0, registerWindow, registerWindow + registerWindowSize);
  return hasValidChecksum(nibbles, 0) && hasValidChecksum(nibbles, Hp48gxRom.size / 2)
    ? { rom: new Hp48gxRom(nibbles, revision) }
    : { problem: `${name} is damaged, its checksum is wrong` };
}

/** Looks for the text at each nibble, because it can start at an odd address. */
function findRevision(nibbles: Uint8Array): string | undefined {
  const codes = Array.from(versionText, (letter) => letter.charCodeAt(0));
  const first = codes[0]!;
  for (let start = 0; start <= nibbles.length - 2 * (codes.length + 1); start++) {
    if (readLetter(nibbles, start, 0) !== first) {
      continue;
    }

    let length = 1;
    while (length < codes.length && readLetter(nibbles, start, length) === codes[length]) {
      length++;
    }

    const revision = readLetter(nibbles, start, length);
    if (length === codes.length && revision >= 0x41 && revision <= 0x5a) {
      return String.fromCharCode(revision);
    }
  }

  return undefined;
}

function readLetter(nibbles: Uint8Array, start: number, number: number): number {
  return nibbles[start + 2 * number]! | (nibbles[start + 2 * number + 1]! << 4);
}

/** Each half has its own checksum. Its two quarters take turns, 16 nibbles each. */
function hasValidChecksum(nibbles: Uint8Array, start: number): boolean {
  const block = 16;
  const quarter = Hp48gxRom.size / 4;
  let crc = 0;
  const addBlock = (first: number) => {
    for (let i = first; i < first + block; i++) {
      crc = addToChecksum(crc, nibbles[i]!);
    }
  };

  for (let address = start; address < start + quarter; address += block) {
    addBlock(address);
    addBlock(address + quarter);
  }

  return crc === validChecksum;
}
