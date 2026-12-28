import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { calcseum } from '../../tests/calcseum';
import { DisplayReader, type DisplayText, Screen } from './display-reader';
import { Hp48gxAnnunciators, Hp48gxEmulator, type Hp48gxKey, hp48gxKeys, type Hp48gxPicture, type Hp48gxRom, parseRomFile } from './emulator';
import { parseKeys } from './shared-cases';
import { stateVersion } from './state-frame';

/**
 * The emulator with the ROM file that a person has put into the folder `roms` of Calcseum, where Git ignores it.
 * Without the file, as on GitHub, the tests that need it are skipped. A port of OriginalProgram.cs of Calcseum.
 */
export const romName = 'gxrom-k';
export const romPath = join(calcseum, 'roms', romName);
export const hasRom = existsSync(romPath);

const step = 25;
const longest = 60_000;

let file: Hp48gxRom | undefined;
let sharedReader: DisplayReader | undefined;

export function readRom(): Hp48gxRom {
  if (!file) {
    const result = parseRomFile(new Uint8Array(readFileSync(romPath)), romName);
    if (result.problem !== undefined) {
      throw new Error(result.problem);
    }

    file = result.rom;
  }

  return file;
}

export class OriginalProgram {
  readonly emulator: Hp48gxEmulator;

  /** The milliseconds that this class let pass, without the time that a test gave to the emulator itself. */
  elapsed = 0;

  private constructor(emulator: Hp48gxEmulator) {
    this.emulator = emulator;
  }

  /** Learned once, from a program of its own. */
  static get reader(): DisplayReader {
    sharedReader ??= DisplayReader.learn(OriginalProgram.startWithEmptyStack());
    return sharedReader;
  }

  /**
   * The first start with an empty memory, up to the question.
   * @param time The clock is set to this local time before the program starts.
   */
  static start(time?: Date): OriginalProgram {
    const program = new OriginalProgram(new Hp48gxEmulator(readRom()));
    if (time) {
      program.emulator.setClock(time);
    }

    program.advance(3000);
    program.waitUntilIdle();
    return program;
  }

  /** Answers NO to the question of the first start and clears the message. */
  static startWithEmptyStack(time?: Date): OriginalProgram {
    const program = OriginalProgram.start(time);
    program.answerNo();
    program.press('ON');
    return program;
  }

  /** Drives an emulator that a test restored itself. */
  static continue(emulator: Hp48gxEmulator): OriginalProgram {
    return new OriginalProgram(emulator);
  }

  /** Goes on in the kept state in a new emulator, as after a return to the calculator. */
  closeAndOpen(): OriginalProgram {
    const emulator = Hp48gxEmulator.restore(readRom(), { version: stateVersion, content: this.emulator.save() });
    if (!emulator) {
      throw new Error('The state is not usable.');
    }

    return new OriginalProgram(emulator);
  }

  get isBusy(): boolean {
    return this.emulator.readPicture().hasAnnunciator(Hp48gxAnnunciators.Busy);
  }

  advance(milliseconds: number): void {
    this.emulator.advance(milliseconds);
    this.elapsed += milliseconds;
  }

  /**
   * NO clears the memory and starts a tone, without the sign for busy. The program takes keys in the first 1.4 s, but
   * then clears them with the memory (hp48gx-hardware.md, 12.1).
   */
  answerNo(): void {
    this.press('F');
    this.advance(5000);
    this.waitUntilIdle();
  }

  /** Presses the keys one by one, and each only when the program has finished the one before. */
  press(keys: string): void {
    for (const press of parseKeys(keys)) {
      this.tap(press.key ?? this.#findMenuKey(press.label));
    }
  }

  tap(key: Hp48gxKey): void {
    this.emulator.press(key);
    this.advance(50);
    this.emulator.release(key);
    this.advance(50);
    this.waitUntilIdle();
  }

  /** Holds ON while the other key is pressed. */
  tapWithOn(key: Hp48gxKey): void {
    this.emulator.press('On');
    this.advance(200);
    this.emulator.press(key);
    this.advance(200);
    this.emulator.release(key);
    this.advance(200);
    this.emulator.release('On');
    this.advance(1000);
    this.waitUntilIdle();
  }

  /** Waits until the sign for busy has been off for a while. */
  waitUntilIdle(): void {
    let idle = 0;
    for (let time = 0; idle < 4; time += step) {
      if (time >= longest) {
        throw new Error('The program is still busy.');
      }

      this.advance(step);
      idle = this.isBusy ? 0 : idle + 1;
    }
  }

  /** Watches the display long enough to see what blinks. */
  look(): Screen {
    this.waitUntilIdle();
    const pictures: Hp48gxPicture[] = [];
    for (let i = 0; i < 60; i++) {
      this.advance(step);
      pictures.push(this.emulator.readPicture());
    }

    return new Screen(pictures);
  }

  read(): DisplayText {
    return OriginalProgram.reader.read(this.look());
  }

  readPicture(): Hp48gxPicture {
    return this.emulator.readPicture();
  }

  #findMenuKey(label: string): Hp48gxKey {
    const text = this.read();
    const index = text.menu.findIndex(text.isLabel(label));
    if (index < 0) {
      throw new Error(`No menu key has the label ${label}.\n${text}`);
    }

    return hp48gxKeys[index]!;
  }
}
