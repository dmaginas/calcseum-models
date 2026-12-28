import { addToChecksum } from './checksum';
import { type Hp48gxRom, parseRomFile } from './rom-file';

const size = 1 << 20;
const half = size / 2;

// In seconds, all measured on the emulator with the display on: a round of a wait, what else a half wave of createBeeper
// needs, and the end of its wave, which only the second half has.
const timeOfRound = 6.918e-6;
const timeAroundWait = 1.5e-5;
const timeOfWaveEnd = 7.6e-6;

// An odd address, as in the original (hp48gx-hardware.md, 9.2).
const versionAddress = 0x7f001;

/**
 * A ROM file with a program of our own. It has the text of a version and both checksums, so the engine accepts it.
 * The codes are from hp48gx-processor.md, Opcode map. OwnRom.cs of Calcseum is the reference.
 */
export class OwnRom {
  /** Where the main program starts, behind the window of the hardware registers. */
  static readonly start = 0x00200;

  /** Where the processor continues after an interrupt. */
  static readonly interrupt = 0x0000f;

  static readonly registers = 0x00100;
  static readonly ram = 0x80000;

  /** The nibbles of one row of the picture. */
  static readonly row = 34;

  /** Where {@link OwnRom.createTimerCounter} counts in the RAM. */
  static readonly counterPlace = 0x100;

  static readonly reset = '80A';
  static readonly configure = '805';
  static readonly sleep = '807';
  static readonly maskKeys = '808F';
  static readonly returnFromInterrupt = '0F';
  static readonly setOutput = '801';
  static readonly readInputToC = '803';
  static readonly writeAddressField = '144';
  static readonly writeByte = '14C';

  readonly #nibbles = new Uint8Array(size);

  /** The address where the next code goes. */
  here = 0;

  /**
   * A valid file with revision Z. Its program shows the keys: the pixel (x, y) is dark while the key at IN bit x and
   * OUT bit y is down, for ON it is the pixel (15, 9). The pixel (130, 63) is always dark.
   */
  static create(): Uint8Array {
    return createKeyViewer().toFile();
  }

  /**
   * A program that sleeps and counts its key interrupts in the RAM, except those of ON. The first row of the picture
   * shows the number: the pixel x is its bit x. The devices are set up only at the start, so a kept state goes on.
   */
  static createPressCounter(): OwnRom {
    const rom = OwnRom.createWithDisplay().loadC(0x1ff, 3).add(OwnRom.setOutput);
    const sleep = rom.here;
    return rom.add(OwnRom.sleep).goto(sleep)
      // C=DAT0 A, C=C+1 A, DAT0=C A.
      .at(OwnRom.interrupt).pointTo(OwnRom.ram).add('146', 'E6', OwnRom.writeAddressField, OwnRom.returnFromInterrupt);
  }

  /**
   * A program that counts in the RAM, works for a while, and sleeps until TIMER1 wakes it and interrupts, again and
   * again, as CreateCounter in StateTests.cs of Calcseum.
   */
  static createTimerCounter(): OwnRom {
    const rom = OwnRom.createWithDisplay().store(0x0012f, 1);
    const round = rom.here;
    // C=DAT0 A, C=C+1 A, DAT0=C A; then C counts down.
    rom.pointTo(OwnRom.ram + OwnRom.counterPlace).add('146', 'E6', OwnRom.writeAddressField).loadC(5000, 5);
    const wait = rom.here;
    return rom
      // C=C-1 A, and GONC back.
      .add('CE').gotoIf('5', wait)
      // One step of TIMER1, WKE, and INT.
      .store(0x00137, 0).store(0x0012e, 6).add(OwnRom.sleep)
      .goto(round)
      .at(OwnRom.interrupt).store(0x0012e, 0).add(OwnRom.returnFromInterrupt);
  }

