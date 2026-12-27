/**
 * The times of all instructions, in quarter cycles, from the column GX and the section Cycles of hp48gx-processor.md.
 * A time is one number, so that a step creates no object: the units times 2, plus 1 if the instruction takes longer at
 * an odd address. `same` is the same at each address of the instruction, `odd` takes longer at an odd one.
 */
export type SaturnTime = number;

const oddAddress = 5;
const jumpTaken = 19;

const same = (units: number): SaturnTime => units * 2;

const odd = (units: number): SaturnTime => units * 2 + 1;

const isOdd = (value: number) => (value & 1) !== 0;

/** The time with a taken jump or return. */
export const taken = (time: SaturnTime): SaturnTime => time + jumpTaken * 2;

/** The units of the time for an instruction that starts at this address. */
export const at = (time: SaturnTime, address: number): number => (time >> 1) + (time & address & 1) * oddAddress;

// Returns, modes, status
export const returnTime = same(28);
export const mode = same(11);
export const stackTransfer = same(21);
export const statusTransfer = same(15);
export const countPointer = same(11);

// Scratch registers and pointers
export const scratch = odd(43);
export const dataPointer = odd(21);
export const dataPointerShort = odd(19);
export const dataPointerAdd = odd(19);
export const dataPointerLoad2 = same(18);
export const dataPointerLoad4 = same(27);
export const dataPointerLoad5 = odd(29);

// Constants and jumps
export const loadPointer = same(9);
export const jumpOnCarry = odd(11);
export const goto = same(37);
export const gosub = same(39);
export const gotoLong = same(46);
export const gotoAbsolute = odd(48);
export const gosubLong = same(48);
export const gosubAbsolute = odd(50);
export const jumpToRegister = same(47);
export const readProgramCounter = same(28);

// System
export const outputShort = odd(13);
export const output = odd(17);
export const input = same(186);
export const unconfigure = odd(34);
export const configure = odd(34);
export const identify = odd(32);
export const shutdown = odd(22);
export const resetDevices = odd(22);
export const keyInterrupts = same(20);
export const resetKeyInterrupt = odd(22);
export const busCommand = same(29);
export const busCommandC = odd(22);
export const changeBit = odd(22);
export const testBit = odd(33);
export const addPointer = odd(21);
export const pointerTransfer = same(22);
export const serviceRequest = odd(24);
export const undefinedCode = same(22);

// Status bits and pointer tests
export const clearHardwareStatus = odd(11);
export const testHardwareStatus = odd(22);
export const changeStatus = odd(13);
export const testStatus = odd(24);
export const testPointer = odd(22);

// Shifts of a whole register
export const rotate = odd(47);
export const shiftBit = odd(45);

// Fields, by their number of nibbles
export const logic = (nibbles: number) => same(18 + 2 * nibbles);

export const addConstant = (nibbles: number) => same(25 + 2 * nibbles);

export const shiftFieldBit = (nibbles: number) => odd(22 + 2 * nibbles);

export const scratchField = (nibbles: number) => same(27 + 2 * nibbles);

export const testRegister = (nibbles: number) => odd(22 + 2 * nibbles);

/** Arithmetic, copy, and exchange in the codes with three nibbles. */
export const calculate = (nibbles: number) => odd(11 + 2 * nibbles);

/** The same in the short codes of the field A. */
export const calculateAddress = same(19);

export const shiftNibble = (nibbles: number) => odd(13 + 2 * nibbles);

export const shiftNibbleAddress = same(21);

// Constants of 1 to 16 nibbles
export const loadC = (nibbles: number) =>
  isOdd(nibbles) ? odd(11 + 9 * ((nibbles - 1) >> 1)) : same(18 + 9 * ((nibbles - 2) >> 1));

export const loadA = (nibbles: number) =>
  isOdd(nibbles) ? same(27 + 9 * ((nibbles - 1) >> 1)) : odd(29 + 9 * ((nibbles - 2) >> 1));

// Memory. The address is that of the data; registers are the memory of the hardware registers.
export const readAddressField = (address: number, isRegister: boolean) =>
  odd(isRegister ? 46 : isOdd(address) ? 66 : 61);

export const readByte = (isRegister: boolean) => odd(isRegister ? 40 : 50);

export const writeAddressField = (isRegister: boolean) => odd(isRegister ? 44 : 68);

export const writeByte = (address: number, isRegister: boolean) => odd(isRegister ? 38 : isOdd(address) ? 62 : 44);

export function read(nibbles: number, address: number, isRegister: boolean): SaturnTime {
  if (isRegister) {
    return same(54 + 2 * nibbles);
  }

  return isOdd(nibbles)
    ? same((isOdd(address) ? 66 : 61) + 9 * ((nibbles - 1) >> 1))
    : same(68 + 9 * ((nibbles - 2) >> 1));
}

export function write(nibbles: number, address: number, isRegister: boolean): SaturnTime {
  if (isRegister) {
    return same(52 + 2 * nibbles);
  }

  return isOdd(nibbles) ? same(66 + 5 * (nibbles - 1)) : same((isOdd(address) ? 80 : 62) + 5 * (nibbles - 2));
}

export const jumpThroughMemory = (address: number, isRegister: boolean) =>
  same(isRegister ? 61 : isOdd(address) ? 81 : 76);
