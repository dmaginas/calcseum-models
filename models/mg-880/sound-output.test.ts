import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { type FakeAudio, installFakeAudio } from './fake-audio';
import { SoundOutput } from './sound-output';
import { createFadingTone, createSteadyTone, silence } from './tone';

/**
 * When the output opens, waits, and closes, with a fake of the browser: REQ-20 and REQ-22 of epic-web-version. The times are
 * own choices, mg880-behaviour.md. How the tones sound is in sound.e2e.ts.
 */
describe('sound output', () => {
  const hit = createSteadyTone(1088, 0.05);
  const lostLife = createSteadyTone(736, 1.95);
  const note = createFadingTone(500, 110);

  let audio: FakeAudio;
  let output: SoundOutput;

  beforeEach(() => {
    vi.useFakeTimers();
    audio = installFakeAudio();
    output = new SoundOutput();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const wait = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000);

  /** The length of each tone that was not taken back, with the ramp at its end. */
  const lengths = () => audio.sounds.map(({ start, end }) => Number((end - start).toFixed(4)));

  test('silence alone does not open it', () => {
    output.play(silence);
    output.unlock();
    expect(audio.contexts).toBe(0);
  });

  test('plays a tone for its length', async () => {
    output.play(hit);
    await wait(0.03);
    expect(audio.hear()).toBe('1088 100%');
    await wait(0.04);
    expect(audio.hear()).toBe('');
    expect(lengths()).toEqual([0.0515]);
  });

  test('silence ends an open tone at once, but not within a wave', async () => {
    output.play(note);
    await wait(2);
    expect(audio.hear()).toBe('500 30%');
    output.play(silence);
    await wait(0.0105);
    expect(audio.hear()).toMatch(/^500 (1|2)\d%$/); // The ramp of 1.5 ms
    await wait(0.0015);
    expect(audio.hear()).toBe('');
  });

  test('a new tone replaces the one before', async () => {
    output.play(note);
    await wait(0.05);
    output.play(lostLife);
    await wait(0.02);
    expect(audio.hear()).toBe('736 100%');
    expect(audio.contexts).toBe(1);
  });

  test('silence after the end of a tone changes nothing', async () => {
    output.play(hit);
    await wait(1);
    output.play(silence);
    expect(lengths()).toEqual([0.0515]);
  });

  describe('that the browser does not allow yet', () => {
    beforeEach(() => {
      audio.isAllowed = false;
    });

    const allow = async () => {
      audio.isAllowed = true;
      output.unlock();
      await wait(0);
    };

    test('is asked again at each action of the user', () => {
      output.play(note);
      const { resumes } = audio;
      output.unlock();
      output.unlock();
      expect(audio.resumes).toBe(resumes + 2);
    });

    test('a held note waits, however long it takes', async () => {
      output.play(note);
      await wait(60);
      expect(audio.hear()).toBe('');
      await allow();
      await wait(0.02);
      expect(audio.hear()).toBe('500 100%');
    });

    test('a note whose key went up is heard for 0.05 s', async () => {
      output.play(note);
      await wait(0.1);
      output.play(silence);
      output.play(silence);
      await allow();
      await wait(0.03);
      expect(audio.hear()).toBe('500 100%');
      await wait(0.04);
      expect(audio.hear()).toBe('');
      expect(lengths()).toEqual([0.0515]);
    });

    test('silence does not make a shorter tone longer', async () => {
      output.play(createSteadyTone(1088, 0.03));
      output.play(silence);
      await allow();
      expect(lengths()).toEqual([0.0315]);
    });

    test('a new tone takes the place of the waiting one', async () => {
      output.play(note);
      output.play(hit);
      await allow();
      expect(audio.sounds.map(({ frequency }) => frequency)).toEqual([1088]);
    });

    test('a tone that ended more than 1 s ago is not heard any more', async () => {
      output.play(hit);
      await wait(1.2);
      await allow();
      await wait(0.03);
      expect(audio.hear()).toBe('');
      expect(audio.sounds).toEqual([]);
    });

    test('a tone that ended less than 1 s ago is heard', async () => {
      output.play(hit);
      await wait(0.9);
      await allow();
      await wait(0.03);
      expect(audio.hear()).toBe('1088 100%');
    });
  });

  test('opens without a sound, and is then ready', async () => {
    output.open();
    await wait(1);
    expect(audio.state).toBe('running');
    expect(audio.sounds).toEqual([]);
    output.play(note);
    await wait(0.02);
    expect(audio.hear()).toBe('500 100%');
  });

  test('closes after 30 s of silence, and the next tone opens it again', async () => {
    output.play(lostLife);
    await wait(31.9);
    expect(audio.state).toBe('running');
    await wait(0.1);
    expect(audio.state).toBe('suspended');
    output.unlock(); // An action without a tone
    await wait(1);
    expect(audio.state).toBe('suspended');

    output.play(hit);
    await wait(0.03);
    expect(audio.hear()).toBe('1088 100%');
    expect(audio.contexts).toBe(1);
  });

  test('closes after 30 s without a tone', async () => {
    output.open();
    await wait(30.1);
    expect(audio.state).toBe('suspended');
  });

  test('does not close during an open tone, but 30 s after its end', async () => {
    output.play(note);
    await wait(60);
    expect(audio.hear()).toBe('500 30%');
    output.play(silence);
    await wait(29.9);
    expect(audio.state).toBe('running');
    await wait(0.2);
    expect(audio.state).toBe('suspended');
  });

  test('a tone at the moment of the closing is heard', async () => {
    output.open();
    await wait(0);
    vi.advanceTimersByTime(30_000); // The output closes, but the browser has not done it yet.
    expect([audio.suspends, audio.state]).toEqual([1, 'running']);
    output.play(note);
    await wait(0.03);
    expect(audio.hear()).toBe('500 100%');
  });

  /** REQ-22 */
  test('without a sound output nothing fails, and the next tone tries again', async () => {
    vi.stubGlobal('AudioContext', undefined);
    output.open();
    output.play(note);
    output.unlock();
    output.play(silence);

    audio = installFakeAudio();
    audio.isBroken = true;
    output.play(note);
    output.unlock();
    output.play(silence);
    await wait(60);
    expect(audio.contexts).toBe(0);

    audio.isBroken = false;
    output.play(note);
    await wait(0.02);
    expect(audio.hear()).toBe('500 100%');
  });

  /** REQ-22 */
  test('a refused start causes no error', async () => {
    const refuse = () => Promise.reject(new DOMException('refused', 'NotAllowedError'));
    output = new SoundOutput(() => Object.assign(new AudioContext(), { resume: refuse, suspend: refuse }));
    output.play(note);
    output.unlock();
    output.play(silence);
    await wait(60); // An unhandled rejection would fail the test.
    expect(audio.hear()).toBe('');
  });
});
