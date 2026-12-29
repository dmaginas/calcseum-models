import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { type FakeAudio, installFakeAudio } from '../../shared/sound/fake-audio';
import { SoundOutput } from '../../shared/sound/sound-output';
import { silence, type Tone } from '../../shared/sound/tone';
import { alarmTime, beepTone, createAlarmTone, signalTone } from './cfx400-tones';
import { WatchSound } from './watch-sound';

/**
 * What is heard of an alarm that waits for the browser, or that begins while the watch is not audible. All sources are own
 * choices of cfx400-behaviour.md, Web version; the numbers of the requirements are those of epic-casio-cfx400.
 */
describe('the sound of the watch', () => {
  let audio: FakeAudio;
  let sound: WatchSound;
  let context: AudioContext;

  /** When the alarm began, as the engine counts it. */
  let alarmStart: number | undefined;

  const getRest = (): Tone => {
    const elapsed = performance.now() - (alarmStart ?? -Infinity);
    return elapsed < alarmTime ? createAlarmTone(elapsed) : silence;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    audio = installFakeAudio();
    alarmStart = undefined;
    sound = new WatchSound(new SoundOutput(() => (context = new AudioContext())), getRest);
    sound.setAudible(true);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** The time passes with a frame each 10 ms. */
  async function wait(seconds: number): Promise<void> {
    for (let i = 0; i < Math.round(seconds * 100); i++) {
      await vi.advanceTimersByTimeAsync(10);
      sound.update();
    }
  }

  function startAlarm(): void {
    alarmStart = performance.now();
    sound.play(createAlarmTone());
  }

  function endAlarm(): void {
    alarmStart = undefined;
    sound.play(silence);
  }

  /** The length of each tone that was not taken back, without the ramp at its end. */
  const lengths = () => audio.sounds.map(({ start, end }) => Number((end - start - 0.0015).toFixed(2)));

  test('opens nothing before the first tone or action', () => {
    expect(audio.contexts).toBe(0);
  });

  /** REQ-11 */
  test('plays an alarm that begins long after the last action from its start', async () => {
    sound.open();
    await wait(60);
    expect(audio.state).toBe('suspended');
    startAlarm();
    await wait(25);
    expect(lengths()).toEqual([20]);
  });

  /** REQ-11 */
  test('ends the alarm at once', async () => {
    startAlarm();
    await wait(1.05);
    expect(audio.hear()).toBe('2048 100%');
    endAlarm();
    await wait(0.02);
    expect(audio.hear()).toBe('');
    await wait(5);
    expect(audio.sounds).toHaveLength(1);
  });

  /** REQ-11: as for a call on a phone, while the page stays visible. */
  test('gives only the rest of an alarm that the browser interrupts', async () => {
    startAlarm();
    await wait(5);
    await context.suspend();
    await wait(5);
    await context.resume();
    await wait(9.8);
    expect(audio.hear()).toBe('2048 100%'); // The last beep, 19.75 to 19.875 s after the start
    expect(audio.sounds).toHaveLength(2);
    expect(lengths()[1]).toBeCloseTo(10, 1);
    await wait(0.5);
    expect(audio.hear()).toBe(''); // At 20.3 s, a tone that only went on would beep.
    await wait(5);
    expect(audio.sounds).toHaveLength(2);
  });

  /** REQ-11, REQ-12, REQ-15 */
  test.each([1, 60])('after an alarm that is over for %f s, an action plays nothing, and a new tone is heard', async (seconds) => {
    startAlarm();
    await wait(20 + seconds);
    sound.open();
    await wait(1);
    expect(audio.state).toBe('running');
    expect(audio.sounds).toHaveLength(1);
    for (const tone of [signalTone, beepTone]) {
      sound.play(tone);
      await wait(1);
    }

    expect(lengths().slice(1)).toEqual([0.1, 0.05]);
  });

  describe('that the browser does not allow yet', () => {
    beforeEach(() => {
      audio.isAllowed = false;
    });

    function allow(): void {
      audio.isAllowed = true;
      sound.open();
    }

    /** REQ-11 */
    test.each([0.6, 5, 19])('gives only the rest of the alarm after %f s', async (seconds) => {
      startAlarm();
      await wait(seconds);
      allow();
      await wait(25);
      expect(audio.sounds).toHaveLength(1);
      expect(lengths()[0]).toBeCloseTo(20 - seconds, 1);
    });

    /** REQ-11: a shorter wait is only the opening of the device. */
    test('keeps the start of an alarm that waits less than 0.5 s', async () => {
      startAlarm();
      await wait(0.4);
      allow();
      await wait(25);
      expect(lengths()).toEqual([20]);
    });

    /** REQ-11 */
    test('gives only the rest also if no frame came meanwhile', async () => {
      startAlarm();
      await vi.advanceTimersByTimeAsync(5000);
      allow();
      await wait(25);
      expect(audio.sounds).toHaveLength(1);
      expect(lengths()[0]).toBeCloseTo(15, 1);
    });

    /** REQ-11 */
    test.each([0.2, 5])('plays nothing of an alarm that a key ended after %f s', async (seconds) => {
      startAlarm();
      await wait(seconds);
      endAlarm();
      allow();
      await wait(25);
      expect(audio.state).toBe('running');
      expect(audio.sounds).toEqual([]);
    });

    /** REQ-11 */
    test('plays nothing of an alarm that ran to its end', async () => {
      startAlarm();
      await wait(21);
      allow();
      await wait(5);
      expect(audio.state).toBe('running');
      expect(audio.sounds).toEqual([]);
    });

    /** REQ-12, REQ-15: the rule of the shared output. */
    test.each([['signal', signalTone, 0.1], ['beep', beepTone, 0.05]] as const)(
      'plays a %s less than 1 s late, else not at all', async (_, tone, length) => {
        sound.play(tone);
        await wait(1.3);
        allow();
        await wait(1);
        expect(audio.sounds).toEqual([]);

        audio = installFakeAudio();
        audio.isAllowed = false;
        sound = new WatchSound(new SoundOutput(), getRest);
        sound.setAudible(true);
        sound.play(tone);
        await wait(0.8);
        allow();
        await wait(1);
        expect(lengths()).toEqual([length]);
      });

    /** REQ-11, REQ-15: the beep is not followed by an alarm that is over. */
    test('forgets an alarm when a new tone comes', async () => {
      startAlarm();
      await wait(5);
      alarmStart = undefined;
      sound.play(beepTone);
      allow();
      await wait(2);
      expect(lengths()).toEqual([0.05]);
    });

    /** REQ-13, REQ-19 */
    test('plays nothing when it is allowed while the watch is not audible', async () => {
      startAlarm();
      await wait(5);
      sound.setAudible(false);
      allow();
      await wait(1);
      expect([audio.state, audio.sounds]).toEqual(['suspended', []]);
      sound.setAudible(true);
      await wait(25);
      expect(lengths()).toEqual([14]);
    });
  });

  /** REQ-13, REQ-19 */
  describe('that is not audible', () => {
    test('opens and plays nothing', async () => {
      sound.setAudible(false);
      sound.open();
      sound.play(beepTone);
      startAlarm();
      await wait(1);
      endAlarm();
      expect(audio.contexts).toBe(0);
    });

    test('ends at once, and gives the rest later', async () => {
      startAlarm();
      await wait(5.05);
      expect(audio.hear()).toBe('2048 100%');
      sound.setAudible(false);
      await wait(0.02);
      expect(audio.hear()).toBe('');
      await wait(4.93);
      sound.setAudible(true);
      sound.setAudible(true); // No change
      await wait(15);
      expect(lengths()).toEqual([5.05, 10]);
    });

    test('gives nothing later of a signal', async () => {
      sound.play(signalTone);
      await wait(0.05);
      sound.setAudible(false);
      await wait(0.02);
      sound.setAudible(true);
      await wait(1);
      expect(audio.sounds).toHaveLength(1);
      expect(audio.hear()).toBe('');
    });
  });

  /** REQ-26 */
  test('without a sound output, nothing fails', async () => {
    audio.isBroken = true;
    startAlarm();
    await wait(2);
    sound.open();
    sound.setAudible(false);
    sound.setAudible(true);
    endAlarm();
    expect(audio.contexts).toBe(0);
  });
});
