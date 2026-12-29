import { silence, type Tone } from './tone';

// All times are in seconds.

/** A square wave is loud, so a full volume uses only a part of the range. */
const loudness = 0.2;

/** Each change of the volume takes this long; a jump would click. */
const rampTime = 0.0015;

/** The browser calculates the sound a little in advance. A tone that starts before this would begin in its middle, and click. */
const lead = 0.01;

/** What is heard of a tone that ended while the browser did not allow sound yet. */
const shortestTone = 0.05;

/** When the browser allows sound, a tone that ended longer ago is not heard any more. */
const longestDelay = 1;

/** The output closes after this time of silence, because an open one costs energy. */
const silenceTime = 30;

/** A tone as a square wave of the Web Audio API. The browser limits its harmonics, so that none comes back as a wrong tone. */
export class Voice {
  readonly start: number;

  readonly #oscillator: OscillatorNode;

  /** Falls to 0 when the tone ends early, so nobody has to know the volume of this moment. */
  readonly #fader: GainNode;

  /** The parts of the tone change this volume. */
  readonly #gain: AudioParam;

  /** The volume after the parts so far, without the loudness, and the end of its last ramp. */
  #volume = 0;
  #rampEnd: number;

  /** The moment from which the length of an open tone counts: its start, unless a part came too late. */
  #origin: number;

  #end: number;

  /** @param start In the time of the context, like all times here. */
  constructor(context: BaseAudioContext, tone: Tone, start: number) {
    const volume = context.createGain();
    this.start = start;
    this.#origin = start;
    this.#rampEnd = start;
    this.#gain = volume.gain;
    this.#oscillator = context.createOscillator();
    this.#fader = context.createGain();
    this.#oscillator.type = 'square';
    this.#oscillator.connect(volume).connect(this.#fader).connect(context.destination);
    this.#gain.setValueAtTime(0, start);
    this.#end = this.#schedule(tone, start);
    this.#oscillator.start(start);
    this.#planStop();
  }

  /** Infinity while the tone is open. */
  get end(): number {
    return this.#end;
  }

  /**
   * The open part ends when the tone has lasted so many seconds in all, and these parts follow it without a new wave.
   * @param earliest If that moment is over, this one counts, and everything after it comes later by the same time.
   */
  continueAfter(seconds: number, tone: Tone, earliest: number): void {
    const time = Math.max(this.#origin + seconds, earliest);
    this.#origin = time - seconds;
    this.#end = this.#schedule(tone, time);
    this.#planStop();
  }

  /** Ends the tone without a click, unless it ends earlier. */
  endAt(time: number): void {
    if (time < this.#end) {
      this.#end = time;
      this.#fader.gain.cancelScheduledValues(0);
      this.#fader.gain.setValueAtTime(1, time);
      this.#fader.gain.linearRampToValueAtTime(0, time + rampTime);
      this.#oscillator.stop(time + rampTime);
    }
  }

  /** Removes a tone that nobody hears. */
  discard(): void {
    this.#oscillator.stop();
    this.#fader.disconnect();
  }

  #planStop(): void {
    if (this.#end < Infinity) {
      this.#oscillator.stop(this.#end + rampTime);
    }
  }

  /** @returns When the parts end. The volume then falls to 0 within the time of a ramp. */
  #schedule(tone: Tone, start: number): number {
    const { frequency } = this.#oscillator;
    let time = start;
    for (const part of tone) {
      const end = time + (part.seconds ?? Infinity);
      if (part.volume !== this.#volume) {
        this.#changeVolume(part.volume, time);
      }

      // A gap ends the tone before at its own pitch.
      if (part.volume > 0) {
        frequency.setValueAtTime(part.startFrequency, time);
        if (part.endFrequency !== part.startFrequency) {
          frequency.linearRampToValueAtTime(part.endFrequency, end);
        }
      }

      time = end;
    }

    if (time < Infinity && this.#volume > 0) {
      this.#changeVolume(0, time);
    }

    return time;
  }

  #changeVolume(next: number, time: number): void {
    const rampStart = Math.max(time, this.#rampEnd); // The rest of a note can begin with a part that is shorter than a ramp.
    this.#rampEnd = rampStart + rampTime;
    this.#gain.setValueAtTime(this.#volume * loudness, rampStart);
    this.#gain.linearRampToValueAtTime(next * loudness, this.#rampEnd);
    this.#volume = next;
  }
}

/**
 * Plays the tones in the browser. If that is not possible, nothing is heard, and the next tone tries again. A browser allows
 * sound only after an action of the user. Until then its time stands still, so a tone waits.
 */
export class SoundOutput {
  readonly #createContext: () => AudioContext;
  readonly #delay: number;
  #context: AudioContext | undefined;

  /** The last tone. It can be over. */
  #voice: Voice | undefined;

  /** False before the first tone, and after a long silence. */
  #isOpen = false;

  #discardTimer: ReturnType<typeof setTimeout> | undefined;
  #closeTimer: ReturnType<typeof setTimeout> | undefined;

