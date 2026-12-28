import type { KeyQueue } from './key-queue';
import { type Hp48gxMachine, unitsPerSecond } from './machine';
import {
  isPrimitive, type LoadedFile, prologues, readNumber, readObjectFile, semi, sizeOfObject, type TextFile, writeNumber,
  writeObjectFile,
} from './object-file';

/** A load or a save of an object. It is done when the program allowed it, or at once if it is refused. */
export interface ObjectExchange {
  readonly isDone: boolean;
  /** Why it was refused; undefined if it worked. */
  readonly reason?: string;
  /** The bytes of the file of a save that worked. */
  readonly file?: Uint8Array<ArrayBuffer>;
}

type OpenExchange = { -readonly [Name in keyof ObjectExchange]: ObjectExchange[Name] };

/** What the program does now, as far as it matters for an exchange. */
type ProgramState = 'wait' | 'ready' | 'off' | 'otherEnvironment' | 'commandLine';

/** The parse of a text that has started. */
interface Parse {
  /** The time of the machine at its start; it moves with the origin. */
  start: number;
  /** The depth of the stack before it. */
  readonly depth: number;
  readonly text: TextFile;
  /** The address of the helper secondary: while it is on level 1, EVAL has not run. */
  readonly helper: number;
  isCancelled: boolean;
  /** The program did not come back to the stack, and ON was pressed to lead it there. */
  isRecovering: boolean;
}

// Pointers in the RAM (hp48gx-objects.md, 3.1).
const tempTopPlace = 0x806ee;
const returnTopPlace = 0x806f3;
const stackTopPlace = 0x806f8;
const stackBottomPlace = 0x806fd;
const freeMemoryPlace = 0x807ed;

/** System flag −51, the fraction mark: bit 2 of this nibble, set for a comma (hp48gx-objects.md, 3.1). */
const fractionMarkFlag = 0x8084f;
const fractionMarkBit = 0x4;

/** The nibbles that are set while a command line is open (hp48gx-objects.md, 3.8, rule 3). */
const commandLine1 = 0x80805;
const commandLine2 = 0x8080a;

const ramStart = 0x80000;
const endOfMemory = 1 << 20;
const addressMask = 0xf_ffff;

/** The awake state of the key wait (hp48gx-objects.md, 3.6). */
const awakeOut = 0x1ff;

const palparse = 0x238a4;
const trueObject = 0x03a81;
const falseObject = 0x03ac0;
const programStart = 0x2349c;

/** 2 s: after this time at the key wait with the helper still on level 1, EVAL has failed. */
const longestEval = 2 * unitsPerSecond;

/** A margin for one stack level and 5 nibbles (hp48gx-objects.md, 3.7, step 1). */
const margin = 10;

/** The top six entries of the RPL return stack at the key wait of the stack (hp48gx-objects.md, 3.8, rule 2). */
const stackWait = [0x385b6, 0x385ca, 0x4204b, 0x420af, 0x42190, 0x421c2];

/** The secondary that runs palparse: `:: palparse ;` (hp48gx-objects.md, 2.4). */
const helper = toNibbles(prologues.program, palparse, semi);

const insufficientMemory =
  'The object does not fit into the free memory of the calculator (Insufficient Memory). Run MEM or delete objects, then try again.';
const cancelled = 'The transfer was cancelled.';
const unreadableText = 'The calculator could not read the text.';
const noObjectInText = 'The text in the file holds no object.';

/**
 * Puts an object on level 1 of the stack, or reads it from there, by the RAM of revision K (hp48gx-objects.md, 3.7 and
 * 3.8). It waits until the program waits for a key at the stack; text goes through the parser of the ROM.
 * ObjectTransfer.cs of Calcseum is the reference.
 */
export class ObjectTransfer {
  readonly #machine: Hp48gxMachine;
  readonly #keys: KeyQueue;
  readonly #revision: string;

  #current: OpenExchange | undefined;

  /** What a load puts on the stack; undefined for a save. */
  #loaded: LoadedFile | undefined;

  #parse: Parse | undefined;

  /** The user keys wait until the keys of the engine are done. */
  #isReleasingKeys = false;

  /** ON was pressed before a parse, so that no shift or alpha waits when EVAL comes. */
  #hasPressedOnFirst = false;

  constructor(machine: Hp48gxMachine, keys: KeyQueue, revision: string) {
    this.#machine = machine;
    this.#keys = keys;
    this.#revision = revision;
  }

