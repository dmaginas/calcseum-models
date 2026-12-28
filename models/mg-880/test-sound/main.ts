import { Voice } from '../../../shared/sound/sound-output';
import type { Tone } from '../../../shared/sound/tone';

/** A tone with its start and, if it does not end by itself, its end, in seconds. */
export type TimedTone = [tone: Tone, start: number, end?: number];

/** Calculates what the browser plays, as samples from -1 to 1. */
async function render(tones: TimedTone[], seconds: number, sampleRate: number): Promise<number[]> {
  const context = new OfflineAudioContext(1, seconds * sampleRate, sampleRate);
  for (const [tone, start, end] of tones) {
    new Voice(context, tone, start).endAt(end ?? Infinity);
  }

  return [...(await context.startRendering()).getChannelData(0)];
}

Object.assign(window, { render });
