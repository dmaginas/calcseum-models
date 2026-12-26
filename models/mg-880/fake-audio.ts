/** A tone that the fake of the browser got: its frequency at the start, and its times in seconds of the context. */
export interface FakeSound {
  frequency: number;
  start: number;
  end: number;
}

export interface FakeAudio {
  /** False stands for a browser that does not allow sound: `resume` then never answers. */
  isAllowed: boolean;

  /** Without a device, or if the browser refuses the sound output, the constructor throws. */
  isBroken: boolean;

  /** The number of contexts, of calls of `resume`, and of calls of `suspend`. */
  contexts: number;
  resumes: number;
  suspends: number;

  readonly state: string;

  /** The tones that were not taken back before their start, in the order in which they came. */
  readonly sounds: FakeSound[];

  /** What is heard now, with its volume from 0 to 1: `500 100%`. Two tones are separated by a comma. */
  hear(): string;
}

/**
 * Replaces the sound output of the browser by one that only records, and whose time is that of `performance.now`. A test in
 * the browser hands this function over as text, so it uses nothing from outside.
 */
export function installFakeAudio(): FakeAudio {
  type Change = { time: number; value: number; isRamp: boolean };

  class Parameter {
    changes: Change[] = [];

    setValueAtTime(value: number, time: number): void {
      this.changes.push({ time, value, isRamp: false });
    }

    linearRampToValueAtTime(value: number, time: number): void {
      this.changes.push({ time, value, isRamp: true });
    }

    cancelScheduledValues(time: number): void {
      this.changes = this.changes.filter((change) => change.time < time);
    }

    read(time: number): number {
      let value = 1;
      let last = 0;
      for (const change of this.changes) {
        if (change.time > time) {
          return change.isRamp ? value + ((change.value - value) * (time - last)) / (change.time - last) : value;
        }

        value = change.value;
        last = change.time;
      }

      return value;
    }
  }

  class Node {
    next: Node | undefined;
    gain = new Parameter();

    connect(next: Node): Node {
      this.next = next;
      return next;
    }

    disconnect(): void {
      this.next = undefined;
    }

    /** The volume at the end of the chain. Without a connection, nothing arrives. */
    read(time: number): number {
      return this.gain.read(time) * (this.next?.read(time) ?? 0);
    }
  }

  class Oscillator extends Node {
    type = 'sine';
    frequency = new Parameter();
    startTime = Infinity;
    stopTime = Infinity;

    start(time: number): void {
      this.startTime = time;
      oscillators.push(this);
    }

    stop(time = context?.currentTime ?? 0): void {
      this.stopTime = Math.max(time, context?.currentTime ?? 0);
    }
  }

  class Context {
    state = 'suspended';
    onstatechange: (() => void) | undefined;
    destination = Object.assign(new Node(), { read: () => 1 });
    #time = 0;
    #resumed = 0;

    constructor() {
      if (audio.isBroken) {
        throw new DOMException('no device', 'NotSupportedError');
      }

      audio.contexts++;
      context = this;
    }

    get currentTime(): number {
      return this.#time + (this.state === 'running' ? (performance.now() - this.#resumed) / 1000 : 0);
    }

    createGain = () => new Node();
    createOscillator = () => new Oscillator();

    resume(): Promise<void> {
      audio.resumes++;
      return audio.isAllowed ? Promise.resolve().then(() => this.#change('running')) : new Promise(() => {});
    }

    suspend(): Promise<void> {
      audio.suspends++;
      return Promise.resolve().then(() => this.#change('suspended'));
    }

    #change(state: string): void {
      if (state !== this.state) {
        this.#time = this.currentTime;
        this.#resumed = performance.now();
        this.state = state;
        this.onstatechange?.();
      }
    }
  }

  let context: Context | undefined;
  const oscillators: Oscillator[] = [];
  const audio: FakeAudio = {
    isAllowed: true,
    isBroken: false,
    contexts: 0,
    resumes: 0,
    suspends: 0,
    get state() {
      return context?.state ?? 'none';
    },
    get sounds() {
      return oscillators
        .filter(({ startTime, stopTime }) => stopTime > startTime)
        .map(({ frequency, startTime, stopTime }) => ({ frequency: frequency.read(startTime), start: startTime, end: stopTime }));
    },
    hear() {
      if (context?.state !== 'running') {
        return '';
      }

      const now = context.currentTime;
      return oscillators
        .filter(({ startTime, stopTime }) => startTime <= now && now < stopTime)
        .map((oscillator) => ({ pitch: oscillator.frequency.read(now), volume: Math.round(oscillator.read(now) * 500) }))
        .filter(({ volume }) => volume > 0)
        .map(({ pitch, volume }) => `${Math.round(pitch)} ${volume}%`) // A full volume uses a fifth of the range.
        .join(', ');
    },
  };
  Object.assign(globalThis, { AudioContext: Context, fakeAudio: audio });
  return audio;
}
