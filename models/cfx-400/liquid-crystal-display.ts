import type { Cfx400Display, KeyPosition, TimePart } from './display';
import { type Box, circle, rectangle } from './drawing';
import { type LabelPart, type LetterStyle, line, sans, shape, textIn, write } from './label-part';
import { across, createCharacter, findLitSegments, type SegmentCharacter } from './segment-character';

/**
 * Which parts of the LCD are lit, and their places (cfx400-look.md, Display), as LiquidCrystalDisplay.cs of Calcseum; unlit
 * segments are invisible. All places are in the units of cfx400-look.md.
 */

/** The LCD, and its indicator row with its slightly darker shade (own choice: no line below it). */
export const pane: Box = { x: 57, y: 39, width: 226, height: 113 };
export const indicatorRow: Box = { x: 57, y: 39, width: 226, height: 23 };

/** cfx400-look.md, Colours. The light is a warm yellow, own choice, as no source shows it. */
export const displayColors = {
  segment: '#3A3B33',
  dark: { pane: '#DADBC8', indicatorRow: '#CFCDB4' },
  lit: { pane: '#F5DC82', indicatorRow: '#EACB68' },
} as const;

/** A lit part of the display. */
export interface LitPart extends LabelPart {
  /**
   * Where it is: `day-0`, `day-1`; `date-0` to `date-3`; `time-0` to `time-5`; `digit-0` to `digit-7`; `error`; or a sign of
   * its own, such as `dash`, `minus`, `colon`, `point-7`, `half`, `unit`, `split`, `signal`, `alarm`, `memory`, `constant`.
   */
  place: string;

  /** The segment of a character, else undefined. */
  segment?: string;
}

const letters: LetterStyle = { font: sans, stroke: 0.5 };

const createRow = (centers: readonly number[], y: number, width: number, height: number, stroke: number) =>
  centers.map((center) => createCharacter({ x: center - width / 2, y, width, height }, stroke));

/** The two characters of the day and of the mode, both 17 wide, the second centred on x 118.5: own choice. */
const dayCharacters = [80, 110].map((x) => createCharacter({ x, y: 70.5, width: 17, height: 23 }, 2.2, true));

/** Month and date, or the two digits of the exponent at the places of the date. */
const dateDigits = createRow([198, 214.5, 240, 258.5], 70.5, 14, 23, 2.6);

const timeDigits = createRow([84, 115.5, 159.5, 190.5, 236.5, 264], 106.5, 16, 37.5, 4.5);

/** The 8 places of the calculator, distance 21.4; the width of a segment is our own choice. */
const digitCenters = Array.from({ length: 8 }, (_, i) => 107 + 21.4 * i);
const digitTop = 101;
const digitBottom = 134;
const calculatorDigits = createRow(digitCenters, digitTop, 15, digitBottom - digitTop, 3.5);

/** The `E` of an error at the left of the lower row, over the place of the minus: own choice. */
const errorCharacter = createCharacter({ x: 68, y: 101, width: 12, height: 33 }, 2.6);

/**
 * The short dash between month and date, and the minus of the exponent: x 227–234 at y 82, moved 1 to the left so that it
 * does not touch the digit after it (own choice).
 */
const dash: LitPart = { place: 'dash', ...shape(across(226, 233, 82, 2.6)) };

/** The minus left of the digits (M p. 7). */
const minus: LitPart = { place: 'minus', ...shape(across(72, 79, 117, 3.5)) };

const createSquares = (place: string, x: number, size: number, ...centers: number[]): LitPart[] =>
  centers.map((y) => ({ place, ...shape(rectangle({ x: x - size / 2, y: y - size / 2, width: size, height: size })) }));

const colon = createSquares('colon', 137, 3.5, 116, 133);

/** The colon of the current time in the alarm mode, in the place of the dash: its size is our own choice. */
const smallColon = createSquares('small-colon', 229.5, 2.6, 77, 87);

/** A word of the indicator row around its centre, 6 high. */
const word = (place: string, centerX: number, text: string): LitPart[] =>
  write(centerX, 53, 6, 30, { text, style: letters }).map((part) => ({ place, ...part }));

const halves: Partial<Record<string, LitPart[]>> = { AM: word('half', 96, 'AM'), PM: word('half', 96, 'PM') };

/** The angle unit, or in the base-n mode the base in its place (decided 2026-12-28). */
const units = Object.fromEntries((['Deg', 'Rad', 'Gra', 'Dec', 'Bin', 'Oct', 'Hex'] as const)
  .map((name) => [name, word('unit', 127, name.toUpperCase())]));