  /** @param delay A new tone starts later by these seconds, so that `continueAfter` can come a little after its end. */
  constructor(createContext: () => AudioContext = () => new AudioContext(), delay = 0) {
    this.#createContext = createContext;
    this.#delay = delay;
  }

  /** The browser plays now. False before the first tone, while it does not allow sound, and after a long silence. */
  get isRunning(): boolean {
    return this.#context?.state === 'running';
  }

  /** Replaces the current tone. It never fails. Silence does not discard a tone that still waits: it is heard briefly. */
  play(tone: Tone): void {
    this.#attempt(() => {
      if (tone.length === 0) {
        this.#endTone();
      } else {
        this.#startTone(tone);
      }
    });
  }

  /**
   * The open part of the current tone ends when the tone has lasted so many seconds in all, or at once if that is over.
   * These parts follow it in the same tone. The length is exact if the call comes at most the delay of the constructor
   * after that end; a later call makes the tone longer. Without an open tone, the parts are a new tone. While the browser does not allow sound yet, only the parts behind the last gap wait.
   */
  continueAfter(seconds: number, tone: Tone = silence): void {
    this.#attempt(() => {
      const context = this.#context;
      const isRunning = context?.state === 'running';
      const gap = isRunning ? -1 : tone.findLastIndex(({ volume }) => volume === 0);
      if (context && this.#voice?.end === Infinity && gap < 0) {
        this.#voice.continueAfter(seconds, tone, context.currentTime + lead);
        // A tone that waits has not begun yet, but for the caller it is over now.
        this.#setTimers(longestDelay);
      } else if (tone.length > 0) {
        this.#startTone(tone.slice(gap + 1));
      }
    });
  }

  /** Ends the current tone at once. Unlike with `play(silence)`, nothing is heard later of a tone that still waits. */
  stop(): void {
    if (this.#context?.state === 'running') {
      this.play(silence);
    } else {
      this.#discardTone();
    }
  }

  /** Opens the output without a sound. That takes a while, and the first tone would come late. */
  open(): void {
    this.#attempt(() => {
      const context = this.#openContext();
      if (!this.#voice || context.state === 'running') {
        this.#setTimers(); // Else the tone that waits has its timers already, and does not wait longer.
      }
    });
  }

  /**
   * Call it at each action of the user, after the action had its effect: a browser that refused the sound before can allow
   * it now. A touch counts only when the finger goes up.
   */
  unlock(): void {
    this.#attempt(() => {
      if (this.#isOpen && this.#context?.state !== 'running') {
        this.#resume();
      }
    });
  }

  /** The browser has no sound, or no device: the calculator works without it. */
  #attempt(action: () => void): void {
    try {
      action();
    } catch {
      // The next tone tries again.
    }
  }

  #openContext(): AudioContext {
    if (!this.#context || this.#context.state === 'closed') {
      this.#context = this.#createContext();
      this.#context.onstatechange = () => this.#setTimers();
    }

    this.#isOpen = true;
    this.#resume(); // Also a running one: it can be about to close.
    return this.#context;
  }

  #resume(): void {
    this.#context?.resume().catch(() => {}); // The next action of the user tries again.
  }

  #startTone(tone: Tone): void {
    const context = this.#openContext();
    const start = context.currentTime + lead + this.#delay;
    if (context.state === 'running') {
      this.#voice?.endAt(start);
    } else {
      this.#voice?.discard();
    }

    this.#voice = undefined; // If the next line fails, there is no tone.
    this.#voice = new Voice(context, tone, start);
    this.#setTimers();
  }

  #endTone(): void {
    const voice = this.#voice;
    if (!voice || !this.#context) {
      return;
    }

    const next = this.#context.currentTime + lead;
    const end = this.#context.state === 'running' ? next : Math.max(next, voice.start + shortestTone);
    if (end < voice.end) {
      voice.endAt(end);
      this.#setTimers();
    }
  }

  /**
   * Plans what happens after the current tone: a tone that nobody could hear goes away, and the output closes.
   * @param delay When a tone that waits goes away, in seconds. Without it, its length counts from now.
   */
  #setTimers(delay?: number): void {
    clearTimeout(this.#discardTimer);
    clearTimeout(this.#closeTimer);
    if (!this.#isOpen || !this.#context) {
      return;
    }

    const timeLeft = Math.max((this.#voice?.end ?? 0) - this.#context.currentTime, 0);
    if (timeLeft === Infinity) {
      return;
    }

    if (this.#context.state !== 'running') {
      this.#discardTimer = setTimeout(() => this.#discardTone(), (delay ?? timeLeft + longestDelay) * 1000);
    }

    this.#closeTimer = setTimeout(() => this.#close(), (timeLeft + silenceTime) * 1000);
  }

  #discardTone(): void {
    this.#attempt(() => this.#voice?.discard());
    this.#voice = undefined;
  }

  #close(): void {
    this.#isOpen = false;
    this.#discardTone();
    this.#attempt(() => this.#context?.suspend().catch(() => {}));
  }
}
