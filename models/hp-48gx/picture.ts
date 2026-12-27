/** The six signs above the picture, as flags in the order of the registers (Hp48gxAnnunciators.cs). */
export const Hp48gxAnnunciators = {
  None: 0,
  LeftShift: 1,
  RightShift: 2,
  Alpha: 4,
  Alert: 8,
  Busy: 16,
  Transmitting: 32,
} as const;

/** What the display shows at one moment. It is a copy and does not change. */
export class Hp48gxPicture {
  static readonly width = 131;
  static readonly height = 64;

  readonly width = Hp48gxPicture.width;
  readonly height = Hp48gxPicture.height;

  readonly #pixels: Uint8Array;

  /** The flags of {@link Hp48gxAnnunciators} that are visible. */
  readonly annunciators: number;

  /** @param pixels Row by row, 1 = dark. The picture keeps the array. */
  constructor(pixels: Uint8Array, annunciators: number) {
    if (pixels.length !== Hp48gxPicture.width * Hp48gxPicture.height) {
      throw new RangeError(`${Hp48gxPicture.width * Hp48gxPicture.height} pixels are needed, not ${pixels.length}.`);
    }

    this.#pixels = pixels;
    this.annunciators = annunciators;
  }

  /** Whether the pixel is dark. The first one is at the top left. */
  isDark(x: number, y: number): boolean {
    return this.#pixels[y * Hp48gxPicture.width + x] === 1;
  }

  /** Whether a sign of {@link Hp48gxAnnunciators} is visible. */
  hasAnnunciator(flag: number): boolean {
    return (this.annunciators & flag) !== 0;
  }
}
