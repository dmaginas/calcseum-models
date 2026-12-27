import type { Hp48gxMachine } from './machine';
import { Hp48gxPicture } from './picture';

const nibblesPerRow = 34;
const addressMask = 0xfffff;

/** Reads the picture from the memory, as the display controller does (hp48gx-hardware.md, section 3). */
export function readPicture(machine: Hp48gxMachine): Hp48gxPicture {
  const { width, height } = Hp48gxPicture;
  const registers = machine.registers;
  const pixels = new Uint8Array(width * height);

  const readRow = (y: number, address: number, offset: number) => {
    for (let x = 0; x < width; x++) {
      const bit = x + offset;
      const nibble = machine.fetch((address + (bit >> 2)) & addressMask);
      pixels[y * width + x] = (nibble >> (bit & 3)) & 1;
    }
  };

  if (registers.isDisplayOn) {
    // A height of 0 or 1 means no menu.
    const lastMainRow = registers.lastMainRow < 2 ? height - 1 : registers.lastMainRow;
    const offset = registers.pixelOffset;

    // From an offset of 4 on, the controller reads one more byte in each row.
    const step = (nibblesPerRow + registers.lineNibbles + (offset >= 4 ? 2 : 0)) & ~1;
    for (let y = 0; y < height; y++) {
      if (y <= lastMainRow) {
        readRow(y, registers.mainAddress + y * step, offset);
      } else {
        readRow(y, registers.menuAddress + (y - lastMainRow - 1) * nibblesPerRow, 0);
      }
    }
  }

  return new Hp48gxPicture(pixels, registers.visibleAnnunciators);
}
