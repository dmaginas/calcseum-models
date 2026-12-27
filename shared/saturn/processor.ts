import {
  add, clear, combine, compare, copy, exchange, rotateLeft, rotateRight, shiftBitRight, shiftNibbleLeft, shiftNibbleRight,
  subtract,
} from './arithmetic.ts';
import type { SaturnBus } from './bus.ts';
import { addressField, countOf, fieldOf, findField, findFieldOrAddress, lowOf, type SaturnField, wholeField } from './field.ts';
import { KeyInterruptState, SaturnLines } from './lines.ts';
import * as times from './times.ts';
import type { SaturnTime } from './times.ts';

const addressMask = 0xf_ffff;
const interruptAddress = 0x0000f;
const returnLevels = 8;
const scratchRegisters = 5;

const keyLines = 0x01ff;
const onLine = 0x8000;

const moduleMissing = 1;
const stickyBit = 2;
const serviceRequestBit = 4;
const modulePulled = 8;

const statusRegister = 0xfff;

/** The nibbles of `r=r±CON` that the hardware changes on a field of one nibble. */
const faultyConstantNibbles = 17;

// The registers in the array of nibbles: the index of nibble 0. A to D count as the codes of the instructions do.
const nibblesPerRegister = 16;
const registerA = 0;
const registerC = 2 * nibblesPerRegister;
const firstScratch = 4 * nibblesPerRegister;
/** Always 0: the second operand of `r=r+1`, `r=r-1`, `-r`, and the tests with 0. */
const zero = 9 * nibblesPerRegister;
/** The constant of `r=r±CON`. */
const constant = 10 * nibblesPerRegister;

/**
 * The second register of A, B, C, and D in all instructions with two registers: B, C, A, and C, as indexes of nibble 0.
 * The other four pairs of an instruction are the same ones with the registers exchanged.
 */
const partners = [1, 2, 0, 2].map((register) => register * nibblesPerRegister);

const partnerOf = (register: number) => partners[register >> 4] as number;

/** The scratch registers as an array that reads and writes the processor. */
export interface ScratchRegisters {
  [index: number]: bigint;
  readonly length: number;
}

/**
 * The Saturn processor, core 1LT8: each step executes one instruction. It has no clock; `time` says how long the
 * instructions take. The instructions, their sources, and our own choices are in
 * `_bmad-output/epic-hp-48gx/hp48gx-processor.md` of Calcseum; the library `src/Calcseum.Saturn` there is the
 * reference, and this one gives the same results.
 *
 * The registers of 64 bits are `bigint` outside, for the state and the tests. Inside they are 16 nibbles each, so that
 * a step needs no `bigint`.
 */
export class SaturnProcessor {
  readonly #bus: SaturnBus;

  /** A to D, R0 to R4, the 0, and the constant: 16 nibbles each. */
  readonly #nibbles = new Uint8Array(11 * nibblesPerRegister);

  readonly #r: ScratchRegisters;

  #returnStack = new Array<number>(returnLevels).fill(0);

  #d0 = 0;
  #d1 = 0;
  #pc = 0;
  #p = 0;
  #st = 0;
  #hst = 0;
  #out = 0;

  carry = false;

  isDecimal = false;

  /** The sum of the times of all instructions, in quarter cycles. */
  time = 0;

  /** After SHUTDN, until a wake-up. */
  isAsleep = false;

  /** In the interrupt routine, until RTI. There is no further interrupt in it. */
  isInInterrupt = false;

  /** INTON and INTOFF. ON and the lines interrupt in any case. */
  areKeyInterruptsOn = true;

  keyInterruptState: KeyInterruptState = KeyInterruptState.Waiting;

  /** NINTX in the last step. MP is set only when the line becomes active. */
  wasNintActive = false;

  /** ON in the last step. ON wakes the processor only when it goes down. */
  wasOnActive = false;

  /** The program came to a code that no source describes. The argument is the address of the code. */
  onUndefinedCode?: (address: number) => void;

  /** Whether a source that wakes by its level is active in this step. */
  #isWakeLevelActive = false;

  constructor(bus: SaturnBus) {
    this.#bus = bus;
    const r = { length: scratchRegisters };
    for (let i = 0; i < scratchRegisters; i++) {
      const register = firstScratch + i * nibblesPerRegister;
      Object.defineProperty(r, i, {
        enumerable: true,
        get: () => this.#getRegister(register),
        set: (value: bigint) => this.#setRegister(register, value),
      });
    }

    this.#r = r as ScratchRegisters;
  }

  get a(): bigint {
    return this.#getRegister(0);
  }

  set a(value: bigint) {
    this.#setRegister(0, value);
  }

  get b(): bigint {
    return this.#getRegister(nibblesPerRegister);
  }

