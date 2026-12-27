/** What the display shows. The drawing needs no rules of the calculator. */
export interface El531thDisplay {
  /**
   * The visible part of the upper line, up to 12 characters. `-` is the sign of a number, `−` the operation, and `⁻` is
   * ⁻¹ and `ẋ` is x̄ in one place.
   */
  readonly equation: string;

  /** The place of the cursor in the upper line, from 0; null without a cursor. */
  readonly cursorPlace: number | null;

  readonly cursorForm: CursorForm;

  /**
   * The lower line, right-justified in 11 places: a sign and 10 digits. In a fraction, `r` stands between the numbers.
   * The marks of `numberMarks` belong to the digit before them. In a number base, the digits above 9 are `A`, `b`,
   * `C`, `d`, `E`, and `F`, and there are no marks.
   */
  readonly number: string;

  /** Two digits with a sign before them if it is negative, or empty. */
  readonly exponent: string;

  /** The lit signs, flags of `DisplaySigns`. */
  readonly signs: number;
}

export const equationPlaces = 12;
export const numberPlaces = 11;

/**
 * The characters of the lower line without a place of their own: a decimal point, the high stroke `'` between
 * thousands, and the marks for degrees, minutes, and seconds. The mark for minutes is not the high stroke.
 */
export const numberMarks = ".'°′\"";

/**
 * The form of the cursor shows what a key does with the symbol at the cursor. It covers one place: of `ANS` and of a
 * menu item, the first character. `Insert` is a triangle, `Overwrite` a rectangle, also on the selected item of a menu.
 */
export type CursorForm = 'Insert' | 'Overwrite';

/** The signs around the two lines, as flags. */
export const DisplaySigns = {
  None: 0,
  /** ← : a part of the equation is hidden on the left. */
  MoreLeft: 1,
  /** → : a part of the equation is hidden on the right. */
  MoreRight: 2,
  /** ▲ */
  MoreAbove: 4,
  /** ▼ */
  MoreBelow: 8,
  /** 2ndF */
  SecondFunction: 16,
  Fix: 32,
  Sci: 64,
  Eng: 128,
  Deg: 256,
  Rad: 512,
  Grad: 1024,
  /** HYP: the next key is a hyperbolic function. */
  Hyperbolic: 2048,
  /** ALPHA: the next key is a memory. */
  Alpha: 4096,
  /** M: the memory M is not 0. */
  Memory: 8192,
  /** b: the numbers are binary. */
  Binary: 16384,
  /** P: they are pental. */
  Pental: 32768,
  /** o: they are octal. */
  Octal: 65536,
  /** H: they are hexadecimal. */
  Hexadecimal: 131072,
  /** STAT: the statistics mode is on. */
  Statistics: 262144,
} as const;

export type DisplaySign = keyof typeof DisplaySigns;

/** Whether a sign is lit. */
export const hasSign = (display: Pick<El531thDisplay, 'signs'>, sign: DisplaySign): boolean =>
  (display.signs & DisplaySigns[sign]) !== 0;
