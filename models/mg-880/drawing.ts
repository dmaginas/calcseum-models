/** The size of the drawing area: 10 units for each millimetre of the original (mg880-look.md). */
export const drawingSize = { width: 680, height: 1140 };

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function deflate({ x, y, width, height }: Box, distance: number): Box {
  return { x: x + distance, y: y + distance, width: width - 2 * distance, height: height - 2 * distance };
}

/** The colour of the lines and of the dark labels. */
export const dark = '#2A2B2A';

/** The colour of the labels on the keys, the ovals, and the badge. */
export const light = '#F2F2EE';
