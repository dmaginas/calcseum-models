/** A part of a tone. Its frequency, in hertz, changes evenly from the start to the end. */
export interface TonePart {
  readonly startFrequency: number;
  readonly endFrequency: number;

  /** From 0, a gap, to 1. */
  readonly volume: number;
  readonly seconds: number;
}

/**
 * What the MG-880 sounds like from one moment on: parts that follow each other. The device plays one tone at a time, so a
 * new tone replaces the old one. The engine only reports the tones; nothing plays them yet.
 */
export type Tone = readonly TonePart[];

/** Ends the tone before. */
export const silence: Tone = [];

export function createSteadyTone(frequency: number, seconds: number): Tone {
  return [{ startFrequency: frequency, endFrequency: frequency, volume: 1, seconds }];
}
