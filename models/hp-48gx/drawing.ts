/**
 * The measures of the drawing, in units of the drawing, as in CaseDrawing.cs and LiquidCrystalDisplay.cs of Calcseum
 * (hp48gx-look.md, Drawing area and Display). The names are those of the C# sources, so that a difference is easy to find.
 */
export const drawingSize = { width: 808, height: 1797 };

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

/** The outline of the whole device. */
export const caseOutline =
  'M 45,0 H 763 A 45,45 0 0 1 808,45 V 1699 C 808,1746 776,1779 728,1781 Q 404,1813 80,1781 ' +
  'C 32,1779 0,1746 0,1699 V 45 A 45,45 0 0 1 45,0 Z';

/** The front with the groove around it. */
export const grooveOutline =
  'M 57,33 H 763 A 17,17 0 0 1 780,50 V 1677 A 58,58 0 0 1 722,1735 H 98 A 58,58 0 0 1 40,1677 V 50 A 17,17 0 0 1 57,33 Z';

/** The front inside the groove. */
export const frontOutline =
  'M 60,36 H 757 A 15,15 0 0 1 772,51 V 1677 A 50,50 0 0 1 722,1727 H 95 A 50,50 0 0 1 45,1677 V 51 A 15,15 0 0 1 60,36 Z';

/** Light falls on the lower edge of the groove. */
export const grooveLight = 'M 42.5,1677 A 55.5,54.5 0 0 0 98,1731.5 H 721 A 55.5,54.5 0 0 0 776.5,1677';

export const stepHeight = 5;
export const menuBandTop = 643;

/** Where the lower, darker part of the front begins. */
export const lowerPartTop = 765;

/** The middle of the dark area at the top of the recess; the shadow around it reaches its soft edges. */
export const recessTop: Box = { x: 94, y: 169, width: 627, height: 1 };

/** The light slope below the display. */
export const slope = 'M 90,532 H 722 L 738,561 Q 744,572 733,572 H 86 Q 76,572 80,561 Z';

/** A box with a radius for each corner: top left, top right, bottom right, bottom left. */
export interface Field {
  box: Box;
  radii: readonly [number, number, number, number];
}

const field = (x: number, y: number, width: number, height: number, ...radii: number[]): Field =>
  ({ box: { x, y, width, height }, radii: [radii[0] ?? 0, radii[1] ?? 0, radii[2] ?? 0, radii[3] ?? 0] });

/** The light fields around the keys of the digits; only the outer corners are round. */
export const digitFields: readonly Field[] = [
  field(191, 1232, 139, 109, 6), field(337, 1232, 135, 109), field(478, 1232, 139, 109, 0, 6),
  field(191, 1347, 139, 112), field(337, 1347, 135, 112), field(478, 1347, 139, 112),
  field(191, 1464.5, 139, 109.5), field(337, 1464.5, 135, 109.5), field(478, 1464.5, 139, 109.5, 0, 0, 6),
];

/** The light field around the right shift key. */
export const shiftField: Field = field(59, 1464.5, 126, 109.5, 6, 0, 0, 6);

/** The glass of the display. */
export const displayArea: Box = { x: 87, y: 175, width: 638, height: 357 };

/** The size of a pixel as measured. */
export const pixelSize = 4.636;

/** A pixel that is so close to a whole number of screen pixels gets exactly this number (LiquidCrystalDisplay.cs). */
export const pixelTolerance = 0.01;

/** The picture of 131 × 64 pixels; its first pixel is at 13, 41 in the display. */
export const pictureArea: Box = { x: displayArea.x + 13, y: displayArea.y + 41, width: 131 * pixelSize, height: 64 * pixelSize };

/** The top of the annunciators above the picture; each is 22 high. */
export const annunciatorTop = displayArea.y + 11;

/** The colour of a dark pixel. */
export const darkColor = '#4A4D72';

/** A box as a share of the drawing, for an element that lies over it. */
export function toPercent({ x, y, width, height }: Box): Record<'left' | 'top' | 'width' | 'height', string> {
  const share = (value: number, whole: number) => `${(100 * value) / whole}%`;
  return {
    left: share(x, drawingSize.width),
    top: share(y, drawingSize.height),
    width: share(width, drawingSize.width),
    height: share(height, drawingSize.height),
  };
}

/**
 * The size of a pixel of the display in pixels of the screen, and whether it is a whole number. If it is within the
 * tolerance of a whole number, it gets exactly this number; else it stays as measured (hp48gx-look.md, Drawing area).
 * @param measured The measured size in pixels of the screen.
 */