const split = word('split', 203, 'SPLIT');

/** The bell of our own drawing: its body with the rim, and the clapper below. */
const signal: LitPart[] = [
  shape('M 232 52.7 L 233.2 51.2 V 48.3 C 233.2 46.754 234.454 45.5 236 45.5 C 237.546 45.5 238.8 46.754 238.8 48.3 V 51.2 L 240 52.7 Z'),
  shape(circle({ x: 236, y: 53.5 }, 1)),
].map((part) => ({ place: 'signal', ...part }));

/** The five bars, each a little bent as in `)))))`. */
const alarm: LitPart[] = Array.from({ length: 5 }, (_, i) => {
  const x = Math.round((243.2 + 3.7 * i) * 10) / 10;
  return { place: 'alarm', ...shape(`M ${x} 45.5 Q ${x + 2.4} 50 ${x} 54.5`, 1.2, false) };
});

const memory: LitPart = { place: 'memory', ...textIn('M', letters, { x: 75, y: 69, width: 5, height: 7 }) };
const constant: LitPart = { place: 'constant', ...textIn('K', letters, { x: 75, y: 82, width: 5, height: 6 }) };

/** The key function indicator: a box of four quarters (M p. 7) with the word KEY below it. */
const keyBox: Box = { x: 154, y: 68, width: 29, height: 15 };
const keyFrame: LitPart[] = [
  { place: 'key-box', ...shape(rectangle(keyBox), 0.8, false) },
  ...write(168.5, 91, 5, 29, { text: 'KEY', style: letters }).map((part) => ({ place: 'key-word', ...part })),
];

/** One quarter is lit. */
function createQuarter(position: KeyPosition): LitPart {
  const [width, height] = [keyBox.width / 2, keyBox.height / 2];
  const x = keyBox.x + (position === 'F2' || position === 'Inv' ? width : 0);
  const y = keyBox.y + (position === 'Home' || position === 'Inv' ? height : 0);
  const inset = 1.4;
  return {
    place: 'key-quarter', segment: position,
    ...shape(rectangle({ x: x + inset, y: y + inset, width: width - 2 * inset, height: height - 2 * inset })),
  };
}

const quarters: Readonly<Record<KeyPosition, LitPart>> = {
  Home: createQuarter('Home'), F1: createQuarter('F1'), F2: createQuarter('F2'), Inv: createQuarter('Inv'),
};

/** The digits of a text, right-aligned in the places, and the marks after each digit. */
export function arrange(text: string, places: number): { place: number; digit: string; marks: string }[] {
  const pieces: { digit: string; marks: string }[] = [];
  for (const character of text) {
    const last = pieces.at(-1);
    if (last && '.°′'.includes(character)) {
      last.marks += character;
    } else {
      pieces.push({ digit: character, marks: '' });
    }
  }

  return pieces.map((piece, i) => ({ place: places - pieces.length + i, ...piece })).filter(({ place }) => place >= 0);
}

const lightSegments = (place: string, character: SegmentCharacter, segments: string): LitPart[] =>
  Array.from(segments, (segment) => ({ place, segment, ...shape(character[segment]!) }));

/** Digits right-aligned in the places from `first` to before `end`. */
function lightDigits(name: string, digits: readonly SegmentCharacter[], text: string, first: number, end: number): LitPart[] {
  return arrange(text, end - first).flatMap(({ place, digit }) =>
    lightSegments(`${name}-${first + place}`, digits[first + place]!, findLitSegments(digit)));
}

/** The two characters of the day or of the mode name, at the left of the upper row. */
const lightDay = (text: string): LitPart[] =>
  dayCharacters.flatMap((character, i) => lightSegments(`day-${i}`, character, findLitSegments(text[i]!, true)));

/** The point low after the digit; ° and ′ of °′″ ← small at the top (cfx400-behaviour.md, own choice). */
function lightMark(mark: string, place: number): LitPart {
  const x = digitCenters[place]! + 11;
  switch (mark) {
    case '.': return { place: `point-${place}`, ...shape(rectangle({ x: x - 1.5, y: digitBottom - 3, width: 3, height: 3 })) };
    case '°': return { place: `degree-${place}`, ...shape(circle({ x, y: digitTop + 2 }, 1.6), 1, false) };
    default: return { place: `minute-${place}`, ...line(1.3, { x: x + 0.8, y: digitTop }, { x: x - 0.6, y: digitTop + 5 }) };
  }
}

