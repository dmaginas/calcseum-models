/** The size of the drawing area: 10 units for each millimetre of the original (ti30x-look.md, Drawing area). */
export const drawingSize = { width: 800, height: 1702 };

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

/** The radius of all corners, or of the upper left, upper right, lower right, and lower left one. */
export type Radii = number | readonly [number, number, number, number];

/** The window of the display. */
export const displayWindow: Box = { x: 103, y: 364.5, width: 594, height: 243.5 };

export function deflate({ x, y, width, height }: Box, distance: number): Box {
  return { x: x + distance, y: y + distance, width: width - 2 * distance, height: height - 2 * distance };
}

export const center = ({ x, y, width, height }: Box): Point => ({ x: x + width / 2, y: y + height / 2 });

/** A box of this size around the centre of another one. */
export function centerBox(outer: Box, width: number, height: number): Box {
  const { x, y } = center(outer);
  return { x: x - width / 2, y: y - height / 2, width, height };
}

/** A number in a path. */
export const format = (number: number) => String(Math.round(number * 1000) / 1000);

/** A closed shape through these corners. */
export const polygon = (...corners: Point[]): string => `${polyline(...corners)} Z`;

/** An open line through these corners. */
export const polyline = (...corners: Point[]): string =>
  corners.map(({ x, y }, i) => `${i === 0 ? 'M' : 'L'} ${format(x)},${format(y)}`).join(' ');

/** A rectangle with round corners, as a path, so that it can be a part of a larger one. */
export function roundedRect({ x, y, width, height }: Box, radii: Radii = 0): string {
  const [right, bottom] = [x + width, y + height];
  if (radii === 0) {
    return polygon({ x, y }, { x: right, y }, { x: right, y: bottom }, { x, y: bottom });
  }

  const [upperLeft, upperRight, lowerRight, lowerLeft] = typeof radii === 'number' ? [radii, radii, radii, radii] : radii;
  const arc = (radius: number, toX: number, toY: number) =>
    `A ${format(radius)},${format(radius)} 0 0 1 ${format(toX)},${format(toY)}`;
  return [
    `M ${format(x + upperLeft)},${format(y)}`,
    `H ${format(right - upperRight)}`, arc(upperRight, right, y + upperRight),
    `V ${format(bottom - lowerRight)}`, arc(lowerRight, right - lowerRight, bottom),
    `H ${format(x + lowerLeft)}`, arc(lowerLeft, x, bottom - lowerLeft),
    `V ${format(y + upperLeft)}`, arc(upperLeft, x + upperLeft, y), 'Z',
  ].join(' ');
}

/** An ellipse around its centre, as a path. */
export function ellipse({ x, y }: Point, radiusX: number, radiusY: number): string {
  const arc = `A ${format(radiusX)},${format(radiusY)} 0 1 1`;
  return `M ${format(x - radiusX)},${format(y)} ${arc} ${format(x + radiusX)},${format(y)} ${arc} ${format(x - radiusX)},${format(y)} Z`;
}

/** The outline of the whole device. */
export const caseOutline = roundedRect({ x: 0, y: 0, ...drawingSize }, 99);
