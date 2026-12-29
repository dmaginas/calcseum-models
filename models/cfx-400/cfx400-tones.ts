import { createSteadyTone, type Tone, type TonePart } from '../../shared/sound/tone';

/** The tones of the watch, calculated and all with 2048 Hz (cfx400-behaviour.md, Alarm and sounds; decided 2026-12-29). */
const frequency = 2048;

/** The alarm beeps for 20 s. In milliseconds. */
export const alarmTime = 20_000;

/** 4 beeps a second: a beep, and the gap after it. In milliseconds. */
const beepTime = 1000 / 4 / 2;

/** The hourly signal: one beep of 0.1 s. */
export const signalTone: Tone = createSteadyTone(frequency, 0.1);

/** The start and the stop of the stopwatch: one beep of 0.05 s. */
export const beepTone: Tone = createSteadyTone(frequency, 0.05);

/**
 * The alarm: 4 beeps a second with equal gaps.
 * @param elapsed The milliseconds after its start from which on it sounds.
 */
export function createAlarmTone(elapsed = 0): Tone {
  const parts: TonePart[] = [];
  let volume = 1;
  for (let start = 0; start < alarmTime; start += beepTime) {
    const end = start + beepTime;
    if (end > elapsed) {
      const seconds = (end - Math.max(elapsed, start)) / 1000;
      parts.push({ startFrequency: frequency, endFrequency: frequency, volume, seconds });
    }

    volume = 1 - volume;
  }

  return parts;
}
