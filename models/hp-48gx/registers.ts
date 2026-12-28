import { addToChecksum } from './checksum';
import type { StateReader } from './state-reader';
import type { StateWriter } from './state-writer';
import { HardwareTimer } from './timer';

const bitOffset = 0x00;
const displayTest = 0x03;
const crcOffset = 0x04;
const lowPower = 0x08;
const lowPowerControl = 0x09;
const chipMode = 0x0a;
const annunciators = 0x0b;
const baudRate = 0x0d;
const cardDetect = 0x0e;
const cardStatus = 0x0f;
const serialControl = 0x10;
const serialReceive = 0x11;
const serialTransmit = 0x12;
const serialBuffers = 0x13;
const serviceRequest = 0x18;
const infraredControl = 0x1a;
const ledControl = 0x1c;
const ledBuffer = 0x1d;
const mainStart = 0x20;
const lineOffset = 0x25;
const lineCount = 0x28;
const timer1Control = 0x2e;
const timer2Control = 0x2f;
const menuStart = 0x30;
const timer1Value = 0x37;
const timer2Value = 0x38;

const serialOn = 8;
const cardDetectOn = 8;
const cardMoved = 2;
const emptyBufferInterrupt = 4;

/**
 * The 64 nibbles of the hardware registers (hp48gx-hardware.md, section 2), without batteries and partners of
 * the serial port and of the infrared light. The offsets are those from the base, so 0x28 is the address 00128.
 * HardwareRegisters.cs of Calcseum is the reference.
 */
export class HardwareRegisters {
  /** TIMER2 counts so often in a second. */
  static readonly stepsPerSecond = 8192;

  readonly #nibbles = new Uint8Array(0x40);
  readonly #timer1 = new HardwareTimer(4);
  readonly #timer2 = new HardwareTimer(32);

  #crc = 0;

  /** The steps of the clock since the start, also while the timers stand still. */
  clock = 0;

  /** The card bits of 10F as the slots are now, with the numbering of the GX (hp48gx-hardware.md, 2.4). */
  cards = 0;

  /** The card bits that the card detection saw last. A difference sets SMP. */
  seenCards = 0;

  /** A selected key is down, without ON. */
  isKeyDown = false;

  constructor() {
    this.#nibbles[lowPowerControl] = 1;
  }

  get isTimer2Running(): boolean {
    return this.#timer2.isBit0Set;
  }

  /** TIMER2 without a sign. */
  get timer2(): number {
    return this.#timer2.value;
  }

  set timer2(value: number) {
    this.#timer2.value = value >>> 0;
  }

