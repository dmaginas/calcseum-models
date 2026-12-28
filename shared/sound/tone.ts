/** A part of a tone. Its frequency, in hertz, changes evenly from the start to the end. */
export interface TonePart {
  readonly startFrequency: number;
  readonly endFrequency: number;

  /** From 0, a gap, to 1. */
  readonly volume: number;

  /** Without it, the last part stays until the next tone. */
  readonly seconds?: number;
}

/**
 * What a calculator sounds like from one moment on: parts that follow each other. It is a square wave with equal halves. A
 * calculator plays one tone at a time, so a new tone replaces the old one. `SoundOutput` plays them.
 */
export type Tone = readonly TonePart[];

/** Ends the tone before. */
export const silence: Tone = [];

export function createSteadyTone(frequency: number, seconds: number): Tone {
  return [{ startFrequency: frequency, endFrequency: frequency, volume: 1, seconds }];
}