  set b(value: bigint) {
    this.#setRegister(nibblesPerRegister, value);
  }

  get c(): bigint {
    return this.#getRegister(registerC);
  }

  set c(value: bigint) {
    this.#setRegister(registerC, value);
  }

  get d(): bigint {
    return this.#getRegister(3 * nibblesPerRegister);
  }

  set d(value: bigint) {
    this.#setRegister(3 * nibblesPerRegister, value);
  }

  /** The scratch registers R0 to R4. */
  get r(): ScratchRegisters {
    return this.#r;
  }

  set r(values: readonly bigint[]) {
    checkLength(values, scratchRegisters);
    values.forEach((value, i) => {
      this.#r[i] = value;
    });
  }

  get d0(): number {
    return this.#d0;
  }

  set d0(value: number) {
    this.#d0 = value & addressMask;
  }

  get d1(): number {
    return this.#d1;
  }

  set d1(value: number) {
    this.#d1 = value & addressMask;
  }

  /** The address of the next instruction. */
  get pc(): number {
    return this.#pc;
  }

  set pc(value: number) {
    this.#pc = value & addressMask;
  }

  get p(): number {
    return this.#p;
  }

  set p(value: number) {
    this.#p = value & 0xf;
  }

  /** The 16 status bits of the program. */
  get st(): number {
    return this.#st;
  }

  set st(value: number) {
    this.#st = value & 0xffff;
  }

  /** The hardware status: bit 0 XM, 1 SB, 2 SR, 3 MP. */
  get hst(): number {
    return this.#hst;
  }

  set hst(value: number) {
    this.#hst = value & 0xf;
  }

  get out(): number {
    return this.#out;
  }

  set out(value: number) {
    this.#out = value & 0xfff;
  }

  /** The 8 levels of the return stack. Level 0 is the newest. */
  get returnStack(): number[] {
    return this.#returnStack;
  }

  set returnStack(values: readonly number[]) {
    checkLength(values, returnLevels);
    this.#returnStack = [...values];
  }

  /** The state after a hardware reset. The devices are reset too. */
  reset(): void {
    this.#nibbles.fill(0);
    this.#returnStack.fill(0);
    this.#d0 = 0;
    this.#d1 = 0;
    this.#pc = 0;
    this.#p = 0;
    this.#st = 0;
    this.#hst = 0;
    this.carry = false;
    this.isDecimal = false;
    this.#out = 0;
    this.time = 0;
    this.isAsleep = false;
    this.isInInterrupt = false;
    this.areKeyInterruptsOn = true;
    this.keyInterruptState = KeyInterruptState.Waiting;
    this.wasNintActive = false;
    this.wasOnActive = false;
    this.#bus.reset();
  }

  /** Takes an interrupt that is due, or executes one instruction. Asleep without a wake-up, it does nothing. */
  step(): void {
    const lines = this.#bus.lines;
    const input = this.#bus.readInput(this.#out);
    const isNintActive = (lines & SaturnLines.Nint) !== 0;
    const isNint2Active = (lines & SaturnLines.Nint2) !== 0;
    const isOnActive = (input & onLine) !== 0;
    const isKeyActive = (input & keyLines) !== 0;

    if (isNintActive && !this.wasNintActive) {
      this.#hst |= modulePulled;
    }

    const isOnPressed = isOnActive && !this.wasOnActive;
    this.wasNintActive = isNintActive;
    this.wasOnActive = isOnActive;
    this.#followKeys(isOnActive || isKeyActive);

    this.#isWakeLevelActive = isKeyActive || isNint2Active || (lines & SaturnLines.Wake) !== 0;
    if (this.isAsleep) {
      if (!this.#isWakeLevelActive && !isOnPressed) {
        return;
      }

      this.isAsleep = false;
    }

    const isKeyInterruptAllowed = isOnActive || this.areKeyInterruptsOn;
    const isKeyInterruptDue = this.keyInterruptState === KeyInterruptState.Requested && isKeyInterruptAllowed;
    if (!this.isInInterrupt && (isNintActive || isNint2Active || isOnActive || isKeyInterruptDue)) {
      // A request that is not allowed now stays, so that the interrupt of a device loses no key.
      if (isKeyInterruptDue) {
        this.keyInterruptState = KeyInterruptState.Served;
      }

      this.isInInterrupt = true;
      this.#push(this.#pc);
      this.#pc = interruptAddress;
      return;
    }

    const start = this.#pc;
    this.time += times.at(this.#execute(start), start);
  }

  #getRegister(register: number): bigint {
    const nibbles = this.#nibbles;
    let low = 0;
    let high = 0;
    for (let i = 7; i >= 0; i--) {
      low = low * 16 + (nibbles[register + i] as number);
      high = high * 16 + (nibbles[register + 8 + i] as number);
    }

    return (BigInt(high) << 32n) | BigInt(low);
  }

