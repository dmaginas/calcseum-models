/** The size of the drawing area: 10 units for each millimetre of the original (el531th-look.md, Drawing area). */
export const drawingSize = { width: 800, height: 1610 };

/** The outline of the whole device. */
export const caseOutline =
  'M 78,7 Q 400,-7 722,7 C 765,9 800,44 800,87 V 1523 C 800,1566 765,1601 722,1603 ' +
  'Q 400,1617 78,1603 C 35,1601 0,1566 0,1523 V 87 C 0,44 35,9 78,7 Z';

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

/** The window of the LCD. */
export const displayWindow: Box = { x: 86, y: 203, width: 628, height: 208 };

export function deflate({ x, y, width, height }: Box, distance: number): Box {
  return { x: x + distance, y: y + distance, width: width - 2 * distance, height: height - 2 * distance };
}

export const center = ({ x, y, width, height }: Box): Point => ({ x: x + width / 2, y: y + height / 2 });

/** A box of this size around the centre of another one. */
export function centerBox(outer: Box, width: number, height: number): Box {
  const { x, y } = center(outer);
  return { x: x - width / 2, y: y - height / 2, width, height };
}

const format = (number: number) => String(Math.round(number * 1000) / 1000);

/** A closed shape through these corners. */
export const polygon = (...corners: Point[]): string => `${polyline(...corners)} Z`;

/** An open line through these corners. */
export const polyline = (...corners: Point[]): string =>
  corners.map(({ x, y }, i) => `${i === 0 ? 'M' : 'L'} ${format(x)},${format(y)}`).join(' ');

/** A rectangle with round corners, as a path, so that it can be a part of a larger one. */
export function roundedRect({ x, y, width, height }: Box, radius = 0): string {
  const r = Math.min(radius, width / 2, height / 2);
  if (r <= 0) {
    return polygon({ x, y }, { x: x + width, y }, { x: x + width, y: y + height }, { x, y: y + height });
  }

  const [left, top, right, bottom] = [x, y, x + width, y + height].map(format);
  const arc = `A ${format(r)},${format(r)} 0 0 1`;
  return (
    `M ${format(x + r)},${top} H ${format(x + width - r)} ${arc} ${right},${format(y + r)} ` +
    `V ${format(y + height - r)} ${arc} ${format(x + width - r)},${bottom} H ${format(x + r)} ` +
    `${arc} ${left},${format(y + height - r)} V ${format(y + r)} ${arc} ${format(x + r)},${top} Z`
  );
}

/** An ellipse around its centre, as a path. */
export function ellipse({ x, y }: Point, radiusX: number, radiusY: number): string {
  const arc = `A ${format(radiusX)},${format(radiusY)} 0 1 1`;
  return `M ${format(x - radiusX)},${format(y)} ${arc} ${format(x + radiusX)},${format(y)} ${arc} ${format(x - radiusX)},${format(y)} Z`;
}
