import { StateError, type StateReader } from './state-reader';
import type { StateWriter } from './state-writer';

const kilobyte = 1024;
const megabyte = 1024 * kilobyte;

const port1Sizes: readonly number[] = [32 * kilobyte, 128 * kilobyte];

const port2Sizes: readonly number[] = [
  32 * kilobyte, 128 * kilobyte, 512 * kilobyte, megabyte, 2 * megabyte, 4 * megabyte,
];

const slotCount = 2;

/**
 * The two slots for RAM cards (hp48gx-hardware.md, 1.3, 2.4, and 12.6). Slot 1 is port 1 behind CE2, slot 2 is port 2
 * behind NCE3 and the bank switcher. A card is kept as bytes with the lower nibble first, as in its file. CardSlots.cs of
 * Calcseum is the reference.
 */
export class CardSlots {
  /** The card of slot 1, then the card of slot 2. */
  readonly #cards = new Array<Uint8Array<ArrayBuffer> | undefined>(slotCount).fill(undefined);

  /** The sizes of a card in bytes that this slot takes, the smallest first. */
  static sizes(slot: number): readonly number[] {
    return findIndex(slot) === 0 ? port1Sizes : port2Sizes;
  }

  /**
   * The bits of 10F with the numbering of the GX (hp48gx-hardware.md, 2.4): port 1 has bit 1 (card) and bit 3 (writable),
   * port 2 has bit 0 and bit 2. Each card is writable.
   */
  get status(): number {
    return (this.#cards[0] ? 0xa : 0) | (this.#cards[1] ? 0x5 : 0);
  }

  /** The card in the slot itself, not a copy. */
  get(slot: number): Uint8Array<ArrayBuffer> | undefined {
    return this.#cards[findIndex(slot)];
  }

  insert(slot: number, card: Uint8Array<ArrayBuffer>): void {
    this.#cards[findIndex(slot)] = card;
  }

  remove(slot: number): void {
    this.#cards[findIndex(slot)] = undefined;
  }

  /** A nibble of the card. Behind its end, a card repeats; an empty slot reads as 0. */
  read(slot: number, address: number): number {
    const card = this.#cards[slot - 1];
    return card ? (card[(address >> 1) & (card.length - 1)]! >> ((address & 1) << 2)) & 0xf : 0;
  }

  /** Writes a nibble where {@link read} finds it. */
  write(slot: number, address: number, nibble: number): void {
    const card = this.#cards[slot - 1];
    if (card) {
      const place = (address >> 1) & (card.length - 1);
      const shift = (address & 1) << 2;
      card[place] = (card[place]! & (0xf0 >> shift)) | ((nibble & 0xf) << shift);
    }
  }

  /** For each slot the size in bytes, 0 if it is empty, and the bytes of the card (hp48gx-hardware.md, 12.4). */
  save(writer: StateWriter): void {
    for (const card of this.#cards) {
      writer.int32(card?.length ?? 0);
      if (card) {
        writer.bytes(card);
      }
    }
  }

  load(reader: StateReader): void {
    for (let slot = 1; slot <= slotCount; slot++) {
      const size = reader.int32();
      if (size !== 0 && !CardSlots.sizes(slot).includes(size)) {
        throw new StateError(`A card of ${size} bytes does not fit slot ${slot}.`);
      }

      // The reader gives a view of the whole state, so the card needs a copy.
      this.#cards[slot - 1] = size === 0 ? undefined : new Uint8Array(reader.bytes(size));
    }
  }
}

/** A size as the user reads it, for example `128 KB` or `1 MB`. */
export function formatSize(bytes: number): string {
  if (bytes > 0 && bytes % megabyte === 0) {
    return `${bytes / megabyte} MB`;
  }

  if (bytes > 0 && bytes % kilobyte === 0) {
    return `${bytes / kilobyte} KB`;
  }

  return bytes === 1 ? '1 byte' : `${bytes} bytes`;
}

/** The sizes as a list for a sentence, for example `32 KB or 128 KB`. */
export function formatSizes(sizes: readonly number[]): string {
  const names = sizes.map(formatSize);
  return names.length < 3 ? names.join(' or ') : `${names.slice(0, -1).join(', ')}, or ${names.at(-1)}`;
}

function findIndex(slot: number): number {
  if (slot !== 1 && slot !== 2) {
    throw new RangeError(`There are the slots 1 and 2, not ${slot}.`);
  }

  return slot - 1;
}
