/**
 * The measures of the plain drawing, in the units of the desktop app (CaseDrawing.cs and LiquidCrystalDisplay.cs of
 * Calcseum). Story 14 replaces the look; the places stay.
 */
export const drawingSize = { width: 808, height: 1797 };

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The outline of the whole device. */
export const caseOutline =
  'M 45,0 H 763 A 45,45 0 0 1 808,45 V 1699 C 808,1746 776,1779 728,1781 Q 404,1813 80,1781 ' +
  'C 32,1779 0,1746 0,1699 V 45 A 45,45 0 0 1 45,0 Z';

/** The front inside the groove. */
export const frontOutline =
  'M 60,36 H 757 A 15,15 0 0 1 772,51 V 1677 A 50,50 0 0 1 722,1727 H 95 A 50,50 0 0 1 45,1677 V 51 A 15,15 0 0 1 60,36 Z';

/** Where the lower, darker part of the front begins. */
export const lowerPartTop = 765;

/** The glass of the display. */
export const displayArea: Box = { x: 87, y: 175, width: 638, height: 357 };

/** The size of a pixel as measured. */
export const pixelSize = 4.636;

/** The picture of 131 × 64 pixels. */
export const pictureArea: Box = { x: displayArea.x + 13, y: displayArea.y + 41, width: 131 * pixelSize, height: 64 * pixelSize };

/** The top of the annunciators above the picture; each is 22 high. */
export const annunciatorTop = displayArea.y + 11;

/** The colour of a dark pixel. */
export const darkColor = '#4A4D72';

export const glassColor = '#798C7B';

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
