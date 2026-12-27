import { Hp48gxPicture } from './picture';

/**
 * Reads the text of the display of the original program. It has no imports of Node and no test framework, so the tests
 * of the engine and those of the browser can both use it. A port of DisplayReader.cs of Calcseum.
 */

const width = Hp48gxPicture.width;
const height = Hp48gxPicture.height;

/** What the reader needs of a picture: that of the engine, or one that a browser test made from the page. */
export interface PictureLike {
  isDark(x: number, y: number): boolean;
  readonly annunciators: number;
}

/** What drives the program while the reader learns its fonts: the emulator in a test, or a page in a browser. */
export interface ReaderDriver {
  /** Presses keys in the form of the shared cases, each only when the program has finished the one before. */
  press(keys: string): void;
  readPicture(): PictureLike;
}

/** The display over a short time: its last picture, and the pixels that blinked. */
export class Screen {
  readonly picture: PictureLike;
  readonly #isBlinking: Uint8Array;

  constructor(pictures: readonly PictureLike[]) {
    const last = pictures[pictures.length - 1];
    if (!last) {
      throw new RangeError('A screen needs at least one picture.');
    }

    this.picture = last;
    this.#isBlinking = new Uint8Array(width * height);
    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) {
        const isDark = last.isDark(x, y);
        this.#isBlinking[y * width + x] = pictures.some((picture) => picture.isDark(x, y) !== isDark) ? 1 : 0;
      }
    }
  }

  /** The pixels of one column from top to bottom, bit 0 is the first. Outside of the display all is light. */
  column(x: number, top: number, rows: number, isInverted = false): number {
    const picture = this.picture;
    return readBits(x, top, rows, isInverted ? (column, row) => !picture.isDark(column, row) : (column, row) => picture.isDark(column, row));
  }

  isBlinking(left: number, columns: number, top: number, rows: number): boolean {
    for (let x = left; x < left + columns; x++) {
      if (readBits(x, top, rows, (column, row) => this.#isBlinking[row * width + column] === 1) !== 0) {
        return true;
      }
    }

    return false;
  }

  get isLight(): boolean {
    for (let x = 0; x < width; x++) {
      if (this.column(x, 0, 32) !== 0 || this.column(x, 32, 32) !== 0) {
        return false;
      }
    }

    return true;
  }

  /** The picture as text, for the message of a failed test. */
  draw(): string {
    let text = '';
    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x++) {
        text += ' ▀▄█'[this.column(x, y, 2)];
      }

      text += '\n';
    }

    return text;
  }
}

function readBits(x: number, top: number, rows: number, isSet: (column: number, row: number) => boolean): number {
  let bits = 0;
  for (let row = 0; row < rows; row++) {
    if (x < width && top + row < height && isSet(x, top + row)) {
      bits |= 1 << row;
    }
  }

  return bits;
}

/** The shape of a character as the program has drawn it, column by column. */
export class Glyph {
  readonly character: string;
  readonly columns: readonly number[];

  constructor(character: string, columns: readonly number[]) {
    this.character = character;
    this.columns = columns;
  }

  get isBlank(): boolean {
    return this.columns.every((column) => column === 0);
  }
}

/** One of the three fonts of the program. The shapes are only in memory. */
export class Font {
  /** The distance of two lines. */
  readonly height: number;
  readonly shapes: readonly Glyph[];
  readonly #sameShape = new Map<string, string>();
  readonly #glyphs = new Map<string, Glyph>();

