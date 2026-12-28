import { createSteadyTone, type Tone } from '../../shared/sound/tone';
import type { Mg880Key } from './key';

/** The highest score that the display can show. */
export const largestScore = 999_999;

const ufo = 'n';
const sights = '0123456789n';
const emptyDisplay = '        ';

/** The bars for no, one, two, and three lives. */
const lifeSigns = ' -=≡';

const stages = 2;
const roundsPerStage = 9;
const invadersPerRound = 16;
const shotsPerRound = 30;
const livesPerRound = 3;
const fieldSize = 6;
const ufoPoints = 300;

// All times are in milliseconds.

/** For the high score, `16-30`, and the score during a game. */
const showTime = 2000;
const shotDarkTime = 100;
const ufoDarkTime = 500;

// mg880-behaviour.md, Sound.
const startTone = createSteadyTone(1088, 0.03);
const hitTone = createSteadyTone(1088, 0.05);
const missTone = createSteadyTone(495, 0.03);
const ufoTone: Tone = [{ startFrequency: 2060, endFrequency: 1540, volume: 1, seconds: 0.4 }];
const lostLifeTone = createSteadyTone(736, 1.95);
const clearedRoundTone: Tone = ([[1, 0.21], [0, 0.22], [1, 0.43], [0, 0.22], [1, 0.43], [0, 0.22], [1, 0.21]] as const).map(
  ([volume, seconds]) => ({ startFrequency: 1088, endFrequency: 1088, volume, seconds }),
);

type Phase = 'off' | 'highScore' | 'invadersAndShots' | 'round' | 'lostLife' | 'clearedRound' | 'gameOver';

/** The game of the MG-880 (mg880-behaviour.md, Game). It has no clock: the time passes only in `advance`. */
export class Mg880Game {
  readonly #nextDigit: () => number;
  readonly #report: (tone: Tone) => void;

  #highScore: number;

  /** The invaders in the field from left to right. They stand without gaps. */
  #invaders: string[] = [];

  #phase: Phase = 'off';

  /** The time until the phase ends, or until the next step while a round runs. */
  #timeLeft = 0;

  /** While the display is dark, the time of the phase stands still. */
  #darkTimeLeft = 0;

  /** The tone of a score that appears when the display is lit again. */
  #nextTone: Tone | undefined;

  #stage = 1;
  #round = 1;
  #score = 0;

  #lives = 0;
  #shots = 0;
  #hits = 0;
  #digitSum = 0;
  #ufoIsNext = false;

  /** The place in `sights`. */
  #sight = 0;
  #invadersToCome = 0;

  /** The empty places on the right of the invaders. */
  #emptyPlaces = 0;

  /**
   * @param nextDigit Gives the next invader, 0 to 9. The UFOs do not come from here.
   * @param highScore The high score of earlier games.
   * @param report Gets each new tone at the moment when it starts.
   */
  constructor(nextDigit: () => number, highScore: number, report: (tone: Tone) => void) {
    this.#nextDigit = nextDigit;
    this.#highScore = Math.min(Math.max(highScore, 0), largestScore);
    this.#report = report;
  }

  get highScore(): number {
    return this.#highScore;
  }

  /** From GAME to AC, also while the end of a game is shown. Else the display belongs to the calculator. */
  get isOn(): boolean {
    return this.#phase !== 'off';
  }

  /** The sign `GAME OVER` at the top left of the display. */
  get isGameOver(): boolean {
    return this.#phase === 'gameOver' && !this.#isDark;
  }

  /**
   * The 8 positions; a decimal point belongs to the digit before it. The lives are `≡`, `=`, and `-` for three, two, and
   * one bar.
   */
  get display(): string {
    if (this.#isDark) {
      return emptyDisplay;
    }

    switch (this.#phase) {
      case 'off':
        return emptyDisplay;
      case 'highScore':
        return `  ${formatScore(this.#highScore)}`;
      case 'invadersAndShots':
        return `   ${invadersPerRound}-${shotsPerRound}`;
      case 'round':
        return `${sights[this.#sight]}${lifeSigns[this.#lives]}${this.#field}`;
      case 'lostLife':
        return `  ${formatScore(this.#score)}`;
      default:
        return `${this.#round}-${formatScore(this.#score)}`;
    }
  }

