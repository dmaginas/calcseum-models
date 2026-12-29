import { colors } from './colors';

/**
 * The shapes of the drawing (cfx400-look.md, Drawing area), as CaseDrawing.cs and Paint.cs of Calcseum. All places are in
 * the units of cfx400-look.md, 10 for each millimetre, if a comment does not say otherwise.
 */

/** x −22 to 362 of cfx400-look.md, because the buttons stand out at both sides. */
export const drawingSize = { width: 384, height: 425 };

/** Where x = 0 of cfx400-look.md is in the drawing. */
export const origin = 22;

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

/** The columns and rows of the grid of the keys (cfx400-look.md, Keys). */
export const gridColumns = [33, 101.5, 170, 238.5, 307] as const;
export const gridRows = [243, 281, 319.5, 357.5, 395.5] as const;

/** The upper part, the bar between the parts, and the lower part of the watch head. */
export const upperPart: Box = { x: 0, y: 0, width: 340, height: 191 };
export const bar: Box = { x: 10, y: 191, width: 320, height: 22 };
export const lowerPart: Box = { x: 0, y: 213, width: 340, height: 212 };

/** The colour strips at the right of the black panel, from the top down. */
export const strips: readonly { box: Box; color: string }[] = ([
  [41, 66, colors.cyan], [69, 95, colors.light], [100, 126, colors.cyan], [129, 155, colors.orange],
] as const).map(([top, bottom, color]) => ({ box: { x: 305, y: top, width: 6, height: bottom - top }, color }));

/** The small white squares beside the button names. */
export const squares: readonly Box[] = ([[46, 43], [46, 149], [298, 44], [298, 153]] as const)
  .map(([x, y]) => ({ x: x - 3.5, y: y - 3.5, width: 7, height: 7 }));

const format = (number: number) => String(Math.round(number * 1000) / 1000);

/** An open line through these corners. */
export const polyline = (...corners: Point[]): string =>
  corners.map(({ x, y }, i) => `${i === 0 ? 'M' : 'L'} ${format(x)},${format(y)}`).join(' ');

/** A closed shape through these corners. */
export const polygon = (...corners: Point[]): string => `${polyline(...corners)} Z`;

export const rectangle = ({ x, y, width, height }: Box): string =>
  polygon({ x, y }, { x: x + width, y }, { x: x + width, y: y + height }, { x, y: y + height });

/** A rectangle whose upper corners can have another radius than its lower ones. */
export function roundedRect({ x, y, width, height }: Box, top: number, bottom: number): string {
  const [right, end] = [x + width, y + height];
  const corner = (radius: number, endX: number, endY: number) =>
    radius > 0 ? ` A ${format(radius)},${format(radius)} 0 0 1 ${format(endX)},${format(endY)}` : '';
  return (
    `M ${format(x + top)},${format(y)} H ${format(right - top)}${corner(top, right, y + top)} ` +
    `V ${format(end - bottom)}${corner(bottom, right - bottom, end)} ` +
    `H ${format(x + bottom)}${corner(bottom, x, end - bottom)} V ${format(y + top)}${corner(top, x + top, y)} Z`
  );
}

/** A circle around its centre, of four curves. */
export function circle({ x, y }: Point, radius: number): string {
  const pull = radius * 0.5522847;
  const quarter = (x1: number, y1: number, x2: number, y2: number, endX: number, endY: number) =>
    ` C ${[x1, y1, x2, y2, endX, endY].map(format).join(' ')}`;
  return (
    `M ${format(x - radius)} ${format(y)}` +
    quarter(x - radius, y - pull, x - pull, y - radius, x, y - radius) +
    quarter(x + pull, y - radius, x + radius, y - pull, x + radius, y) +
    quarter(x + radius, y + pull, x + pull, y + radius, x, y + radius) +
    quarter(x - pull, y + radius, x - radius, y + pull, x - radius, y) + ' Z'
  );
}

/** The silver line 5 inside the black panel, 1.5 wide; on the right side the colour strips replace it. */
export const silverLine = 'M 307.25,29 A 12.25,12.25 0 0 0 295,16.75 H 45 A 12.25,12.25 0 0 0 32.75,29 V 157 ' +
  'A 12.25,12.25 0 0 0 45,169.25 H 295 A 12.25,12.25 0 0 0 307.25,157';
