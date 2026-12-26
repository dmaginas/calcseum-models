import { digits, El531thNumber, powerOfTen } from './el531th-number';

/** The most digits of a time in the display. */
export const maxTimeDigits = 8;

/** The first time that is too large, in degrees. */
const limit = 10_000;
const secondsPerDegree = 3600;

/** The last digit of the smallest time is at 10^-22. */
const scale = 30;

/** 0°0'0.00001" */
const smallest = El531thNumber.fromRatio(1n, BigInt(secondsPerDegree), -5);

/**
 * A time or an angle in degrees, minutes, and seconds, without its sign, as the display shows it. `places` are the
 * digits of the seconds after the decimal point, without zeros at their end.
 */
export class Sexagesimal {
  readonly degrees: number;
  readonly minutes: number;
  readonly seconds: number;
  readonly places: string;

  constructor(degrees: number, minutes: number, seconds: number, places: string) {
    this.degrees = degrees;
    this.minutes = minutes;
    this.seconds = seconds;
    this.places = places;
  }

  /** The value in degrees, rounded to 14 digits. */
  get number(): El531thNumber {
    const seconds = BigInt(`${(this.degrees * 60 + this.minutes) * 60 + this.seconds}${this.places}`);
    return El531thNumber.fromRatio(seconds, BigInt(secondsPerDegree), -this.places.length);
  }

  /** Table [16]; 0 is allowed too. */
  static isInRange(number: El531thNumber): boolean {
    if (number.isZero) {
      return true;
    }

    const isTooSmall = number.exponent < smallest.exponent
      || (number.exponent === smallest.exponent && number.mantissa < smallest.mantissa);
    return !isTooSmall && number.exponent < 4;
  }

  /**
   * Splits a number inside the range. The seconds are rounded to the digits that are left, and 60 of them carry; only
   * just below the limit they are cut.
   */
  static fromNumber(number: El531thNumber): Sexagesimal {
    const scaled = number.mantissa * BigInt(secondsPerDegree) * powerOfTen(scale + number.exponent - (digits - 1));
    let seconds = Number(scaled / powerOfTen(scale));
    const rest = scaled % powerOfTen(scale);
    const places = maxTimeDigits - countDigits(Math.trunc(seconds / secondsPerDegree))
      - countDigits(Math.trunc(seconds / 60) % 60) - countDigits(seconds % 60);
    const unit = powerOfTen(scale - places);
    let rounded = (rest + unit / 2n) / unit;
    if (rounded === powerOfTen(places)) {
      rounded = 0n;
      seconds += seconds + 1 < limit * secondsPerDegree ? 1 : 0;
    }

    return new Sexagesimal(
      Math.trunc(seconds / secondsPerDegree), Math.trunc(seconds / 60) % 60, seconds % 60,
      rounded === 0n ? '' : rounded.toString().padStart(places, '0').replace(/0+$/, ''));
  }
}

const countDigits = (value: number): number => String(value).length;