  /** @param glyphs The first one of equal shapes stands for all of them. */
  constructor(lineHeight: number, glyphs: Iterable<Glyph>) {
    this.height = lineHeight;
    const first = new Map<string, string>();
    for (const glyph of glyphs) {
      const shape = glyph.columns.join(',');
      if (!first.has(shape)) {
        first.set(shape, glyph.character);
      }

      this.#sameShape.set(glyph.character, first.get(shape)!);
      this.#glyphs.set(glyph.character, glyph);
    }

    this.shapes = [...first.values()].map((character) => this.#glyphs.get(character)!);
  }

  /** The text as the reader gives it back: a zero and the letter O can have the same shape. */
  simplify(text: string): string {
    return Array.from(text, (c) => this.#sameShape.get(c) ?? c).join('');
  }

  /** The columns of a text without the light ones at both ends; undefined if the font lacks a character. */
  draw(text: string): number[] | undefined {
    const characters = Array.from(text);
    if (!characters.every((c) => this.#glyphs.has(c))) {
      return undefined;
    }

    const columns = characters.flatMap((c) => this.#glyphs.get(c)!.columns);
    let start = 0;
    while (start < columns.length && columns[start] === 0) {
      start++;
    }

    let end = columns.length;
    while (end > start && columns[end - 1] === 0) {
      end--;
    }

    return columns.slice(start, end);
  }
}

/** A line of text, with one space instead of several. */
export interface TextLine {
  readonly text: string;
  readonly font: Font;
}

/**
 * What the display says. `lines` are the lines between the status area and the menu without the empty ones, `menu`
 * the six labels. `▯` is a cell with an unknown shape, `◆` one that blinks.
 */
export class DisplayText {
  readonly screen: Screen;
  readonly lines: readonly TextLine[];
  readonly menu: readonly string[];
  readonly fonts: readonly Font[];

  constructor(screen: Screen, lines: readonly TextLine[], menu: readonly string[], fonts: readonly Font[]) {
    this.screen = screen;
    this.lines = lines;
    this.menu = menu;
    this.fonts = fonts;
  }

  /**
   * Compares a label. In CANCL, the program draws each C as narrow as an opening parenthesis, so that the five letters
   * fit; no label of the guides has a parenthesis.
   */
  isLabel(label: string): (actual: string) => boolean {
    const expected = this.fonts[0]!.simplify(label).replaceAll('(', 'C');
    return (actual) => actual.replaceAll('(', 'C') === expected;
  }

  /** Whether a text stands anywhere in the display, in one of the fonts, dark or light. */
  shows(text: string): boolean {
    return this.fonts.some((font) => {
      const columns = font.draw(text);
      if (!columns || columns.length === 0) {
        return false;
      }

      for (let top = 0; top < height - font.height + 2; top++) {
        if (this.#isAt(columns, top, font.height, false) || this.#isAt(columns, top, font.height, true)) {
          return true;
        }
      }

      return false;
    });
  }

  toString(): string {
    return `${this.lines.map((line) => line.text).join('\n')}\nmenu ${this.menu.join(' | ')}\n${this.screen.draw()}`;
  }

  #isAt(columns: readonly number[], top: number, lineHeight: number, isInverted: boolean): boolean {
    // The last row of a cell is the gap to the next line. A frame or a line may stand there.
    const mask = (1 << (lineHeight - 1)) - 1;
    const row = Array.from({ length: width }, (_, x) => this.screen.column(x, top, lineHeight - 1, isInverted));
    for (let left = 0; left < Math.max(0, row.length - columns.length + 1); left++) {
      if (columns.every((column, i) => row[left + i] === (column & mask))) {
        return true;
      }
    }

    return false;
  }
}

const unknown = '▯';
const cursor = '◆';
const cellWidth = 6;
const stackTop = 16;
const menuTop = 56;
const menuKeyWidth = 22;
const labelWidth = 21;

/**
 * The characters 128 to 159 of the HP 48; from 160 on they are those of Latin-1. 129, an x with a bar, is one character
 * on the calculator but not here, so it is left out. A wrong one cannot make a case pass, because the cases have the
 * characters of the guides.
 */
const specialCharacters = Array.from('∠▯∇√∫Σ▶π∂≤≥≠α→←↓↑γδεηθλρστωΔΠΩ■∞');

/**
 * Reads the text of the display. No document names the place of the fonts in the ROM, so the program itself draws its
 * characters first, and the reader compares the display with them (story 1 of the HP 48GX, Design Notes).
 */
export class DisplayReader {
  readonly #fonts: readonly Font[];

  private constructor(fonts: readonly Font[]) {
    this.#fonts = fonts;
  }

  /** The small font of the menu, and the two larger ones of the lines. */
  get fonts(): readonly Font[] {
    return this.#fonts;
  }

  /**
   * Types and runs a small program that draws characters in a line at the top of the display. It takes the first and
   * the last code, a text that stands behind each character, and the size of the font. The driver must start with the
   * empty stack after the first start.
   */
  static learn(driver: ReaderDriver): DisplayReader {
    driver.press(
      'LS(−) α α RS(0) SPC A SPC B SPC T SPC S SPC LS(−) RS(−) RS(−) SPC '
        + 'A SPC B SPC F O R SPC J SPC J SPC C H R SPC + SPC T SPC + SPC N E X T SPC '
        + 'S SPC RS(0) G R O B SPC RS(0) L C D SPC 7 SPC F R E E Z E ENTER \' α Q STO',
    );
    return new DisplayReader([
      new Font(6, sort(learnSmallFont(driver))),
      new Font(8, sort(learnFont(driver, 2, 8))),
      new Font(10, sort(learnFont(driver, 3, 10))),
    ]);
  }

  read(screen: Screen): DisplayText {
    return new DisplayText(
      screen,
      this.#readLines(screen),
      Array.from({ length: 6 }, (_, key) => this.#readLabel(screen, key * menuKeyWidth)),
      this.#fonts,
    );
  }

  /**
   * The lines have one of the two larger fonts, and small gaps can stand between them. Of all ways to divide the area,
   * the one with the fewest unknown cells is right.
   */
  #readLines(screen: Screen): TextLine[] {
    const best: ({ cost: number; lines: TextLine[] } | undefined)[] = new Array(menuTop + 1);
    best[stackTop] = { cost: 0, lines: [] };
    const improve = (top: number, cost: number, lines: TextLine[]) => {
      const old = best[top];
      if (!old || cost < old.cost) {
        best[top] = { cost, lines };
      }
    };

    for (let top = stackTop; top < menuTop; top++) {
      const here = best[top];
      if (!here) {
        continue;
      }

      let dark = 0;
      for (let x = 0; x < width; x++) {
        dark += screen.column(x, top, 1) !== 0 ? 1 : 0;
      }

      improve(top + 1, here.cost + 100 * dark + 1, here.lines);
      for (const font of this.#fonts.slice(1).filter((font) => top + font.height <= menuTop)) {
        const text = readCells(screen, top, font);
        const next = text.length === 0 ? here.lines : [...here.lines, { text, font }];
        improve(top + font.height, here.cost + 100 * count(text, unknown) + 1, next);
      }
    }

    return best[menuTop]!.lines;
  }

  /**
   * A label is light on dark, in the small font, somewhere in the middle of its field. The field of NO after the first
   * start is one column narrower, so a light column at its right end is no bar.
   */
  #readLabel(screen: Screen, left: number): string {
    const font = this.#fonts[0]!;
    if (readColumns(screen, left, labelWidth, menuTop, height - menuTop).every((column) => column === 0)) {
      return '';
    }

    const fieldWidth = screen.column(left + labelWidth - 1, menuTop, height - menuTop) === 0 ? labelWidth - 1 : labelWidth;
    let best: { cost: number; text: string } | undefined;
    for (let top = menuTop; top < height - font.height + 2; top++) {
      const columns = Array.from({ length: fieldWidth }, (_, i) => screen.column(left + i, top, font.height - 1, true));
      const label = readLabelColumns(font, columns);
      if (!best || label.cost < best.cost) {
        best = label;
      }
    }

    return best!.text;
  }
}

/** The cells of the two larger fonts all have the same width. */
function learnFont(driver: ReaderDriver, size: number, fontHeight: number): Glyph[] {
  const perPage = Math.floor(width / cellWidth);
  const glyphs: Glyph[] = [];
  for (let first = 31; first < 256; first += perPage) {
    const last = Math.min(first + perPage, 256) - 1;
    const screen = draw(driver, first, last, '', size);
    for (let code = first; code <= last; code++) {
      glyphs.push(new Glyph(toCharacter(code), readColumns(screen, (code - first) * cellWidth, cellWidth, 0, fontHeight)));
    }
  }

  const shapes = glyphs.filter((glyph) => /^[A-Za-z0-9]$/.test(glyph.character)).map((glyph) => glyph.columns.join(','));
  if (new Set(shapes).size !== 62) {
    throw new Error(`The characters of size ${size} were not drawn as expected.`);
  }

  return glyphs;
}

/**
 * The characters of the small font differ in width, so the text `|-|` stands behind each of them. A bar with this text
 * shows how it looks.
 */
function learnSmallFont(driver: ReaderDriver): Glyph[] {
  const fontHeight = 6;
  const perPage = 9;
  const end = 'α α RS(J) − RS(J) α';
  const bar = '|'.charCodeAt(0);
  const sample = readColumns(draw(driver, bar, bar, end, 1), 0, width, 0, fontHeight);
  const firstAfterBar = sample.findIndex((column, i) => i >= 1 && column !== 0);
  const barWidth = Math.max(1, firstAfterBar);
  const lastDark = sample.findLastIndex((column) => column !== 0);
  const endColumns = sample.slice(barWidth, lastDark + barWidth);

  const glyphs: Glyph[] = [];
  for (let first = 32; first < 160; first += perPage) {
    const last = Math.min(first + perPage, 160) - 1;
    const screen = draw(driver, first, last, end, 1);
    const columns = readColumns(screen, 0, width + cellWidth, 0, fontHeight);
    let left = 0;
    for (let code = first; code <= last; code++) {
      let glyphWidth = 0;
      for (let candidate = 1; candidate <= cellWidth; candidate++) {
        if (startsWith(columns, Math.min(left + candidate, columns.length), endColumns)) {
          glyphWidth = candidate;
          break;
        }
      }

      if (glyphWidth === 0) {
        throw new Error(`The small character ${code} was not drawn as expected.\n${screen.draw()}`);
      }

      glyphs.push(new Glyph(toCharacter(code), columns.slice(left, left + glyphWidth)));
      left += glyphWidth + endColumns.length;
    }
  }

  return glyphs;
}

function startsWith(columns: readonly number[], start: number, prefix: readonly number[]): boolean {
  return columns.length - start >= prefix.length && prefix.every((column, i) => columns[start + i] === column);
}

function draw(driver: ReaderDriver, first: number, last: number, end: string, size: number): Screen {
  driver.press(`${first} SPC ${last} SPC RS(−) ${end} ▶ SPC ${size} SPC α Q ENTER`);
  const screen = new Screen([driver.readPicture()]);
  driver.press('ON');
  return screen;
}

function readColumns(screen: Screen, left: number, columns: number, top: number, rows: number): number[] {
  return Array.from({ length: columns }, (_, i) => screen.column(left + i, top, rows));
}

/** The usual characters first: they stand for others with the same shape. */
function sort(glyphs: readonly Glyph[]): Glyph[] {
  const rank = (character: string) => {
    const code = character.charCodeAt(0);
    if (character === ' ') {
      return 0;
    }

    if (character >= '0' && character <= '9') {
      return 1;
    }

    if (character >= 'A' && character <= 'Z') {
      return 2;
    }

    return code < 127 ? 3 : 4;
  };
  return glyphs
    .filter((glyph) => glyph.columns.length > 0 && glyph.character !== unknown)
    .sort((a, b) => rank(a.character) - rank(b.character));
}

function toCharacter(code: number): string {
  if (code === 31) {
    return '…';
  }

  if (code < 32 || code === 127) {
    return unknown;
  }

  if (code >= 128 && code < 160) {
    return specialCharacters[code - 128]!;
  }

  return String.fromCharCode(code);
}

function readCells(screen: Screen, top: number, font: Font): string {
  let text = '';
  for (let left = 0; left < width; left += cellWidth) {
    const columns = readColumns(screen, left, cellWidth, top, font.height);
    text += screen.isBlinking(left, cellWidth, top, font.height)
      ? cursor
      : (font.shapes.find((glyph) => sameColumns(glyph.columns, columns))?.character ?? unknown);
  }

  return text.split(' ').filter((word) => word.length > 0).join(' ');
}

function sameColumns(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((column, i) => column === b[i]);
}

function count(text: string, character: string): number {
  return Array.from(text).filter((c) => c === character).length;
}

function popCount(value: number): number {
  let bits = 0;
  for (let rest = value >>> 0; rest !== 0; rest >>>= 1) {
    bits += rest & 1;
  }

  return bits;
}

/** Finds the characters that explain all columns; as few as possible, because one can look like two others. */
function readLabelColumns(font: Font, columns: readonly number[]): { cost: number; text: string } {
  const mask = (1 << (font.height - 1)) - 1;
  const best: { cost: number; text: string }[] = new Array(columns.length + 1);
  best[columns.length] = { cost: 0, text: '' };
  const glyphs = font.shapes.filter((glyph) => !glyph.isBlank);
  for (let x = columns.length - 1; x >= 0; x--) {
    const rest = best[x + 1]!;
    const column = columns[x]!;
    let here = column === 0 ? rest : { cost: rest.cost + 100 * popCount(column), text: unknown + rest.text };
    for (const glyph of glyphs) {
      const isHere = glyph.columns.every((shape, i) => (shape & mask) === (x + i < columns.length ? columns[x + i] : 0));
      const after = best[Math.min(x + glyph.columns.length, columns.length)]!;
      if (isHere && after.cost + 1 < here.cost) {
        here = { cost: after.cost + 1, text: glyph.character + after.text };
      }
    }

    best[x] = here;
  }

  return best[0]!;
}