  get isUpperRomVisible(): boolean {
    return (this.#nibbles[lineCount + 1]! & 8) !== 0;
  }

  get isDisplayOn(): boolean {
    return (this.#nibbles[bitOffset]! & 8) !== 0;
  }

  get pixelOffset(): number {
    return this.#nibbles[bitOffset]! & 7;
  }

  get mainAddress(): number {
    return this.#readStored(mainStart, 5) & 0xffffe;
  }

  get menuAddress(): number {
    return this.#readStored(menuStart, 5) & 0xffffe;
  }

  /** LINENIBS with its sign. */
  get lineNibbles(): number {
    return (this.#readStored(lineOffset, 3) << 20) >> 20;
  }

  /** The height of the main picture minus 1. */
  get lastMainRow(): number {
    return this.#readStored(lineCount, 2) & 0x3f;
  }

  /** The flags of `Hp48gxAnnunciators`, which have the order of the registers. */
  get visibleAnnunciators(): number {
    const isVisible = (this.#nibbles[annunciators + 1]! & 8) !== 0 && this.isTimer2Running;
    return isVisible ? this.#readStored(annunciators, 2) & 0x3f : 0;
  }

  /** NINT: a moved card or SWINT. */
  get isNintActive(): boolean {
    return (this.#nibbles[cardDetect]! & 3) !== 0;
  }

  /** A timer wakes the processor. */
  get isWakeActive(): boolean {
    return this.#timer1.isWaking || this.#timer2.isWaking;
  }

  get #isCardDetectionOn(): boolean {
    return (this.#nibbles[cardDetect]! & cardDetectOn) !== 0;
  }

  get #isSerialRequesting(): boolean {
    return (this.#nibbles[serialControl]! & emptyBufferInterrupt) !== 0;
  }

  get #isLedRequesting(): boolean {
    return (this.#nibbles[ledControl]! & emptyBufferInterrupt) !== 0;
  }

  /** NINT2. The interrupt of a timer reaches a sleeping processor only if the timer also wakes it. */
  isNint2Active(isAsleep: boolean): boolean {
    return this.#isSerialRequesting || this.#isLedRequesting || isInterrupting(this.#timer1, isAsleep)
      || isInterrupting(this.#timer2, isAsleep);
  }

  read(offset: number): number {
    if (offset >= crcOffset && offset < crcOffset + 4) {
      return (this.#crc >> (4 * (offset - crcOffset))) & 0xf;
    }

    if (offset >= serialBuffers && offset < serviceRequest) {
      return 0;
    }

    if (offset >= timer2Value) {
      return (this.#timer2.value >>> (4 * (offset - timer2Value))) & 0xf;
    }

    switch (offset) {
      case lowPower:
      case chipMode:
        return 0;
      case cardStatus:
        return this.#isCardDetectionOn ? this.cards : 0;
      case serialReceive:
        return 8;
      case serviceRequest:
        return (this.#timer1.isRequesting || this.#timer2.isRequesting ? 4 : 0) | (this.#isSerialRequesting ? 2 : 0);
      case serviceRequest + 1:
        return (this.isKeyDown ? 8 : 0) | (this.isNint2Active(false) ? 4 : 0) | (this.isNintActive ? 2 : 0)
          | (this.#isLedRequesting ? 1 : 0);
      case lineCount:
        return this.#currentLine & 0xf;
      case lineCount + 1:
        return (this.#nibbles[offset]! & 0xc) | (this.#currentLine >> 4);
      case timer1Control:
        return this.#timer1.control;
      case timer2Control:
        return this.#timer2.control;
      case timer1Value:
        return this.#timer1.value;
      default:
        return this.#nibbles[offset]!;
    }
  }

  write(offset: number, nibble: number): void {
    if (offset >= crcOffset && offset < crcOffset + 4) {
      this.#crc = setNibble(this.#crc, offset - crcOffset, nibble);
      return;
    }

    if (offset >= timer2Value) {
      this.#timer2.value = setNibble(this.#timer2.value, offset - timer2Value, nibble) >>> 0;
      return;
    }

    switch (offset) {
      case timer1Control:
        this.#timer1.control = nibble;
        break;
      case timer2Control:
        this.#timer2.control = nibble;
        break;
      case timer1Value:
        this.#timer1.value = nibble;
        break;
      case serialControl:
        // SON = 0 clears the serial port.
        this.#nibbles[offset] = (nibble & serialOn) !== 0 ? nibble : 0;
        this.#nibbles[serialTransmit] = (nibble & serialOn) !== 0 ? this.#nibbles[serialTransmit]! : 0;
        break;
      case serialTransmit:
        // The buffers for sending are always empty, because nothing is connected.
        this.#nibbles[offset] = (this.#nibbles[serialControl]! & serialOn) !== 0 ? nibble & 0xc : 0;
        break;
      default:
        this.#nibbles[offset] = nibble & findWritableBits(offset);
        break;
    }
  }

  /** A nibble that the program read through D0, D1, A, or C, but not from the registers. */
  addToCrc(nibble: number): void {
    this.#crc = addToChecksum(this.#crc, nibble);
  }

  /** Lets the clock go on by this number of steps. */
  countDown(steps: number): void {
    this.clock += steps;
    if (!this.isTimer2Running) {
      return;
    }

    // The card detection runs with TIMER2 and sets SMP once for each change (hp48gx-hardware.md, 2.4).
    if (this.cards !== this.seenCards && this.#isCardDetectionOn) {
      this.seenCards = this.cards;
      this.#nibbles[cardDetect]! |= cardMoved;
    }

    // TIMER1 makes a step each time the lower 9 bits of TIMER2 pass 0.
    const before = this.#timer2.value;
    this.#timer1.countDown(Math.floor(before / 512) - Math.floor((before - steps) / 512));
    this.#timer2.countDown(steps);
  }

  /** The processor wakes up now. */
  markWake(): void {
    this.#timer1.markWake();
    this.#timer2.markWake();
  }

  /** The processor finished an instruction that moved data. */
  finishTransfer(): void {
    this.#timer1.finishTransfer();
    this.#timer2.finishTransfer();
  }

  save(writer: StateWriter): void {
    writer.bytes(this.#nibbles);
    writer.int32(this.#crc);
    writer.int64(this.clock);
    this.#timer1.save(writer);
    this.#timer2.save(writer);
  }

  load(reader: StateReader): void {
    this.#nibbles.set(reader.bytes(this.#nibbles.length));
    this.#crc = reader.int32();
    this.clock = Number(reader.int64());
    this.#timer1.load(reader);
    this.#timer2.load(reader);
  }

  /** The row that is refreshed, counted down. A row takes two steps of the clock. */
  get #currentLine(): number {
    return 63 - (Math.floor(this.clock / 2) % 64);
  }

  #readStored(offset: number, nibbles: number): number {
    let value = 0;
    for (let i = 0; i < nibbles; i++) {
      value |= this.#nibbles[offset + i]! << (4 * i);
    }

    return value;
  }
}

function isInterrupting(timer: HardwareTimer, isAsleep: boolean): boolean {
  return timer.isInterrupting && (!isAsleep || timer.isWaking);
}

/** The bits that a register keeps. The others are read only or show the state of a device. */
function findWritableBits(offset: number): number {
  switch (offset) {
    case displayTest:
      return 0xe;
    case baudRate:
      return 0x7;
    case infraredControl:
      return 0x6;
    case ledControl:
      return 0xc;
    case ledBuffer:
      return 0x1;
    default:
      return 0xf;
  }
}

function setNibble(value: number, number: number, nibble: number): number {
  return (value & ~(0xf << (4 * number))) | (nibble << (4 * number));
}