  #setRegister(register: number, value: bigint): void {
    const bits = BigInt.asUintN(64, value);
    let low = Number(bits & 0xffff_ffffn);
    let high = Number(bits >> 32n);
    for (let i = 0; i < 8; i++) {
      this.#nibbles[register + i] = low % 16;
      this.#nibbles[register + 8 + i] = high % 16;
      low = Math.floor(low / 16);
      high = Math.floor(high / 16);
    }
  }

  /** The state changes only outside of the interrupt routine, so that the routine can scan the keys. */
  #followKeys(isAnyKeyActive: boolean): void {
    if (this.isInInterrupt) {
      return;
    }

    if (!isAnyKeyActive) {
      this.keyInterruptState = KeyInterruptState.Waiting;
    } else if (this.keyInterruptState === KeyInterruptState.Waiting) {
      this.keyInterruptState = KeyInterruptState.Requested;
    }
  }

  #push(address: number): void {
    const stack = this.#returnStack;
    stack.copyWithin(1, 0, returnLevels - 1);
    stack[0] = address & addressMask;
  }

  /** An empty stack gives 0. */
  #pop(): number {
    const stack = this.#returnStack;
    const address = stack[0] as number;
    stack.copyWithin(0, 1, returnLevels);
    stack[returnLevels - 1] = 0;
    return address;
  }

  // The instructions. Each method reads the rest of its code, has the effect, and returns the time. The comments name
  // the nibbles of the codes in the order of rising addresses.

  #execute(start: number): SaturnTime {
    const group = this.#fetch();
    switch (group) {
      case 0x0:
        return this.#executeReturnsAndStatus();
      case 0x1:
        return this.#executeDataPointers();
      case 0x2:
        this.#p = this.#fetch();
        return times.loadPointer;
      case 0x3:
        return times.loadC(this.#loadConstant(registerC));
      case 0x4:
        return this.#jumpIf(this.carry, times.jumpOnCarry);
      case 0x5:
        return this.#jumpIf(!this.carry, times.jumpOnCarry);
      case 0x6:
        this.#pc = (start + 1 + this.#fetchOffset(3)) & addressMask;
        return times.goto;
      case 0x7:
        this.#call(this.#fetchOffset(3));
        return times.gosub;
      case 0x8:
        return this.#executeGroup8(start);
      case 0x9:
        return this.#testRegisters();
      default:
        return this.#calculate(group);
    }
  }

  /** Reads the next nibble of the code. */
  #fetch(): number {
    const bus = this.#bus;
    const nibble = (bus.fetch === undefined ? bus.read(this.#pc) : bus.fetch(this.#pc)) & 0xf;
    this.#pc = (this.#pc + 1) & addressMask;
    return nibble;
  }

  /** Reads a constant or an address, the lowest nibble first. */
  #fetchNibbles(nibbles: number): number {
    let value = 0;
    for (let i = 0; i < nibbles; i++) {
      value |= this.#fetch() << (4 * i);
    }

    return value;
  }

  /** Reads an offset in two's complement. */
  #fetchOffset(nibbles: number): number {
    const unused = 32 - 4 * nibbles;
    return (this.#fetchNibbles(nibbles) << unused) >> unused;
  }

  #getNibble(register: number, number: number): number {
    return this.#nibbles[register + number] as number;
  }

  #setNibble(register: number, number: number, value: number): void {
    this.#nibbles[register + number] = value & 0xf;
  }

  #getAddress(register: number): number {
    const nibbles = this.#nibbles;
    return (
      (nibbles[register] as number)
      | ((nibbles[register + 1] as number) << 4)
      | ((nibbles[register + 2] as number) << 8)
      | ((nibbles[register + 3] as number) << 12)
      | ((nibbles[register + 4] as number) << 16)
    );
  }

  /** Sets the lowest nibbles of the register to the value: `count` of them, 5 for the field A. */
  #setLow(register: number, value: number, count = 5): void {
    for (let i = 0; i < count; i++) {
      this.#nibbles[register + i] = (value >> (4 * i)) & 0xf;
    }
  }

  /** The offset counts from the end of the code, which is also the return address. */
  #call(offset: number): void {
    this.#push(this.#pc);
    this.#pc = (this.#pc + offset) & addressMask;
  }

  /** Two nibbles follow: an offset from the first of them, or 00 for a return. */
  #jumpIf(isTaken: boolean, time: SaturnTime): SaturnTime {
    const origin = this.#pc;
    const offset = this.#fetchOffset(2);
    if (!isTaken) {
      return time;
    }

    this.#pc = offset === 0 ? this.#pop() : (origin + offset) & addressMask;
    return times.taken(time);
  }

  #test(isTrue: boolean, time: SaturnTime): SaturnTime {
    this.carry = isTrue;
    return this.#jumpIf(isTrue, time);
  }

  #setStickyBit(isLost: boolean): void {
    if (isLost) {
      this.#hst |= stickyBit;
    }
  }

  // 0
  #executeReturnsAndStatus(): SaturnTime {
    switch (this.#fetch()) {
      case 0x0:
        this.#hst |= moduleMissing;
        return this.#return();
      case 0x1:
        return this.#return();
      case 0x2:
        this.carry = true;
        return this.#return();
      case 0x3:
        this.carry = false;
        return this.#return();
      case 0x4:
        this.isDecimal = false;
        return times.mode;
      case 0x5:
        this.isDecimal = true;
        return times.mode;
      case 0x6:
        this.#push(this.#getAddress(registerC));
        return times.stackTransfer;
      case 0x7:
        this.#setLow(registerC, this.#pop());
        return times.stackTransfer;
      case 0x8:
        this.#st &= ~statusRegister;
        return times.statusTransfer;
      case 0x9:
        this.#setLow(registerC, this.#st & statusRegister, 3);
        return times.statusTransfer;
      case 0xa:
        this.#st = (this.#st & ~statusRegister) | (this.#getAddress(registerC) & statusRegister);
        return times.statusTransfer;
      case 0xb: {
        const status = this.#st & statusRegister;
        this.#st = (this.#st & ~statusRegister) | (this.#getAddress(registerC) & statusRegister);
        this.#setLow(registerC, status, 3);
        return times.statusTransfer;
      }
      case 0xc:
        this.#p = (this.#p + 1) & 0xf;
        this.carry = this.#p === 0;
        return times.countPointer;
      case 0xd:
        this.#p = (this.#p - 1) & 0xf;
        this.carry = this.#p === 0xf;
        return times.countPointer;
      case 0xe:
        return this.#combine();
      default:
        this.isInInterrupt = false;
        return this.#return();
    }
  }

  #return(): SaturnTime {
    this.#pc = this.#pop();
    return times.returnTime;
  }

  // 1
  #executeDataPointers(): SaturnTime {
    const code = this.#fetch();
    switch (code) {
      case 0x0:
      case 0x1:
      case 0x2:
        this.#moveScratch(code, this.#fetch(), wholeField);
        return times.scratch;
      case 0x3:
        return this.#moveDataPointer(this.#fetch());
      case 0x4:
        return this.#moveAddressOrByte(this.#fetch());
      case 0x5: {
        const kind = this.#fetch();
        return this.#moveField(kind, this.#fetch());
      }
      case 0x6:
        this.#d0 = this.#addToPointer(this.#d0, this.#fetch() + 1);
        return times.dataPointerAdd;
      case 0x7:
        this.#d1 = this.#addToPointer(this.#d1, this.#fetch() + 1);
        return times.dataPointerAdd;
      case 0x8:
        this.#d0 = this.#addToPointer(this.#d0, -(this.#fetch() + 1));
        return times.dataPointerAdd;
      case 0xc:
        this.#d1 = this.#addToPointer(this.#d1, -(this.#fetch() + 1));
        return times.dataPointerAdd;
      case 0x9:
        this.#d0 = (this.#d0 & ~0xff) | this.#fetchNibbles(2);
        return times.dataPointerLoad2;
      case 0xd:
        this.#d1 = (this.#d1 & ~0xff) | this.#fetchNibbles(2);
        return times.dataPointerLoad2;
      case 0xa:
        this.#d0 = (this.#d0 & ~0xffff) | this.#fetchNibbles(4);
        return times.dataPointerLoad4;
      case 0xe:
        this.#d1 = (this.#d1 & ~0xffff) | this.#fetchNibbles(4);
        return times.dataPointerLoad4;
      case 0xb:
        this.#d0 = this.#fetchNibbles(5);
        return times.dataPointerLoad5;
      default:
        this.#d1 = this.#fetchNibbles(5);
        return times.dataPointerLoad5;
    }
  }

  /** Always hexadecimal. The result is cut to 20 bits. */
  #addToPointer(pointer: number, change: number): number {
    const result = pointer + change;
    this.carry = result < 0 || result > addressMask;
    return result & addressMask;
  }

  /** Kind 0 is Rn=r, 1 is r=Rn, and 2 is rRnEX. Bit 3 of the selection chooses C instead of A. */
  #moveScratch(kind: number, selection: number, field: SaturnField): void {
    const register = selection < 8 ? registerA : registerC;
    const number = selection & 7;
    const scratch = firstScratch + (number < scratchRegisters ? number : number - 4) * nibblesPerRegister;
    const low = lowOf(field);
    const count = countOf(field);
    if (kind === 0) {
      copy(this.#nibbles, scratch, register, low, count);
    } else if (kind === 1) {
      copy(this.#nibbles, register, scratch, low, count);
    } else {
      exchange(this.#nibbles, register, scratch, low, count);
    }
  }

  /** Bit 0 chooses D1, bit 1 an exchange, bit 2 C, and bit 3 the short form with 4 nibbles. */
  #moveDataPointer(code: number): SaturnTime {
    const isSecond = (code & 1) !== 0;
    const isShort = (code & 8) !== 0;
    const mask = isShort ? 0xffff : addressMask;
    const register = findDataRegister(code);

    const pointer = isSecond ? this.#d1 : this.#d0;
    const changed = (pointer & ~mask) | (this.#getAddress(register) & mask);
    if ((code & 2) !== 0) {
      this.#setLow(register, pointer, isShort ? 4 : 5);
    }

    if (isSecond) {
      this.#d1 = changed;
    } else {
      this.#d0 = changed;
    }

    return isShort ? times.dataPointerShort : times.dataPointer;
  }

  // 14: bit 0 chooses D1, bit 1 a read, bit 2 C, and bit 3 the field B instead of A.
  #moveAddressOrByte(code: number): SaturnTime {
    const isByte = (code & 8) !== 0;
    const isRead = (code & 2) !== 0;
    const address = (code & 1) === 0 ? this.#d0 : this.#d1;
    const isRegister = this.#bus.isRegisterMemory(address);
    this.#transfer(isRead, findDataRegister(code), address, 0, isByte ? 2 : 5);

    if (isRead) {
      return isByte ? times.readByte(isRegister) : times.readAddressField(address, isRegister);
    }

    return isByte ? times.writeByte(address, isRegister) : times.writeAddressField(isRegister);
  }

  // 15: as 14, but bit 3 chooses a number of nibbles instead of a field.
  #moveField(code: number, size: number): SaturnTime {
    const field = (code & 8) === 0 ? findField(size, this.#p) : fieldOf(0, size + 1);
    const count = countOf(field);
    const isRead = (code & 2) !== 0;
    const address = (code & 1) === 0 ? this.#d0 : this.#d1;
    const isRegister = this.#bus.isRegisterMemory(address);
    this.#transfer(isRead, findDataRegister(code), address, lowOf(field), count);
    return isRead ? times.read(count, address, isRegister) : times.write(count, address, isRegister);
  }

  /** The address belongs to the lowest nibble of the field. */
  #transfer(isRead: boolean, register: number, address: number, low: number, count: number): void {
    const nibbles = this.#nibbles;
    const bus = this.#bus;
    const first = register + low;
    for (let i = 0; i < count; i++) {
      const next = (address + i) & addressMask;
      if (isRead) {
        nibbles[first + i] = bus.read(next) & 0xf;
      } else {
        bus.write(next, nibbles[first + i] as number);
      }
    }
  }

  /** Reads 5 nibbles from the address on, the lowest first. */
  #readAddress(address: number): number {
    let value = 0;
    for (let i = 0; i < 5; i++) {
      value |= (this.#bus.read((address + i) & addressMask) & 0xf) << (4 * i);
    }

    return value;
  }

  /** LC and LA: the constant starts at nibble P and goes on from nibble 15 to 0. Returns the number of nibbles. */
  #loadConstant(register: number): number {
    const nibbles = this.#fetch() + 1;
    for (let i = 0; i < nibbles; i++) {
      this.#setNibble(register, (this.#p + i) & 0xf, this.#fetch());
    }

    return nibbles;
  }

  // 8
  #executeGroup8(start: number): SaturnTime {
    const code = this.#fetch();
    switch (code) {
      case 0x0:
        return this.#executeSystem();
      case 0x1:
        return this.#executeGroup81(start);
      case 0x2:
        this.#hst &= ~this.#fetch();
        return times.clearHardwareStatus;
      case 0x3:
        return this.#test((this.#hst & this.#fetch()) === 0, times.testHardwareStatus);
      case 0x4:
        this.#st &= ~(1 << this.#fetch());
        return times.changeStatus;
      case 0x5:
        this.#st |= 1 << this.#fetch();
        return times.changeStatus;
      case 0x6:
        return this.#test((this.#st & (1 << this.#fetch())) === 0, times.testStatus);
      case 0x7:
        return this.#test((this.#st & (1 << this.#fetch())) !== 0, times.testStatus);
      case 0x8:
        return this.#test(this.#p !== this.#fetch(), times.testPointer);
      case 0x9:
        return this.#test(this.#p === this.#fetch(), times.testPointer);
      case 0xa:
        return this.#testEquality(this.#fetch(), addressField);
      case 0xb:
        return this.#testOrder(this.#fetch(), addressField);
      case 0xc:
        this.#pc = (start + 2 + this.#fetchOffset(4)) & addressMask;
        return times.gotoLong;
      case 0xd:
        this.#pc = this.#fetchNibbles(5);
        return times.gotoAbsolute;
      case 0xe:
        this.#call(this.#fetchOffset(4));
        return times.gosubLong;
      default: {
        const address = this.#fetchNibbles(5);
        this.#push(this.#pc);
        this.#pc = address;
        return times.gosubAbsolute;
      }
    }
  }

  // 80
  #executeSystem(): SaturnTime {
    switch (this.#fetch()) {
      case 0x0:
        this.#out = (this.#out & ~0xf) | this.#getNibble(registerC, 0);
        this.#bus.setOutput(this.#out);
        return times.outputShort;
      case 0x1:
        this.#out = this.#getAddress(registerC) & 0xfff;
        this.#bus.setOutput(this.#out);
        return times.output;
      case 0x2:
        this.#readInput(registerA);
        return times.input;
      case 0x3:
        this.#readInput(registerC);
        return times.input;
      case 0x4:
        this.#bus.unconfigure(this.#getAddress(registerC));
        return times.unconfigure;
      case 0x5:
        this.#bus.configure(this.#getAddress(registerC));
        return times.configure;
      case 0x6:
        this.#setLow(registerC, this.#bus.identify());
        return times.identify;
      case 0x7:
        this.isAsleep = !this.#isWakeLevelActive;
        return times.shutdown;
      case 0x8:
        return this.#executeGroup808();
      case 0x9: {
        const sum = this.#getAddress(registerC) + this.#p + 1;
        this.carry = sum > addressMask;
        this.#setLow(registerC, sum);
        return times.addPointer;
      }
      case 0xa:
        this.#bus.reset();
        return times.resetDevices;
      case 0xb:
        return times.busCommandC;
      case 0xc:
        this.#setNibble(registerC, this.#fetch(), this.#p);
        return times.pointerTransfer;
      case 0xd:
        this.#p = this.#getNibble(registerC, this.#fetch());
        return times.pointerTransfer;
      case 0xe: {
        const answers = this.#bus.requestService() & 0xf;
        this.#setNibble(registerC, 0, answers);
        if (answers !== 0) {
          this.#hst |= serviceRequestBit;
        }

        return times.serviceRequest;
      }
      default: {
        const number = this.#fetch();
        const pointer = this.#p;
        this.#p = this.#getNibble(registerC, number);
        this.#setNibble(registerC, number, pointer);
        return times.pointerTransfer;
      }
    }
  }

  /** Four nibbles. The bits 9 to 14 do not exist and read as 0. */
  #readInput(register: number): void {
    this.#setLow(register, this.#bus.readInput(this.#out) & (keyLines | onLine), 4);
  }

  // 808
  #executeGroup808(): SaturnTime {
    const code = this.#fetch();
    switch (code) {
      case 0x0:
        this.areKeyInterruptsOn = true;
        return times.keyInterrupts;
      case 0x1:
        if (this.#fetch() !== 0) {
          return this.#skipUndefined(5);
        }

        this.keyInterruptState = KeyInterruptState.Waiting;
        return times.resetKeyInterrupt;
      case 0x2:
        return times.loadA(this.#loadConstant(registerA));
      case 0x3:
      case 0xd:
        return times.busCommand;
      case 0x4:
      case 0x8:
        this.#changeBit(code, false);
        return times.changeBit;
      case 0x5:
      case 0x9:
        this.#changeBit(code, true);
        return times.changeBit;
      case 0x6:
      case 0xa:
        return this.#test(!this.#isBitSet(code), times.testBit);
      case 0x7:
      case 0xb:
        return this.#test(this.#isBitSet(code), times.testBit);
      case 0xc:
        return this.#jumpThroughMemory(this.#getAddress(registerA));
      case 0xe:
        return this.#jumpThroughMemory(this.#getAddress(registerC));
      default:
        this.areKeyInterruptsOn = false;
        return times.keyInterrupts;
    }
  }

  /** Reads the number of the bit; the code chooses A below 8 and C above. */
  #changeBit(code: number, isSet: boolean): void {
    const bit = this.#fetch();
    const index = (code < 8 ? registerA : registerC) + (bit >> 2);
    const mask = 1 << (bit & 3);
    const nibble = this.#nibbles[index] as number;
    this.#nibbles[index] = isSet ? nibble | mask : nibble & ~mask;
  }

  #isBitSet(code: number): boolean {
    const bit = this.#fetch();
    return (((this.#nibbles[(code < 8 ? registerA : registerC) + (bit >> 2)] as number) >> (bit & 3)) & 1) !== 0;
  }

  #jumpThroughMemory(address: number): SaturnTime {
    const isRegister = this.#bus.isRegisterMemory(address);
    this.#pc = this.#readAddress(address);
    return times.jumpThroughMemory(address, isRegister);
  }

  /** No source describes the code, so it changes nothing. Its nibbles are read already. */
  #skipUndefined(length: number): SaturnTime {
    this.onUndefinedCode?.((this.#pc - length) & addressMask);
    return times.undefinedCode;
  }

  // 81
  #executeGroup81(start: number): SaturnTime {
    const code = this.#fetch();
    if (code <= 0x3) {
      rotateLeft(this.#nibbles, code * nibblesPerRegister);
      return times.rotate;
    }

    if (code <= 0x7) {
      this.#setStickyBit(rotateRight(this.#nibbles, (code & 3) * nibblesPerRegister));
      return times.rotate;
    }

    switch (code) {
      case 0x8: {
        const field = findFieldOrAddress(this.#fetch(), this.#p);
        const selection = this.#fetch();
        return this.#addConstant(field, selection, this.#fetch() + 1);
      }
      case 0x9: {
        const field = findFieldOrAddress(this.#fetch(), this.#p);
        const register = (this.#fetch() & 3) * nibblesPerRegister;
        this.#setStickyBit(shiftBitRight(this.#nibbles, register, lowOf(field), countOf(field)));
        return times.shiftFieldBit(countOf(field));
      }
      case 0xa: {
        const field = findFieldOrAddress(this.#fetch(), this.#p);
        const kind = this.#fetch();
        const selection = this.#fetch();
        if (kind > 2) {
          return this.#skipUndefined(6);
        }

        this.#moveScratch(kind, selection, field);
        return times.scratchField(countOf(field));
      }
      case 0xb:
        return this.#moveProgramCounter(this.#fetch(), start + 4);
      default:
        this.#setStickyBit(shiftBitRight(this.#nibbles, (code & 3) * nibblesPerRegister, 0, 16));
        return times.shiftBit;
    }
  }

  // 81B: bit 0 chooses C instead of A.
  #moveProgramCounter(code: number, next: number): SaturnTime {
    const register = (code & 1) === 0 ? registerA : registerC;
    const target = this.#getAddress(register);
    switch (code) {
      case 0x2:
      case 0x3:
        this.#pc = target;
        return times.jumpToRegister;
      case 0x4:
      case 0x5:
        this.#setLow(register, next);
        return times.readProgramCounter;
      case 0x6:
      case 0x7:
        this.#setLow(register, next);
        this.#pc = target;
        return times.jumpToRegister;
      default:
        return this.#skipUndefined(4);
    }
  }

  // The instructions that calculate with, compare, copy, and shift the fields of the working registers.

  // 0E
  #combine(): SaturnTime {
    const field = findFieldOrAddress(this.#fetch(), this.#p);
    const code = this.#fetch();
    const register = (code & 3) * nibblesPerRegister;
    const isExchanged = (code & 4) !== 0;
    const target = isExchanged ? partnerOf(register) : register;
    const source = isExchanged ? register : partnerOf(register);
    combine(this.#nibbles, target, source, lowOf(field), countOf(field), (code & 8) !== 0);
    return times.logic(countOf(field));
  }

  // 9
  #testRegisters(): SaturnTime {
    const code = this.#fetch();
    const field = findField(code, this.#p);
    return code < 8 ? this.#testEquality(this.#fetch(), field) : this.#testOrder(this.#fetch(), field);
  }

  // 8A and 9a
  #testEquality(code: number, field: SaturnField): SaturnTime {
    const register = (code & 3) * nibblesPerRegister;
    const other = code < 8 ? partnerOf(register) : zero;
    const isEqual = compare(this.#nibbles, register, other, lowOf(field), countOf(field)) === 0;
    return this.#test((code & 4) === 0 ? isEqual : !isEqual, times.testRegister(countOf(field)));
  }

  // 8B and 9b
  #testOrder(code: number, field: SaturnField): SaturnTime {
    const register = (code & 3) * nibblesPerRegister;
    const order = compare(this.#nibbles, register, partnerOf(register), lowOf(field), countOf(field));
    let isTrue: boolean;
    switch (code >> 2) {
      case 0:
        isTrue = order > 0;
        break;
      case 1:
        isTrue = order < 0;
        break;
      case 2:
        isTrue = order >= 0;
        break;
      default:
        isTrue = order <= 0;
    }

    return this.#test(isTrue, times.testRegister(countOf(field)));
  }

  // A and B with a field, C to F with the field A
  #calculate(group: number): SaturnTime {
    const isAddress = group >= 0xc;
    let field = addressField;
    if (!isAddress) {
      const code = this.#fetch();
      field = findField(code, this.#p);
      group = (group === 0xa ? 0xc : 0xe) + (code >> 3);
    }

    const operation = this.#fetch();
    const register = (operation & 3) * nibblesPerRegister;
    const kind = operation >> 2;
    const low = lowOf(field);
    const count = countOf(field);
    switch (group) {
      case 0xc:
        this.#addOrDecrement(kind, register, low, count);
        break;
      case 0xd:
        this.#copyOrExchange(kind, register, low, count);
        break;
      case 0xe:
        this.#subtractOrIncrement(kind, register, low, count);
        break;
      default:
        if (kind === 0) {
          shiftNibbleLeft(this.#nibbles, register, low, count);
          return isAddress ? times.shiftNibbleAddress : times.shiftNibble(count);
        }

        if (kind === 1) {
          this.#setStickyBit(shiftNibbleRight(this.#nibbles, register, low, count));
          return isAddress ? times.shiftNibbleAddress : times.shiftNibble(count);
        }

        this.#negate(kind === 3, register, low, count);
    }

    return isAddress ? times.calculateAddress : times.calculate(count);
  }

  #addOrDecrement(kind: number, register: number, low: number, count: number): void {
    const nibbles = this.#nibbles;
    switch (kind) {
      case 1:
        this.carry = add(nibbles, register, register, register, low, count, false, this.isDecimal);
        break;
      case 3:
        this.carry = subtract(nibbles, register, register, zero, low, count, true, this.isDecimal);
        break;
      default: {
        const isExchanged = kind === 2;
        const target = isExchanged ? partnerOf(register) : register;
        const source = isExchanged ? register : partnerOf(register);
        this.carry = add(nibbles, target, target, source, low, count, false, this.isDecimal);
      }
    }
  }

  #copyOrExchange(kind: number, register: number, low: number, count: number): void {
    const nibbles = this.#nibbles;
    if (kind === 0) {
      clear(nibbles, register, low, count);
      return;
    }

    const isExchanged = kind === 2;
    const target = isExchanged ? partnerOf(register) : register;
    const source = isExchanged ? register : partnerOf(register);
    if (kind === 3) {
      exchange(nibbles, target, source, low, count);
    } else {
      copy(nibbles, target, source, low, count);
    }
  }

  #subtractOrIncrement(kind: number, register: number, low: number, count: number): void {
    const nibbles = this.#nibbles;
    if (kind === 1) {
      this.carry = add(nibbles, register, register, zero, low, count, true, this.isDecimal);
      return;
    }

    const isExchanged = kind === 2;
    const target = isExchanged ? partnerOf(register) : register;
    const source = isExchanged ? register : partnerOf(register);
    this.carry = kind === 3
      ? subtract(nibbles, target, source, target, low, count, false, this.isDecimal)
      : subtract(nibbles, target, target, source, low, count, false, this.isDecimal);
  }

  #negate(isComplement: boolean, register: number, low: number, count: number): void {
    const carry = subtract(this.#nibbles, register, zero, register, low, count, isComplement, this.isDecimal);
    this.carry = carry && !isComplement;
  }

  // 818: always hexadecimal. Bit 3 of the selection chooses the subtraction.
  #addConstant(field: SaturnField, selection: number, value: number): SaturnTime {
    const register = (selection & 3) * nibblesPerRegister;
    const isSubtraction = (selection & 8) !== 0;
    const low = lowOf(field);
    const count = countOf(field);
    if (count === 1) {
      this.#addConstantWithFault(register, low, isSubtraction ? -value : value);
      return times.addConstant(faultyConstantNibbles);
    }

    // The constant is at most 16, so it fills two nibbles of the field.
    const nibbles = this.#nibbles;
    nibbles[constant + low] = value & 0xf;
    nibbles[constant + low + 1] = value >> 4;
    this.carry = isSubtraction
      ? subtract(nibbles, register, register, constant, low, count, false, false)
      : add(nibbles, register, register, constant, low, count, false, false);
    nibbles[constant + low] = 0;
    nibbles[constant + low + 1] = 0;
    return times.addConstant(count);
  }

  /**
   * The error of the hardware with a field of one nibble: the carry does not stop at the end of the field. It runs
   * through the whole register, from nibble 15 on to 0, and into the first nibble again.
   */
  #addConstantWithFault(register: number, first: number, change: number): void {
    for (let i = 0; i < faultyConstantNibbles; i++) {
      const number = (first + i) & 0xf;
      const sum = this.#getNibble(register, number) + change;
      this.#setNibble(register, number, sum);

      // At most one: the constant is at most 16. The shift keeps the sign of a borrow.
      change = sum >> 4;
    }

    this.carry = change !== 0;
  }
}

/** A, or C if bit 2 of the code is set. */
const findDataRegister = (code: number) => ((code & 4) === 0 ? registerA : registerC);

function checkLength(values: readonly unknown[], length: number): void {
  if (values.length !== length) {
    throw new RangeError(`${length} values are needed, not ${values.length}.`);
  }
}
