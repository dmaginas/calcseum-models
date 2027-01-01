import type { Dots } from './screen';

/** Dots that are drawn into; everything outside is cut off. */
export class Picture {
  readonly width: number;
  readonly height: number;

  /** Rows, then columns. */
  readonly dots: Dots;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.dots = Array.from({ length: height }, () => Array<boolean>(width).fill(false));
  }

  /** A picture without dots, for measuring. */
  static get none(): Picture {
    return new Picture(0, 0);
  }

  at(column: number, row: number): boolean {
    return this.#isInside(column, row) && this.dots[row]![column]!;
  }

  set(column: number, row: number, isSet = true): void {
    if (this.#isInside(column, row)) {
      this.dots[row]![column] = isSet;
    }
  }

  fill(left: number, top: number, width: number, height: number): void {
    for (let row = top; row < top + height; row++) {
      for (let column = left; column < left + width; column++) {
        this.set(column, row);
      }
    }
  }

  invert(left: number, top: number, width: number, height: number): void {
    for (let row = top; row < top + height; row++) {
      for (let column = left; column < left + width; column++) {
        this.set(column, row, !this.at(column, row));
      }
    }
  }

  /** Draws the dots of another picture into this one. */
  draw(part: Picture, left: number, top: number): void {
    for (let row = 0; row < part.height; row++) {
      for (let column = 0; column < part.width; column++) {
        if (part.at(column, row)) {
          this.set(left + column, top + row);
        }
      }
    }
  }

  #isInside(column: number, row: number): boolean {
    return column >= 0 && row >= 0 && column < this.width && row < this.height;
  }
}
