import { describe, expect, it } from 'vitest';
import { findPixelSize, placePicture } from './drawing';

/** hp48gx-look.md, Drawing area: whole pixels within 1 %, else as measured, as LiquidCrystalDisplay.cs of Calcseum. */
describe('pixels of the display', () => {
  /** The width of the picture at the start height of 775. */
  const startWidth = 131 * 4.636 * (775 / 1797);

  it('takes a whole number within the tolerance', () => {
    expect(findPixelSize(1.9994)).toEqual({ size: 2, isWhole: true });
    expect(findPixelSize(3.97)).toEqual({ size: 4, isWhole: true });
    expect(findPixelSize(4.636)).toEqual({ size: 4.636, isWhole: false });
    expect(findPixelSize(0.4)).toEqual({ size: 0.4, isWhole: false });
  });

  it('places a picture of whole pixels at a whole pixel of the screen', () => {
    const place = placePicture({ left: 43.13, top: 93.16, width: startWidth }, 1);
    expect(place).toMatchObject({ canvasWidth: 262, canvasHeight: 128, pixelSize: 2, offsetX: 0, offsetY: 0 });
    expect(43.13 + place.left).toBeCloseTo(43, 9);
    expect(93.16 + place.top).toBeCloseTo(93, 9);
    expect(place.width).toBe(262);
    expect(place.height).toBe(128);
  });

  it('counts the pixels of the screen for each pixel of the page', () => {
    const place = placePicture({ left: 10.3, top: 20.6, width: startWidth }, 2);
    expect(place).toMatchObject({ canvasWidth: 524, canvasHeight: 256, pixelSize: 4 });
    expect((10.3 + place.left) * 2).toBeCloseTo(21, 9);
    expect((20.6 + place.top) * 2).toBeCloseTo(41, 9);
    expect(place.width).toBe(262);
  });

  it('keeps the measured size in other sizes, from the pixel of the screen before', () => {
    const place = placePicture({ left: 100.5, top: 216.25, width: 131 * 4.636 }, 1);
    expect(place.pixelSize).toBeCloseTo(4.636, 9);
    expect([place.left, place.top, place.offsetX, place.offsetY]).toEqual([-0.5, -0.25, 0.5, 0.25]);
    expect(place.canvasWidth).toBe(Math.ceil(0.5 + 131 * 4.636));
    expect(place.canvasHeight).toBe(Math.ceil(0.25 + 64 * 4.636));
  });
});
