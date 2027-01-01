import { type Box, center, format, type Point } from './drawing';
import type { Ti30xKey } from './key';

/**
 * The arrow pad: one cap whose diagonals divide it into the four arrow keys (ti30x-look.md, Keys). CaseDrawing draws the
 * whole cap, so that no seam shows between the keys.
 */
export const pad: Box = { x: 490, y: 700, width: 199, height: 149 };
export const padRadius = 21;

export type ArrowKey = 'Left' | 'Right' | 'Up' | 'Down';

export const isArrow = (key: Ti30xKey): key is ArrowKey => key === 'Left' || key === 'Right' || key === 'Up' || key === 'Down';

/** The bounds of the triangle between the centre of the pad and one side. */
export function findQuarterArea(key: ArrowKey): Box {
  const { x, y, width, height } = pad;
  switch (key) {
    case 'Left': return { x, y, width: width / 2, height };
    case 'Right': return { x: x + width / 2, y, width: width / 2, height };
    case 'Up': return { x, y, width, height: height / 2 };
    case 'Down': return { x, y: y + height / 2, width, height: height / 2 };
  }
}

/** The quarter of the pad with its parts of the round corners: where the mouse presses this key. */
export function findQuarter(key: ArrowKey): string {
  const { x: middleX, y: middleY } = center(pad);
  const straightX = pad.width / 2 - padRadius;
  const straightY = pad.height / 2 - padRadius;
  const corner = cutCorner();

  /** Of the upper or the left quarter; the other two are its images on the other side. */
  const points: Point[] = key === 'Up' || key === 'Down'
    ? [{ x: -corner.x, y: -corner.y }, { x: -straightX, y: -pad.height / 2 }, { x: straightX, y: -pad.height / 2 }, { x: corner.x, y: -corner.y }]
    : [{ x: -corner.x, y: corner.y }, { x: -pad.width / 2, y: straightY }, { x: -pad.width / 2, y: -straightY }, { x: -corner.x, y: -corner.y }];
  const side = key === 'Up' || key === 'Left' ? 1 : -1;
  const [start, lineStart, lineEnd, end] = points.map(({ x, y }) => `${format(middleX + side * x)},${format(middleY + side * y)}`);
  const arc = `A ${padRadius},${padRadius} 0 0 1`;
  return `M ${format(middleX)},${format(middleY)} L ${start} ${arc} ${lineStart} L ${lineEnd} ${arc} ${end} Z`;
}

/** Where the diagonal leaves the pad in its round corner, from the centre of the pad. */
function cutCorner(): Point {
  const length = Math.hypot(pad.width, pad.height);
  const [directionX, directionY] = [pad.width / length, pad.height / length];
  const [x, y] = [pad.width / 2 - padRadius, pad.height / 2 - padRadius];
  const along = x * directionX + y * directionY;
  const distance = along + Math.sqrt(along ** 2 - (x ** 2 + y ** 2 - padRadius ** 2));
  return { x: directionX * distance, y: directionY * distance };
}