  /**
   * A program that sleeps until a key goes down. Then it plays these tones one after the other, waits until no key is
   * down, and sleeps again. A frequency of 0 is a pause. The first row of the picture shows the number of keys, as in
   * {@link OwnRom.createPressCounter}, also during a tone.
   */
  static createBeeper(...tones: { frequency: number; seconds: number }[]): OwnRom {
    const rom = OwnRom.createWithDisplay();
    const start = rom.here;
    // C=0 A, and all rows of the keys.
    rom.add('D2').loadC(0x1ff, 3).add(OwnRom.setOutput);
    const release = rom.here;
    // ?C#0 A: a key is still down.
    rom.add(OwnRom.readInputToC).gotoIf('8AE', release).add(OwnRom.sleep);
    for (const { frequency, seconds } of tones) {
      if (frequency === 0) {
        rom.#wait(seconds);
        continue;
      }

      // D counts the waves: D=C A, and D=D-1 A.
      rom.loadC(Math.round(seconds * frequency) - 1, 5).add('D7');
      const wave = rom.here;
      const wait = 1 / (2 * frequency) - timeAroundWait;
      rom.loadC(0x9ff, 3).add(OwnRom.setOutput).#wait(wait);
      rom.loadC(0x1ff, 3).add(OwnRom.setOutput).#wait(wait - timeOfWaveEnd);
      rom.add('CF').gotoIf('5', wave);
    }

    return rom.goto(start)
      // A=DAT0 A, A=A+1 A, DAT0=A A: the tones do not use A.
      .at(OwnRom.interrupt).pointTo(OwnRom.ram).add('142', 'E4', '140', OwnRom.returnFromInterrupt);
  }

  /**
   * A program that sleeps as revision K does at the key wait of the stack, with an empty stack: OUT is 1FF, the key
   * interrupts are on, and the RAM has the pointers and the top of the RPL return stack (hp48gx-objects.md, 3.1, 3.6, and
   * 3.8). It looks at no key, so EVAL does nothing. With the letter K, the engine loads and saves objects in it.
   */
  static createStackWait(): OwnRom {
    const returnStack = 0x81000;
    const entries = [0x385b6, 0x385ca, 0x4204b, 0x420af, 0x42190, 0x421c2];
    const returnTop = returnStack + 5 * entries.length;
    const stackBottom = 0x90000;
    const rom = OwnRom.createWithDisplay();
    entries.forEach((entry, i) => rom.storeAddress(returnStack + 5 * i, entry));
    rom.storeAddress(0x806ee, returnStack).storeAddress(0x806f3, returnTop)
      .storeAddress(0x806f8, stackBottom - 5).storeAddress(0x806fd, stackBottom)
      .loadC(0x1ff, 3).add(OwnRom.setOutput);
    const sleep = rom.here;
    return rom.add(OwnRom.sleep).goto(sleep).at(OwnRom.interrupt).add(OwnRom.returnFromInterrupt);
  }

  /** A program that never sleeps, so it never waits for a key. */
  static createBusy(): OwnRom {
    const rom = OwnRom.createWithDisplay();
    return rom.goto(rom.here);
  }

  /**
   * Begins a program: the registers are at 00100, the RAM is at 80000, and the display shows the RAM from its start,
   * 64 rows without a menu. An interrupt goes to {@link OwnRom.interrupt}, where the caller puts a code.
   */
  static createWithDisplay(): OwnRom {
    const rom = new OwnRom().goto(OwnRom.start).at(OwnRom.start).add('20', OwnRom.reset);
    for (const value of [OwnRom.registers, 0xc0000, OwnRom.ram]) {
      rom.loadC(value, 5).add(OwnRom.configure);
    }

    return rom
      .pointTo(OwnRom.registers + 0x20).loadC(OwnRom.ram, 5).add(OwnRom.writeAddressField)
      // No line offset, 64 rows.
      .pointTo(OwnRom.registers + 0x25).loadC(0x3f000, 5).add(OwnRom.writeAddressField)
      .store(OwnRom.registers, 0x8);
  }

  at(address: number): this {
    this.here = address;
    return this;
  }

  /** Adds nibbles in the order of rising addresses. */
  add(...codes: string[]): this {
    for (const digit of codes.join('')) {
      this.#nibbles[this.here++] = Number.parseInt(digit, 16);
    }

    return this;
  }

  goto(target: number): this {
    return this.add('6', lowFirst(target - this.here - 1, 3));
  }

  /** A test with the code of its condition: goes to the target if it is true. */
  gotoIf(condition: string, target: number): this {
    this.add(condition);
    return this.add(lowFirst(target - this.here, 2));
  }

