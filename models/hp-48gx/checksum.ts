/** The CRC of the hardware registers and of the ROM (hp48gx-hardware.md, 2.2 and 9.3). */
export function addToChecksum(crc: number, nibble: number): number {
  return (crc >> 4) ^ (((crc ^ nibble) & 0xf) * 0x1081);
}

/** The CRC of these nibbles, from the start value 0. */
export function findChecksum(nibbles: ArrayLike<number>): number {
  let crc = 0;
  for (let i = 0; i < nibbles.length; i++) {
    crc = addToChecksum(crc, nibbles[i] as number);
  }

  return crc;
}

/** The number in these nibbles, the lowest first. Up to 13 nibbles are exact. */
export function readNumber(nibbles: ArrayLike<number>): number {
  let value = 0;
  for (let i = nibbles.length - 1; i >= 0; i--) {
    value = value * 16 + (nibbles[i] as number);
  }

  return value;
}

/** Writes a number that is not negative into these nibbles, the lowest first. */
export function writeNumber(nibbles: Uint8Array, value: number): void {
  for (let i = 0; i < nibbles.length; i++) {
    nibbles[i] = value % 16;
    value = Math.floor(value / 16);
  }
}
