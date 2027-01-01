import { lazy } from './lazy';
import type { NumberBase } from './number-base';
import { type AngleUnit, type Notation, NumberFormat } from './number-format';

/** The rows of the MODE menu (p. 4): four on the first page, two on the second. */

/**
 * The format of complex results of the row Complex of the MODE menu (p. 4, 59): with Real, REAL, √ of a negative number
 * gives Domain, and a complex result is shown as a+bi (Own choices of story 5); Rectangular is a+bi, and Polar is r∠θ
 * with the angle in the set unit.
 */
export type ComplexFormat = 'Real' | 'Rectangular' | 'Polar';

/** What the MODE menu sets. */
export interface ModeSettings {
  readonly angle: AngleUnit;
  readonly format: NumberFormat;

  /** CLASSIC is set: entries and results stand in one line each (p. 5). */
  readonly isClassic: boolean;

  /** The format of complex results. */
  readonly complex: ComplexFormat;

  /** The base in which numbers are read and results are shown (p. 5). */
  readonly base: NumberBase;
}

export interface ModeItem {
  readonly label: string;

  /** The item is inverted with these settings. */
  readonly isSet: (settings: ModeSettings) => boolean;

  /** What enter makes of the settings. */
  readonly set: (settings: ModeSettings) => ModeSettings;
}

/** The rows of the first page. */
export const firstPageRows = 4;

/** DEGREE, NORMAL, FLOAT, REAL, DEC, and MATHPRINT (p. 4, 11). */
export const defaultSettings = (): ModeSettings =>
  ({ angle: 'Degree', format: NumberFormat.default, isClassic: false, complex: 'Real', base: 'Decimal' });

export const rows = lazy((): readonly (readonly ModeItem[])[] => [
  [angle('DEGREE', 'Degree'), angle('RADIAN', 'Radian'), angle('GRADIAN', 'Gradian')],
  [notation('NORMAL', 'Normal'), notation('SCI', 'Scientific'), notation('ENG', 'Engineering')],
  [decimals('FLOAT', null), ...Array.from({ length: 10 }, (_, count) => decimals(`${count}`, count))],
  [complex('REAL', 'Real'), complex('a+bi', 'Rectangular'), complex('r∠θ', 'Polar')],
  [base('DEC', 'Decimal'), base('HEX', 'Hexadecimal'), base('BIN', 'Binary'), base('OCT', 'Octal')],
  [entryForm('MATHPRINT', false), entryForm('CLASSIC', true)],
]);

const angle = (label: string, unit: AngleUnit): ModeItem => ({
  label,
  isSet: (settings) => settings.angle === unit,
  set: (settings) => ({ ...settings, angle: unit }),
});

const notation = (label: string, value: Notation): ModeItem => ({
  label,
  isSet: (settings) => settings.format.notation === value,
  set: (settings) => ({ ...settings, format: settings.format.with({ notation: value }) }),
});

const decimals = (label: string, count: number | null): ModeItem => ({
  label,
  isSet: (settings) => settings.format.decimals === count,
  set: (settings) => ({ ...settings, format: settings.format.with({ decimals: count }) }),
});

const complex = (label: string, format: ComplexFormat): ModeItem => ({
  label,
  isSet: (settings) => settings.complex === format,
  set: (settings) => ({ ...settings, complex: format }),
});

const entryForm = (label: string, isClassic: boolean): ModeItem => ({
  label,
  isSet: (settings) => settings.isClassic === isClassic,
  set: (settings) => ({ ...settings, isClassic }),
});

const base = (label: string, value: NumberBase): ModeItem => ({
  label,
  isSet: (settings) => settings.base === value,
  set: (settings) => ({ ...settings, base: value }),
});