  /** The keys without a meaning in the game do nothing. */
  press(key: Mg880Key): void {
    if (key === 'AC') {
      this.#phase = 'off';
      this.#darkTimeLeft = 0;
      this.#nextTone = undefined;
    } else if (key === 'GAME' && (this.#phase === 'off' || this.#phase === 'gameOver')) {
      this.#startGame();
    } else if (key === '.' && this.#phase === 'round') {
      this.#sight = (this.#sight + 1) % sights.length;
    } else if (key === '+' && this.#phase === 'round') {
      this.#fire();
    }
  }

  /** Lets the time pass. A step that is due at the end of this time has come before the next key. */
  advance(milliseconds: number): void {
    let time = milliseconds;
    while (time > 0) {
      if (this.#isDark) {
        const part = Math.min(time, this.#darkTimeLeft);
        this.#darkTimeLeft -= part;
        time -= part;
        this.#reportNextTone();
      } else if (this.#phase === 'off' || this.#phase === 'gameOver') {
        return;
      } else {
        const part = Math.min(time, this.#timeLeft);
        this.#timeLeft -= part;
        time -= part;
        if (this.#timeLeft === 0) {
          this.#endPhase();
        }
      }
    }
  }

  /** For a short time after a shot. */
  get #isDark(): boolean {
    return this.#darkTimeLeft > 0;
  }

  get #field(): string {
    return (this.#invaders.join('') + ' '.repeat(this.#emptyPlaces)).padStart(fieldSize);
  }

  /** The seconds are 1.18 − 0.104 × (round − 1), equal in both stages (mg880-behaviour.md, Speed). */
  get #stepTime(): number {
    return 1180 - 104 * (this.#round - 1);
  }

  #endPhase(): void {
    switch (this.#phase) {
      case 'highScore':
        this.#show('invadersAndShots');
        break;
      case 'invadersAndShots':
        this.#startRound();
        break;
      case 'round':
        this.#makeStep();
        break;
      case 'lostLife':
        this.#startField();
        break;
      case 'clearedRound':
        this.#goToNextRound();
        break;
    }
  }

  #show(phase: Phase): void {
    this.#phase = phase;
    this.#timeLeft = showTime;
  }

  /** The tone starts together with the score: after the last shot, the display is dark first. */
  #playWithScore(tone: Tone): void {
    this.#nextTone = tone;
    this.#reportNextTone();
  }

  #reportNextTone(): void {
    const tone = this.#nextTone;
    if (!this.#isDark && tone) {
      this.#nextTone = undefined;
      this.#report(tone);
    }
  }

  #startGame(): void {
    this.#stage = 1;
    this.#round = 1;
    this.#score = 0;
    this.#darkTimeLeft = 0;
    this.#nextTone = undefined;
    this.#show('highScore');
    this.#report(startTone);
  }

  #goToNextRound(): void {
    this.#round++;
    if (this.#round > roundsPerStage) {
      this.#round = 1;
      this.#stage = (this.#stage % stages) + 1;
    }

    this.#startRound();
  }

  #startRound(): void {
    this.#lives = livesPerRound;
    this.#shots = 0;
    this.#hits = 0;
    this.#digitSum = 0;
    this.#ufoIsNext = false;
    this.#startField();
    this.#addInvader();
  }

  /** The field is empty. The invaders that were not hit come, also those that came before. */
  #startField(): void {
    this.#phase = 'round';
    this.#timeLeft = this.#stepTime;
    this.#sight = 0;
    this.#invaders = [];
    this.#invadersToCome = invadersPerRound - this.#hits;
    this.#emptyPlaces = this.#stage - 1; // In stage 2, the invaders appear one place further left.
  }

  #makeStep(): void {
    this.#timeLeft = this.#stepTime;
    if (this.#invaders.length + this.#emptyPlaces === fieldSize) {
      this.#loseLife();
    } else if (this.#invadersToCome > 0) {
      this.#addInvader();
    } else {
      this.#emptyPlaces++;
    }
  }

  #addInvader(): void {
    this.#invaders.push(this.#ufoIsNext ? ufo : sights[this.#nextDigit()]!);
    this.#ufoIsNext = false;
    this.#invadersToCome--;
  }

  #loseLife(): void {
    this.#lives--;
    if (this.#lives > 0) {
      this.#show('lostLife');
      this.#playWithScore(lostLifeTone);
    } else {
      this.#endGame();
    }
  }

  #fire(): void {
    this.#shots++;
    const target = this.#invaders.indexOf(sights[this.#sight]!);
    if (target >= 0) {
      this.#hit(target);
    } else {
      this.#darken(shotDarkTime);
      this.#report(missTone);
    }

    if (this.#hits === invadersPerRound) {
      this.#show('clearedRound');
      this.#playWithScore(clearedRoundTone);
    } else if (this.#shots === shotsPerRound) {
      this.#endGame();
    }
  }

  #hit(target: number): void {
    const place = this.#invaders.length - target + this.#emptyPlaces; // From the right, 1 to 6.
    let points = 10 * this.#stage * (fieldSize + 1 - place);
    const [invader] = this.#invaders.splice(target, 1);
    this.#hits++;
    if (invader === ufo) {
      points += ufoPoints;
      this.#darken(ufoDarkTime);
      this.#report(ufoTone);
    } else {
      this.#countDigit(Number(invader));
      this.#darken(shotDarkTime);
      this.#report(hitTone);
    }

    this.#score = Math.min(this.#score + points, largestScore);
  }

  /** A shot during a longer dark time does not shorten it. */
  #darken(time: number): void {
    this.#darkTimeLeft = Math.max(this.#darkTimeLeft, time);
  }

  /** Only a hit that changes the sum brings a UFO. It takes the place of the next invader, if one still comes. */
  #countDigit(digit: number): void {
    this.#digitSum += digit;
    this.#ufoIsNext ||= digit > 0 && this.#digitSum % 10 === 0;
  }

  #endGame(): void {
    this.#phase = 'gameOver';
    this.#highScore = Math.max(this.#highScore, this.#score);
    this.#playWithScore(lostLifeTone);
  }
}

function formatScore(score: number): string {
  return String(score).padStart(6, '0');
}