  /** A text is parsed, or the engine still presses its own keys. */
  get isExchanging(): boolean {
    return this.#parse !== undefined || this.#keys.isHoldingUserKeys;
  }

  load(file: Uint8Array): ObjectExchange {
    const refusal = this.#findRefusal();
    if (refusal !== undefined) {
      return refused(refusal);
    }

    const loaded = readObjectFile(file);
    if (loaded.reason !== undefined) {
      return refused(loaded.reason);
    }

    if (loaded.text?.isEmpty) {
      return refused(noObjectInText);
    }

    this.#loaded = loaded;
    return (this.#current = { isDone: false });
  }

  save(): ObjectExchange {
    const refusal = this.#findRefusal();
    if (refusal !== undefined) {
      return refused(refusal);
    }

    this.#loaded = undefined;
    return (this.#current = { isDone: false });
  }

  /** Ends an exchange that waits with a reason. A started parse is finished first. */
  cancel(): void {
    if (this.#parse) {
      this.#parse.isCancelled = true;
    } else if (this.#current) {
      this.#finish(cancelled);
    }
  }

  /** The emulator moved the origin of the time of the machine back by these units. */
  moveTime(units: number): void {
    if (this.#parse) {
      this.#parse.start -= units;
    }
  }

  /** Goes on with the exchange, if the program allows it now. It runs before each step. */
  update(): void {
    const keys = this.#keys;
    if (this.#isReleasingKeys && !keys.hasOwnKeys) {
      this.#isReleasingKeys = false;
      keys.isHoldingUserKeys = false;
    }

    if (this.#current === undefined) {
      return;
    }

    const state = this.#findState();
    const parse = this.#parse;
    if (parse) {
      // EVAL has not run while the helper is still on level 1; this cannot last long.
      if (state !== 'wait'
        && (parse.isRecovering || this.#depth !== parse.depth + 2 || this.#level(1) !== parse.helper
          || this.#machine.time >= parse.start + longestEval)) {
        this.#endParse(parse, state);
      }

      return;
    }

    switch (state) {
      case 'wait':
        return;
      case 'off':
        this.#finish('The calculator is off. Switch it on with ON first.');
        return;
      case 'otherEnvironment':
        this.#finish('The calculator does not show the stack, for example because an input form or a program waits for a key. Leave it with ON first.');
        return;
      case 'commandLine':
        this.#finish('A command line is open. Enter it or cancel it with ON first.');
        return;
    }

    const loaded = this.#loaded;
    if (loaded === undefined) {
      this.#saveLevel1();
    } else if (loaded.nibbles) {
      const reason = this.#push(loaded.nibbles);
      if (reason === undefined) {
        this.#pressOn();
      }

      this.#finish(reason);
    } else if (!this.#hasPressedOnFirst) {
      // A pending shift or alpha (3.8 counts them as the stack) would change EVAL; ON clears them (4).
      this.#hasPressedOnFirst = true;
      this.#tapOwnKey('On');
    } else if (loaded.text) {
      this.#startParse(loaded.text);
    }
  }

  #findRefusal(): string | undefined {
    if (this.#revision !== 'K') {
      return `Objects can be loaded and saved only with revision K of the ROM; this one is revision ${this.#revision}.`;
    }

    return this.#current ? 'Another load or save waits.' : undefined;
  }

  #saveLevel1(): void {
    if (this.#depth === 0) {
      this.#finish('The stack is empty, so there is nothing to save.');
      return;
    }

    const address = this.#level(1);
    if (isPrimitive(this.#fetch, address)) {
      this.#finish('The object on level 1 is a part of the ROM that cannot be saved.');
      return;
    }

    const size = sizeOfObject(this.#fetch, address, endOfMemory, false);
    if (size === undefined) {
      this.#finish('The object on level 1 has an unknown size, so it cannot be saved.');
      return;
    }

    this.#finish(undefined, writeObjectFile(this.#revision, this.#copy(address, size)));
  }

  #startParse(text: TextFile): void {
    const characters = text.forCalculator(this.#isCommaMark ? ',' : '.');
    const depth = this.#depth;
    const length = 5 + 2 * characters.length;
    const textObject = new Uint8Array(5 + length);
    writeNumber(textObject, 0, prologues.string);
    writeNumber(textObject, 5, length);
    for (let i = 0; i < characters.length; i++) {
      textObject[10 + 2 * i] = characters[i]! & 0xf;
      textObject[11 + 2 * i] = characters[i]! >> 4;
    }

    // Two entries, two stack levels, and the margin.
    if (!this.#hasRoomFor(textObject.length + 6 + helper.length + 6 + 10 + margin)) {
      this.#finish(insufficientMemory);
      return;
    }

    const reason = this.#push(textObject) ?? this.#push(helper);
    if (reason !== undefined) {
      this.#dropTo(depth);
      this.#finish(reason);
      return;
    }

    this.#hasPressedOnFirst = false;
    this.#parse = {
      start: this.#machine.time, depth, text, helper: this.#level(1), isCancelled: false, isRecovering: false,
    };
    this.#tapOwnKey('Eval');
  }

  /** The program waits for a key again after EVAL: it takes the result of palparse from the stack. */
  #endParse(parse: Parse, state: ProgramState): void {
    if (state !== 'ready') {
      if (!parse.isRecovering) {
        // Not at the key wait of the stack, for example after an error of the ROM: ON leads back to it.
        parse.isRecovering = true;
        this.#keys.tap('On');
        return;
      }

      // Still not at the stack: the stack cannot be put back safely, so it stays as it is.
      this.#parse = undefined;
      this.#finish(unreadableText);
      return;
    }

    this.#parse = undefined;
    const reason = this.#takeResult(parse);
    if (reason !== undefined) {
      this.#dropTo(parse.depth);
    }

    this.#pressOn();
    this.#finish(reason);
  }

  /** Leaves the parsed object on level 1, or gives the reason why there is none. */
  #takeResult(parse: Parse): string | undefined {
    if (parse.isCancelled) {
      return cancelled;
    }

    if (parse.isRecovering) {
      return unreadableText;
    }

    const depth = this.#depth;
    if (depth === parse.depth + 2 && this.#level(1) === trueObject) {
      this.#drop(1);
      return this.#unwrap(parse.depth);
    }

    if (depth === parse.depth + 4 && this.#level(1) === falseObject) {
      const { line, column } = parse.text.position(this.#findErrorIndex());
      return `The text is not valid at line ${line}, column ${column}.`;
    }

    return unreadableText;
  }

  /**
   * The parsed object is on level 1. A single program comes as `:: 2349C program ;`; it is replaced by a copy of the
   * program, and an empty secondary is refused (hp48gx-objects.md, 9).
   */
  #unwrap(oldDepth: number): string | undefined {
    const address = this.#level(1);
    if (this.#pointer(address) !== prologues.program) {
      return undefined;
    }

    const first = this.#pointer(address + 5);
    if (first === semi) {
      return noObjectInText;
    }

    const inner = address + 10;
    if (first !== programStart || this.#pointer(inner) !== prologues.program) {
      return undefined;
    }

    const size = sizeOfObject(this.#fetch, inner, endOfMemory, false);
    if (size === undefined || this.#pointer(inner + size) !== semi) {
      return undefined;
    }

    const program = this.#copy(inner, size);
    this.#dropTo(oldDepth);
    return this.#push(program);
  }

  /** The index in the text of the token that palparse refused: the position on level 3 is behind it. */
  #findErrorIndex(): number {
    const position = this.#pointer(this.#level(3) + 5);
    const token = this.#level(2);
    const tokenLength = this.#pointer(token) === prologues.string ? Math.trunc((this.#pointer(token + 5) - 5) / 2) : 0;
    const index = position - 1 - tokenLength;
    return index >= 0 ? index : Math.max(0, position - 1);
  }

