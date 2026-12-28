/** Two nibbles in each byte, the lower one first, as in the ROM file and in the kept state. */
export function packNibbles(nibbles: Uint8Array): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(nibbles.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = nibbles[2 * i]! | (nibbles[2 * i + 1]! << 4);
  }

  return bytes;
}

export function unpackNibbles(bytes: Uint8Array, nibbles: Uint8Array): void {
  for (let i = 0; i < bytes.length; i++) {
    nibbles[2 * i] = bytes[i]! & 0xf;
    nibbles[2 * i + 1] = bytes[i]! >> 4;
  }
}
