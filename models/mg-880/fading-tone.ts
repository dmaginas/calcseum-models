import type { Tone, TonePart } from '../../shared/sound/tone';

const loudestTenths = 10;
const quietestTenths = 3;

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