/** Hours and minutes in the lower row; the hidden one, if any, is left dark. */
function lightClock(clock: string, hidden?: TimePart): LitPart[] {
  const [hours, minutes] = clock.split(':') as [string, string];
  return [
    ...(hidden === 'Hour' ? [] : lightDigits('time', timeDigits, hours, 0, 2)),
    ...colon,
    ...(hidden === 'Minute' ? [] : lightDigits('time', timeDigits, minutes, 2, 4)),
  ];
}

/** The time; the hidden position, if any, is left dark in its place. */
function lightTime({ day, date, clock, seconds, half, setting }: NonNullable<Cfx400Display['time']>, hidesSetting: boolean): LitPart[] {
  const hidden = hidesSetting ? setting : undefined;
  const [month, dayOfMonth] = date.split('-') as [string, string];
  return [
    ...lightDay(day),
    ...(hidden === 'Month' ? [] : lightDigits('date', dateDigits, month, 0, 2)),
    dash,
    ...(hidden === 'Date' ? [] : lightDigits('date', dateDigits, dayOfMonth, 2, 4)),
    ...(halves[half] ?? []),
    ...(setting !== 'Year' ? lightClock(clock, hidden) : hidden === 'Year' ? [] : lightDigits('time', timeDigits, clock, 0, 4)),
    ...(hidden === 'Second' ? [] : lightDigits('time', timeDigits, seconds, 4, 6)),
  ];
}

/** `AL`, the current time at the places of the date with a colon for the dash, and the alarm time (M p. 5). */
function lightAlarm({ now, clock, half, setting }: NonNullable<Cfx400Display['alarm']>, hidesSetting: boolean): LitPart[] {
  const [hours, minutes] = now.split(':') as [string, string];
  return [
    ...lightDay('AL'),
    ...lightDigits('date', dateDigits, hours, 0, 2),
    ...smallColon,
    ...lightDigits('date', dateDigits, minutes, 2, 4),
    ...(halves[half] ?? []),
    ...lightClock(clock, hidesSetting ? setting : undefined),
  ];
}

/** `ST`, the 1/100 s at the places of the day digits, and the measured time at those of the time (M p. 6). */
const lightStopwatch = ({ hundredths, clock, seconds, isSplit }: NonNullable<Cfx400Display['stopwatch']>): LitPart[] => [
  ...lightDay('ST'),
  ...lightDigits('date', dateDigits, hundredths, 2, 4),
  ...(isSplit ? split : []),
  ...lightClock(clock),
  ...lightDigits('time', timeDigits, seconds, 4, 6),
];

/** The number with its signs in a calculator mode. */
function lightCalculator({ digits, exponent, isError, hasMemory, hasConstant, unit, base }: Cfx400Display): LitPart[] {
  const isNegative = digits.startsWith('-');
  const hasMinus = exponent.startsWith('-');
  return [
    ...(hasMemory && !base ? [memory] : []),
    ...(hasConstant ? [constant] : []),
    ...units[base ?? unit]!,
    ...(hasMinus && !base ? [dash] : []),
    ...(base ? [] : lightDigits('date', dateDigits, hasMinus ? exponent.slice(1) : exponent, 2, 4)),
    ...(isError ? lightSegments('error', errorCharacter, findLitSegments('E')) : []),
    ...(isNegative ? [minus] : []),
    ...arrange(isNegative ? digits.slice(1) : digits, digitCenters.length).flatMap(({ place, digit, marks }) => [
      ...lightSegments(`digit-${place}`, calculatorDigits[place]!, findLitSegments(digit)),
      ...Array.from(marks, (mark) => lightMark(mark, place)),
    ]),
  ];
}

/**
 * All lit parts of the display.
 * @param hidesSetting The flashing position of the setting is dark: in the second half of each second.
 */
export function findLitParts(display: Cfx400Display, hidesSetting = false): LitPart[] {
  return [
    ...(display.isSignalOn ? signal : []),
    ...(display.isAlarmOn ? alarm : []),
    ...lightMode(display, hidesSetting),
  ];
}

function lightMode(display: Cfx400Display, hidesSetting: boolean): LitPart[] {
  const { time, alarm, stopwatch, position, modeName } = display;
  if (time) {
    return lightTime(time, hidesSetting);
  }

  if (alarm) {
    return lightAlarm(alarm, hidesSetting);
  }

  if (stopwatch) {
    return lightStopwatch(stopwatch);
  }

  return [...keyFrame, quarters[position], ...(modeName ? lightDay(modeName) : lightCalculator(display))];
}
