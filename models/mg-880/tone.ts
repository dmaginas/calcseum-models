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
 * What the MG-880 sounds like from one moment on: parts that follow each other. It is a square wave with equal halves. The
 * device plays one tone at a time, so a new tone replaces the old one. The engine only reports the tones; `SoundOutput`
 * plays them.
 */
export type Tone = readonly TonePart[];

/** Ends the tone before. */
export const silence: Tone = [];

const loudestTenths = 10;
const quietestTenths = 3;

export function createSteadyTone(frequency: number, seconds: number): Tone {
  return [{ startFrequency: frequency, endFrequency: frequency, volume: 1, seconds }];
}

/**
 * A note: it starts at full volume and loses 10 % with each of 7 steps. At 30 % it stays until it is ended.
 * @param stepTime The time until the next step, in milliseconds.
 * @param elapsed The part of the note that is over, in milliseconds.
 */
export function createFadingTone(frequency: number, stepTime: number, elapsed = 0): Tone {
  const parts: TonePart[] = [];
  for (let tenths = loudestTenths; tenths >= quietestTenths; tenths--) {
    const end = stepTime * (loudestTenths - tenths + 1);
    const isLast = tenths === quietestTenths;
    if (isLast || end > elapsed) {
      const seconds = isLast ? undefined : (end - Math.max(end - stepTime, elapsed)) / 1000;
      parts.push({ startFrequency: frequency, endFrequency: frequency, volume: tenths / 10, seconds });
    }
  }

  return parts;
}
