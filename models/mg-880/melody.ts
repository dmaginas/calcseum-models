import { createSteadyTone, silence, type Tone } from '../../shared/sound/tone';
import { createFadingTone } from './fading-tone';
import type { Mg880Key } from './key';

const lowDo = 500;
const lowRe = 564;
const mi = 632;
const fa = 672;
const sol = 752;

/** In the song, the frequency of a rest. */
const rest = 0;

/** The volumes of a note, from 100 % to 30 %. */
const volumesPerNote = 8;

// All times are in milliseconds.
const keyStepTime = 110;
const beatTime = 273;

const blip = createSteadyTone(1088, 0.03);

const keyFrequencies: ReadonlyMap<Mg880Key, number> = new Map([
  ['.', 420], ['0', 472], ['1', lowDo], ['2', lowRe], ['3', mi], ['4', fa], ['5', sol], ['6', 840], ['7', 944], ['8', 1008],
  ['9', 1128],
]);

/** "When the Saints Go Marching In", a traditional song: 64 beats. */
const song: readonly (readonly [frequency: number, beats: number])[] = [
  [lowDo, 1], [mi, 1], [fa, 1], [sol, 2], [rest, 3],
  [lowDo, 1], [mi, 1], [fa, 1], [sol, 2], [rest, 3],
  [lowDo, 1], [mi, 1], [fa, 1], [sol, 2], [mi, 2], [lowDo, 2], [mi, 2], [lowRe, 5],
  [mi, 1], [mi, 1], [lowRe, 1], [lowDo, 4], [mi, 2], [sol, 2], [sol, 1], [fa, 5],
  [mi, 1], [fa, 1], [sol, 2], [mi, 2], [lowDo, 2], [lowRe, 2], [lowDo, 5],
];

/** The notes and the song (mg880-behaviour.md, Melody mode). It has no clock: the time passes only in `advance`. */
export class Mg880Melody {
  readonly #report: (tone: Tone) => void;

  /** The key whose note sounds until it goes up. */
  #heldKey: Mg880Key | undefined;

  #isSongPlaying = false;

  /** The place in the song, and how much of its note or rest is over. */
  #songPlace = 0;
  #elapsed = 0;

  /** @param report Gets each new tone at the moment when it starts. */
  constructor(report: (tone: Tone) => void) {
    this.#report = report;
  }

  static isNoteKey(key: Mg880Key): boolean {
    return keyFrequencies.has(key);
  }

  get isSongPlaying(): boolean {
    return this.#isSongPlaying;
  }

  /** The rest of the note that the song plays now. */
  get songTone(): Tone {
    const [frequency, beats] = song[this.#songPlace]!;
    return this.#isSongPlaying && frequency !== rest
      ? createFadingTone(frequency, (beatTime * beats) / volumesPerNote, this.#elapsed)
      : silence;
  }

  /** A note key plays its note, each other key a short blip. */
  pressKey(key: Mg880Key): void {
    const frequency = keyFrequencies.get(key);
    this.#isSongPlaying = false;
    this.#heldKey = frequency === undefined ? undefined : key;
    this.#report(frequency === undefined ? blip : createFadingTone(frequency, keyStepTime));
  }

  /** Only the key that was pressed last can end its note. */
  releaseKey(key: Mg880Key): void {
    if (key === this.#heldKey) {
      this.stop();
    }
  }

  startSong(): void {
    this.#heldKey = undefined;
    this.#isSongPlaying = true;
    this.#goTo(0);
  }

  /** Ends the song and each tone. */
  stop(): void {
    this.#heldKey = undefined;
    this.#isSongPlaying = false;
    this.#report(silence);
  }

  /** Lets the time pass, in milliseconds. Only the song needs it. */
  advance(milliseconds: number): void {
    let time = milliseconds;
    while (this.#isSongPlaying && time > 0) {
      const timeLeft = beatTime * song[this.#songPlace]![1] - this.#elapsed;
      if (time < timeLeft) {
        this.#elapsed += time;
        return;
      }

      time -= timeLeft;
      this.#goTo((this.#songPlace + 1) % song.length);
    }
  }

  #goTo(songPlace: number): void {
    this.#songPlace = songPlace;
    this.#elapsed = 0;
    this.#report(this.songTone);
  }
}