  /** LC. P must be 0. */
  loadC(value: number, nibbles: number): this {
    return this.add('3', lowFirst(nibbles - 1, 1), lowFirst(value, nibbles));
  }

  /** Counts C down. */
  #wait(seconds: number): this {
    this.loadC(Math.round(seconds / timeOfRound), 5);
    const round = this.here;
    // C=C-1 A, and GONC back.
    return this.add('CE').gotoIf('5', round);
  }

  /** D0=(5). */
  pointTo(address: number): this {
    return this.add('1B', lowFirst(address, 5));
  }

  /** Writes one nibble. It changes D0 and C. */
  store(address: number, nibble: number): this {
    return this.pointTo(address).loadC(nibble, 1).add('15C0');
  }

  /** Writes 5 nibbles. It changes D0 and C. */
  storeAddress(address: number, value: number): this {
    return this.pointTo(address).loadC(value, 5).add(OwnRom.writeAddressField);
  }

  /** The bytes of a ROM file, with the text of the version and both checksums. */
  toFile(revision = 'Z'): Uint8Array {
    const nibbles = this.#nibbles.slice();
    // The original has zeros behind the hardware registers, and the reader puts zeros there (hp48gx-hardware.md, 9.3).
    nibbles.fill(0, OwnRom.registers, OwnRom.registers + 0x40);
    let address = versionAddress;
    for (const letter of `Version HP48-${revision}`) {
      const code = letter.charCodeAt(0);
      nibbles[address++] = code & 0xf;
      nibbles[address++] = code >> 4;
    }

    seal(nibbles, 0);
    seal(nibbles, half);
    const bytes = new Uint8Array(size / 2);
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = nibbles[2 * i]! | (nibbles[2 * i + 1]! << 4);
    }

    return bytes;
  }

  toRom(revision?: string): Hp48gxRom {
    const { rom } = parseRomFile(this.toFile(revision));
    if (rom === undefined) {
      throw new Error('The file is not valid.');
    }

    return rom;
  }
}

function createKeyViewer(): OwnRom {
  // Each interrupt starts the program again and never returns, so that ON cannot stop it.
  const rom = OwnRom.createWithDisplay().store(OwnRom.ram + 63 * OwnRom.row + 32, 0x4);
  const firstRow = rom.here;
  rom.pointTo(OwnRom.ram).loadC(1, 5);
  const nextRow = rom.here;
  return rom
    // B keeps OUT, C gets the keys: 2 nibbles for each row of the picture.
    .add('D5', OwnRom.setOutput, OwnRom.readInputToC, OwnRom.writeByte)
    // 34 nibbles further, and the next bit of OUT.
    .add('16F', '16F', '161', 'C5', 'D9')
    .gotoIf('808A9', nextRow)
    // ON alone, without the other keys of the last row.
    .add(OwnRom.readInputToC, 'AB2', '15C3')
    .goto(firstRow)
    .at(OwnRom.interrupt).goto(OwnRom.start);
}

/** Writes the last 4 nibbles of a half so that its checksum is FFFF (hp48gx-hardware.md, 9.3). */
function seal(nibbles: Uint8Array, start: number): void {
  const block = 16;
  const quarter = half / 2;
  let crc = 0;
  for (let address = start; address < start + quarter; address += block) {
    for (let i = 0; i < 2 * block; i++) {
      const from = address + (i < block ? i : quarter + i - block);
      if (from < start + half - 4) {
        crc = addToChecksum(crc, nibbles[from]!);
      }
    }
  }

  let last = 0;
  while (last < 0x10000) {
    let sum = crc;
    for (let i = 0; i < 4; i++) {
      sum = addToChecksum(sum, (last >> (4 * i)) & 0xf);
    }

    if (sum === 0xffff) {
      break;
    }

    last++;
  }

  for (let i = 0; i < 4; i++) {
    nibbles[start + half - 4 + i] = (last >> (4 * i)) & 0xf;
  }
}

/** The nibbles of a value, the lowest first; a negative value in two's complement. */
function lowFirst(value: number, nibbles: number): string {
  let text = '';
  for (let i = 0; i < nibbles; i++) {
    text += ((value >> (4 * i)) & 0xf).toString(16).toUpperCase();
  }

  return text;
}