export function findPixelSize(measured: number): { size: number; isWhole: boolean } {
  const whole = Math.round(measured);
  return whole >= 1 && Math.abs(measured - whole) <= pixelTolerance * whole
    ? { size: whole, isWhole: true }
    : { size: measured, isWhole: false };
}

const format = (number: number) => String(Math.round(number * 1000) / 1000);

/** A closed shape through these corners. */
export const polygon = (...corners: Point[]): string => `${polyline(...corners)} Z`;

/** An open line through these corners. */
export const polyline = (...corners: Point[]): string =>
  corners.map(({ x, y }, i) => `${i === 0 ? 'M' : 'L'} ${format(x)},${format(y)}`).join(' ');

/** A rectangle with a radius for each corner, as a path: top left, top right, bottom right, bottom left. */
export function roundedRect({ x, y, width, height }: Box, ...radii: number[]): string {
  const [topLeft = 0, topRight = topLeft, bottomRight = topLeft, bottomLeft = topLeft] = radii;
  const [right, bottom] = [x + width, y + height];
  const corner = (radius: number, endX: number, endY: number) =>
    radius > 0 ? ` A ${format(radius)},${format(radius)} 0 0 1 ${format(endX)},${format(endY)}` : '';
  return (
    `M ${format(x + topLeft)},${format(y)} H ${format(right - topRight)}${corner(topRight, right, y + topRight)} ` +
    `V ${format(bottom - bottomRight)}${corner(bottomRight, right - bottomRight, bottom)} ` +
    `H ${format(x + bottomLeft)}${corner(bottomLeft, x, bottom - bottomLeft)} ` +
    `V ${format(y + topLeft)}${corner(topLeft, x + topLeft, y)} Z`
  );
}

/** An ellipse around its centre, as a path. */
export function ellipse({ x, y }: Point, radiusX: number, radiusY: number): string {
  const arc = `A ${format(radiusX)},${format(radiusY)} 0 1 1`;
  return `M ${format(x - radiusX)},${format(y)} ${arc} ${format(x + radiusX)},${format(y)} ${arc} ${format(x - radiusX)},${format(y)} Z`;
}

export const center = ({ x, y, width, height }: Box): Point => ({ x: x + width / 2, y: y + height / 2 });

/** A box of this size around the centre of another one. */
export function centerBox(outer: Box, width: number, height: number): Box {
  const { x, y } = center(outer);
  return { x: x - width / 2, y: y - height / 2, width, height };
}

/** Where the canvas of the picture lies and how it draws its pixels, in pixels of the screen. */
export interface PicturePlace {
  /** The place and size of the canvas in pixels of the page, from the upper left corner of the picture as measured. */
  left: number;
  top: number;
  width: number;
  height: number;

  /** The size of the canvas in pixels of the screen. */
  canvasWidth: number;
  canvasHeight: number;

  /** Where the first pixel of the display begins in the canvas, and its size, in pixels of the screen. */
  offsetX: number;
  offsetY: number;
  pixelSize: number;
}

/**
 * Places the canvas of the picture on whole pixels of the screen, so that it is drawn as it is, without smoothing. A pixel
 * of the display that is near a whole number of pixels of the screen gets exactly this number and begins at a whole
 * one, as in LiquidCrystalDisplay.cs of Calcseum; in all other sizes, it is as measured.
 * @param picture The picture as measured, in pixels of the page.
 * @param ratio The pixels of the screen for each pixel of the page.
 */
export function placePicture(picture: { left: number; top: number; width: number }, ratio: number): PicturePlace {
  const measured = (picture.width / 131) * ratio;
  const { size, isWhole } = findPixelSize(measured);
  const [x, y] = [picture.left * ratio, picture.top * ratio];
  const [left, top] = isWhole ? [Math.round(x), Math.round(y)] : [Math.floor(x), Math.floor(y)];
  const [offsetX, offsetY] = isWhole ? [0, 0] : [x - left, y - top];
  const canvasWidth = Math.ceil(offsetX + 131 * size - 1e-9);
  const canvasHeight = Math.ceil(offsetY + 64 * size - 1e-9);
  return {
    left: left / ratio - picture.left,
    top: top / ratio - picture.top,
    width: canvasWidth / ratio,
    height: canvasHeight / ratio,
    canvasWidth,
    canvasHeight,
    offsetX,
    offsetY,
    pixelSize: size,
  };
}