  /** Puts an object on level 1 (hp48gx-objects.md, 3.7). The result is the reason if it does not fit. */
  #push(nibbles: Uint8Array): string | undefined {
    const entry = nibbles.length + 6;
    if (!this.#hasRoomFor(entry + margin)) {
      return insufficientMemory;
    }

    const tempTop = this.#pointer(tempTopPlace);
    const returnTop = this.#pointer(returnTopPlace);
    const ram = this.#machine.ram;
    const place = tempTop - ramStart;
    ram.copyWithin(place + entry, place, returnTop - ramStart);
    ram[place] = 0;
    ram.set(nibbles, place + 1);
    writeNumber(ram, place + 1 + nibbles.length, entry);
    this.#setPointer(tempTopPlace, tempTop + entry);
    this.#setPointer(returnTopPlace, returnTop + entry);
    const stackTop = this.#pointer(stackTopPlace) - 5;
    this.#setPointer(stackTopPlace, stackTop);
    this.#setPointer(stackTop, tempTop + 1);
    this.#updateRegisters();
    return undefined;
  }

  #drop(levels: number): void {
    this.#setPointer(stackTopPlace, this.#pointer(stackTopPlace) + 5 * levels);
    this.#updateRegisters();
  }

  /** Drops what lies above this depth. */
  #dropTo(depth: number): void {
    const levels = this.#depth - depth;
    if (levels > 0) {
      this.#drop(levels);
    }
  }

  /** AVMEM in 5-nibble units, and B(A) and D(A) as the program keeps them (hp48gx-objects.md, 3.6 and 3.7). */
  #updateRegisters(): void {
    const returnTop = this.#pointer(returnTopPlace);
    const free = Math.trunc((this.#pointer(stackTopPlace) - returnTop) / 5);
    this.#setPointer(freeMemoryPlace, free);
    const processor = this.#machine.processor;
    processor.b = withAddressField(processor.b, returnTop);
    processor.d = withAddressField(processor.d, free);
  }

  #hasRoomFor(nibbles: number): boolean {
    return this.#pointer(stackTopPlace) - this.#pointer(returnTopPlace) >= nibbles;
  }

  #pressOn(): void {
    this.#tapOwnKey('On');
    this.#isReleasingKeys = true;
  }

  /** The keys of the user wait until {@link update} lets them go on. */
  #tapOwnKey(key: 'On' | 'Eval'): void {
    this.#isReleasingKeys = false;
    this.#keys.isHoldingUserKeys = true;
    this.#keys.tap(key);
  }

  #finish(reason?: string, file?: Uint8Array<ArrayBuffer>): void {
    const exchange = this.#current!;
    this.#current = undefined;
    this.#loaded = undefined;
    this.#hasPressedOnFirst = false;
    if (this.#keys.isHoldingUserKeys) {
      this.#isReleasingKeys = true;
    }

    exchange.isDone = true;
    if (reason !== undefined) {
      exchange.reason = reason;
    }

    if (file !== undefined) {
      exchange.file = file;
    }
  }

  #findState(): ProgramState {
    const machine = this.#machine;
    const processor = machine.processor;
    if (machine.isSwitchedOff) {
      return 'off';
    }

    if (!processor.isAsleep || processor.isInInterrupt || processor.out !== awakeOut || !processor.areKeyInterruptsOn) {
      return 'wait';
    }

    // While the engine holds the keys of the user back, only its own keys must be done.
    const keys = this.#keys;
    if (!(keys.isHoldingUserKeys ? keys.areOwnKeysDone : keys.isIdle)) {
      return 'wait';
    }

    const firstEntry = this.#pointer(returnTopPlace) - 5 * stackWait.length;
    if (firstEntry < this.#pointer(tempTopPlace)
      || stackWait.some((entry, i) => this.#pointer(firstEntry + 5 * i) !== entry)) {
      return 'otherEnvironment';
    }

    return (this.#fetch(commandLine1) & 0x2) !== 0 || (this.#fetch(commandLine2) & 0x1) !== 0 ? 'commandLine' : 'ready';
  }

  get #isCommaMark(): boolean {
    return (this.#fetch(fractionMarkFlag) & fractionMarkBit) !== 0;
  }

  /** The depth of the stack (hp48gx-objects.md, 3.2). */
  get #depth(): number {
    return Math.trunc((this.#pointer(stackBottomPlace) - this.#pointer(stackTopPlace)) / 5) - 1;
  }

  /** The address of the object on this level. */
  #level(level: number): number {
    return this.#pointer(this.#pointer(stackTopPlace) + 5 * (level - 1));
  }

  #pointer(address: number): number {
    return readNumber(this.#fetch, address, 5);
  }

  #setPointer(address: number, value: number): void {
    writeNumber(this.#machine.ram, address - ramStart, value);
  }

  #copy(address: number, size: number): Uint8Array {
    return Uint8Array.from({ length: size }, (_, i) => this.#fetch(address + i));
  }

  readonly #fetch = (address: number): number => this.#machine.fetch(address & addressMask);
}

const refused = (reason: string): ObjectExchange => ({ isDone: true, reason });

const withAddressField = (register: bigint, value: number): bigint =>
  (register & ~BigInt(addressMask)) | BigInt(value & addressMask);

function toNibbles(...numbers: number[]): Uint8Array {
  const nibbles = new Uint8Array(5 * numbers.length);
  numbers.forEach((number, i) => writeNumber(nibbles, 5 * i, number));
  return nibbles;
}
