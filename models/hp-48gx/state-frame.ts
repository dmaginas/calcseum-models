import { packNibbles } from './nibbles';
import type { Hp48gxRom } from './rom-file';

/**
 * What surrounds the kept state (hp48gx-hardware.md, 12.4): a mark, the version, the SHA-256 of the ROM, the content, and
 * the SHA-256 of everything before it. StateFrame.cs of Calcseum is the reference. A browser has SHA-256 only with HTTPS
 * or on `localhost`, and only without blocking; elsewhere these functions reject.
 */

/** A change of the content needs a new number. Version 2 added the cards behind the content of version 1. */
export const stateVersion = 2;

/** The oldest version that can still be read. */
const firstVersion = 1;

const mark = new TextEncoder().encode('HP48GXST');
const hashSize = 32;
const headSize = mark.length + 1 + hashSize;

/** The content of a state, with the version of its form. */
export interface StateContent {
  version: number;
  content: Uint8Array;
}

/**
 * Damaged: bytes are missing or changed. Unknown: the state is whole, but this engine cannot read it, for example because
 * a newer one wrote it.
 */
export type StateProblem = 'damaged' | 'unknown';

/** The SHA-256 of the ROM file, but with zeros in the window of the registers, so that it belongs to the program alone. */
export function hashRom(rom: Hp48gxRom): Promise<Uint8Array> {
  return hash(packNibbles(rom.nibbles));
}

export async function wrapState(romHash: Uint8Array, content: Uint8Array, version = stateVersion): Promise<Uint8Array<ArrayBuffer>> {
  const state = new Uint8Array(headSize + content.length + hashSize);
  state.set(mark);
  state[mark.length] = version;
  state.set(romHash, mark.length + 1);
  state.set(content, headSize);
  const end = state.length - hashSize;
  state.set(await hash(state.subarray(0, end)), end);
  return state;
}

export async function unwrapState(romHash: Uint8Array, state: Uint8Array): Promise<StateContent | StateProblem> {
  const end = state.length - hashSize;
  if (end <= headSize) {
    return 'damaged';
  }

  const bytes = new Uint8Array(state);
  if (!areEqual(await hash(bytes.subarray(0, end)), bytes.subarray(end))) {
    return 'damaged';
  }

  const version = bytes[mark.length]!;
  const isKnown = areEqual(bytes.subarray(0, mark.length), mark) && version >= firstVersion && version <= stateVersion
    && areEqual(bytes.subarray(mark.length + 1, headSize), romHash);
  return isKnown ? { version, content: bytes.subarray(headSize, end) } : 'unknown';
}

async function hash(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
}

function areEqual(one: Uint8Array, other: Uint8Array): boolean {
  return one.length === other.length && one.every((value, i) => value === other[i]);
}
