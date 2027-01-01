import { DotFont } from './dot-font';
import {
  AbsoluteTemplate, EntrySymbol, ExponentialTemplate, FractionTemplate, isText, type Item, LogarithmTemplate,
  MixedTemplate, PowerTemplate, ReciprocalTemplate, RootTemplate, type Row, SeriesTemplate, Template, Texts,
} from './items';
import type { Picture } from './picture';
import type { Ti30xResult } from './ti30x-result';

/**
 * Something to draw with its measures: the width, the rows above its middle line, and the rows from it down. Fraction
 * bars stand on the middle line, so that the parts of a row line up there.
 */
export interface Box {
  readonly width: number;
  readonly up: number;
  readonly down: number;

  /** Draws with the left end and the middle line given. */
  readonly drawAt: (picture: Picture, left: number, middle: number) => void;
}

/**
 * The forms of the cursor of the section Display:
 * - `Block`, the filled block: the next key replaces the character under it, or it stands at the end.
 * - `Insert`, the underline: the next key is put before the character above it.
 * - `FieldEnd`, the block with ▸ at the end of a field of a template.
 */
export type CursorForm = 'Block' | 'Insert' | 'FieldEnd';

/** A place on the screen. */
export interface Area {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** The empty columns at each side of a fraction bar. */
const barMargin = 1;

/** The space between the whole number and the fraction of a mixed number. */
const mixedSpace = 2;

/** The columns of a parenthesis in a character: its ends, the steps beside them, and its long stroke. */
const parenthesisEnd = 3;
const parenthesisStroke = 1;

/** The column of a bar of abs in a character. */
const barColumn = 2;

const heightOf = (box: Box): number => box.up + box.down;

/**
 * Lays out rows of the entry and results in the dot font (section Display): fractions, roots, powers, logarithms,
 * absolute values, sums, and products in textbook form, their fields in the small font. The measures are own choices.
 */
export class Layout {
  /** Where the cursor was drawn, once a box with it was drawn. */
  cursorArea: Area | null = null;
  cursorForm: CursorForm = 'Block';

  readonly #cursorRow: Row | null;
  readonly #cursorPlace: number;
  readonly #isInserting: boolean;
  readonly #isClassic: boolean;

  /**
   * @param isClassic A line of Classic: x² is a character of the normal font, so that the line keeps 16 rows.
   */
  constructor(cursorRow: Row | null = null, cursorPlace = 0, isInserting = false, isClassic = false) {
    this.#cursorRow = cursorRow;
    this.#cursorPlace = cursorPlace;
    this.#isInserting = isInserting;
    this.#isClassic = isClassic;
  }

  /** A text in one font, for example a result or a message. */
  static text(text: string, font: DotFont): Box {
    return {
      width: text.length * font.width,
      up: font.up,
      down: font.down,
      drawAt: (picture, left, middle) => font.drawText(picture, text, left, middle - font.up),
    };
  }

  /**
   * A text in the characters of the data editor in a line of the normal font, whose characters end in the same row: the
   * counter of 2nd [op], and the sign of a constant.
   */
  static smallText(text: string): Box {
    const font = DotFont.editor;
    const line = DotFont.large;
    const top = line.glyphTop + (DotFont.glyphRows * line.scale) - font.glyphTop - (DotFont.glyphRows * font.scale);
    return {
      width: text.length * font.width,
      up: line.up,
      down: line.down,
      drawAt: (picture, left, middle) => font.drawText(picture, text, left, middle - line.up + top),
    };
  }

  /** A result, laid out as a row of the entry: a decimal number, or a fraction, a root, or π in textbook form. */
  static result(result: Ti30xResult): Box {
    return new Layout().row(result.shown, DotFont.large);
  }

  /** Boxes beside each other, on one middle line. */
  static join(...boxes: readonly Box[]): Box {
    return {
      width: boxes.reduce((sum, box) => sum + box.width, 0),
      up: Math.max(...boxes.map((box) => box.up)),
      down: Math.max(...boxes.map((box) => box.down)),
      drawAt: (picture, left, middle) => {
        for (const box of boxes) {
          box.drawAt(picture, left, middle);
          left += box.width;
        }
      },
    };
  }

  row(row: Row, font: DotFont): Box {
    const boxes = row.items.map((item) => this.#item(item, font));
    growParentheses(row, boxes, font);
    const hasCursor = row === this.#cursorRow;
    const markEnd = (x: number, middle: number): void => {
      if (hasCursor) {
        const area = { left: x, top: middle - font.up, width: font.width, height: font.height };
        this.#setCursor(area, row.owner === null ? 'Block' : 'FieldEnd');
      }
    };

    if (row.count === 0) {
      // An empty field is a dotted box; the empty entry has only room for the cursor.
      return row.owner === null
        ? {
          width: hasCursor ? font.width : 0,
          up: font.up,
          down: font.down,
          drawAt: (_, left, middle) => markEnd(left, middle),
        }
        : {
          width: font.width,
          up: font.up,
          down: font.down,
          drawAt: (picture, left, middle) => {
            drawEmptyField(picture, font, left, middle - font.up);
            markEnd(left, middle);
          },
        };
    }

    const atEnd = hasCursor && this.#cursorPlace === row.count;
    const line = Layout.join(...boxes);
    return {
      width: line.width + (atEnd ? font.width : 0),
      up: Math.max(font.up, line.up),
      down: Math.max(font.down, line.down),
      drawAt: (picture, left, middle) => {
        let x = left;
        for (const [i, box] of boxes.entries()) {
          if (hasCursor && this.#cursorPlace === i) {
            this.#markItem(row.at(i), box, x, middle, font);
          }

          box.drawAt(picture, x, middle);
          x += box.width;
        }

        if (atEnd) {
          markEnd(x, middle);
        }
      },
    };
  }

  #markItem(item: Item, box: Box, x: number, middle: number, font: DotFont): void {
    if (item instanceof EntrySymbol && !this.#isInserting) {
      // The block covers the whole symbol, also a parenthesis that has grown.
      const isParenthesis = item.isOpen || item.text === Texts.close;
      const up = isParenthesis ? Math.max(font.up, box.up) : font.up;
      const down = isParenthesis ? Math.max(font.down, box.down) : font.down;
      this.#setCursor({ left: x, top: middle - up, width: box.width, height: up + down }, 'Block');
    } else {
      // The sign of a constant can be narrower than a place of the line.
      const isConstant = item instanceof EntrySymbol && item.physicalConstant !== null;
      const width = isConstant ? Math.min(font.width, box.width) : font.width;
      this.#setCursor({ left: x, top: middle + font.down - font.scale, width, height: font.scale }, 'Insert');
    }
  }

  #setCursor(area: Area, form: CursorForm): void {
    this.cursorArea = area;
    this.cursorForm = form;
  }

  #item(item: Item, font: DotFont): Box {
    if (item instanceof EntrySymbol) {
      if (item.text === Texts.square && !this.#isClassic) {
        return raised(Layout.text('2', DotFont.small), font);
      }

      const constant = item.physicalConstant;
      return constant !== null && font === DotFont.large
        ? Layout.smallText(constant.sign)
        : Layout.text(shown(item), font);
    }

    if (item instanceof FractionTemplate) {
      return fraction(this.row(item.numerator, DotFont.small), this.row(item.denominator, DotFont.small));
    }

    if (item instanceof MixedTemplate) {
      return Layout.join(
        this.row(item.whole, font), space(mixedSpace),
        fraction(this.row(item.numerator, DotFont.small), this.row(item.denominator, DotFont.small)));
    }

    if (item instanceof ReciprocalTemplate) {
      return fraction(Layout.text('1', DotFont.small), this.row(item.denominator, DotFont.small));
    }

    if (item instanceof PowerTemplate) {
      return raised(this.row(item.exponent, DotFont.small), font);
    }

    if (item instanceof ExponentialTemplate) {
      return Layout.join(Layout.text(item.base, font), raised(this.row(item.exponent, DotFont.small), font));
    }

    if (item instanceof LogarithmTemplate) {
      return this.#logarithm(item, font);
    }

    if (item instanceof AbsoluteTemplate) {
      return absolute(this.row(item.value, font), font);
    }

    if (item instanceof SeriesTemplate) {
      return this.#series(item, font);
    }

    if (item instanceof RootTemplate) {
      const index = item.index === null ? null : this.row(item.index, DotFont.small);
      return root(index, this.row(item.radicand, font), font);
    }

    throw new RangeError('The layout has no such item');
  }

  /**
   * logBASE: the base in the small font from the middle line down, so that it fills the lower half of the line, then
   * the value in parentheses, which grow as those of the entry do (own choice).
   */
  #logarithm(logarithm: LogarithmTemplate, font: DotFont): Box {
    const base = this.row(logarithm.base, DotFont.small);
    return Layout.join(
      Layout.text('log', font),
      {
        width: base.width,
        up: 0,
        down: heightOf(base),
        drawAt: (picture, left, middle) => base.drawAt(picture, left, middle + base.up),
      },
      this.#inParentheses(logarithm.value, font));
  }

  /**
   * sum and prod: Σ or Π in one place of the font, the bounds in the small font centred above and below it, `x=` before
   * the lower one (p. 21), then the expression in the parentheses of the template (own choice).
   */
  #series(series: SeriesTemplate, font: DotFont): Box {
    const upper = this.row(series.upper, DotFont.small);
    const lower = Layout.join(
      Layout.text(`${Texts.runningVariable}=`, DotFont.small), this.row(series.lower, DotFont.small));
    const width = Math.max(font.width, upper.width, lower.width);
    const centred = (left: number, part: number): number => left + Math.floor((width - part) / 2);
    const sign: Box = {
      width,
      up: font.up + heightOf(upper),
      down: font.down + heightOf(lower),
      drawAt: (picture, left, middle) => {
        upper.drawAt(picture, centred(left, upper.width), middle - font.up - upper.down);
        font.drawText(picture, series.sign, centred(left, font.width), middle - font.up);
        lower.drawAt(picture, centred(left, lower.width), middle + font.down + lower.up);
      },
    };
    return Layout.join(sign, this.#inParentheses(series.expression, font));
  }

  /** A field in the parentheses of its template, which grow as those of the entry do. */
  #inParentheses(field: Row, font: DotFont): Box {
    const contents = this.row(field, font);
    const isHigh = field.items.some((item) => item instanceof Template)
      && (contents.up > font.up || contents.down > font.down);
    return Layout.join(
      isHigh ? parenthesis(true, contents.up, contents.down, font) : Layout.text('(', font),
      contents,
      isHigh ? parenthesis(false, contents.up, contents.down, font) : Layout.text(')', font));
  }
}

function fraction(numerator: Box, denominator: Box): Box {
  const width = Math.max(numerator.width, denominator.width) + (2 * barMargin);
  const centred = (left: number, part: Box): number => left + Math.floor((width - part.width + 1) / 2);

  // The numerator ends a row above the bar, and the denominator begins a row below it.
  return {
    width,
    up: heightOf(numerator) + 1,
    down: heightOf(denominator) + 2,
    drawAt: (picture, left, middle) => {
      picture.fill(left, middle, width, 1);
      numerator.drawAt(picture, centred(left, numerator), middle - 1 - numerator.down);
      denominator.drawAt(picture, centred(left, denominator), middle + 2 + denominator.up);
    },
  };
}

function drawEmptyField(picture: Picture, font: DotFont, left: number, top: number): void {
  const width = DotFont.glyphColumns * font.scale;
  const height = DotFont.glyphRows * font.scale;
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      const isBorder = x === 0 || y === 0 || x === width - 1 || y === height - 1;
      if (isBorder && (x + y) % 2 === 0) {
        picture.set(left + font.glyphLeft + x, top + font.glyphTop + y);
      }
    }
  }
}

/**
 * A parenthesis that encloses a template is as high as its contents, if they are higher than a line (p. 24, 25, 27,
 * 28). It ends at its closing sign or, without one, at the end of its row.
 */
function growParentheses(row: Row, boxes: Box[], font: DotFont): void {
  const grow = (start: number, end: number): void => {
    if (!row.items.slice(start + 1, end).some((item) => item instanceof Template)) {
      return;
    }

    const contents = boxes.slice(start + 1, end);
    const up = Math.max(font.up, ...contents.map((box) => box.up));
    const down = Math.max(font.down, ...contents.map((box) => box.down));
    if (up === font.up && down === font.down) {
      return;
    }

    const name = shown(row.at(start) as EntrySymbol).slice(0, -1);
    boxes[start] = Layout.join(Layout.text(name, font), parenthesis(true, up, down, font));
    if (end < row.count) {
      boxes[end] = parenthesis(false, up, down, font);
    }
  };

  const open: number[] = [];
  for (const [i, item] of row.items.entries()) {
    if (item instanceof EntrySymbol && item.isOpen) {
      open.push(i);
    } else if (isText(item, Texts.close)) {
      const start = open.pop();
      if (start !== undefined) {
        grow(start, i);
      }
    }
  }

  for (let start = open.pop(); start !== undefined; start = open.pop()) {
    grow(start, row.count);
  }
}

/** A parenthesis of this height, in the strokes of the character: two steps at each end. */
function parenthesis(isOpen: boolean, up: number, down: number, font: DotFont): Box {
  return {
    width: font.width,
    up,
    down,
    drawAt: (picture, left, middle) => {
      const height = up + down;
      for (let y = 0; y < height; y++) {
        const step = Math.floor(Math.min(y, height - 1 - y) / font.scale);
        const place = Math.max(parenthesisEnd - step, parenthesisStroke);
        const column = isOpen ? place : DotFont.glyphColumns - 1 - place;
        picture.fill(left + font.glyphLeft + (column * font.scale), middle - up + y, font.scale, 1);
      }
    },
  };
}

/** abs: a bar in one place at each side, as high as the value (own choice). */
function absolute(value: Box, font: DotFont): Box {
  const bar: Box = {
    width: font.width,
    up: value.up,
    down: value.down,
    drawAt: (picture, left, middle) =>
      picture.fill(left + font.glyphLeft + (barColumn * font.scale), middle - value.up, font.scale, heightOf(value)),
  };
  return Layout.join(bar, value, bar);
}

/**
 * The characters of a symbol: ◂▸ takes one place (p. 20), and so do ⁻¹ in the name of a function (p. 27) and x with a
 * bar (p. 35). A name of the statistics and a constant are shown without their mark, and a conversion of units with a
 * free place before it (p. 58). A to F are the bold letters of the font.
 */
function shown(symbol: EntrySymbol): string {
  switch (symbol.text) {
    case Texts.multiply: return '*';
    case Texts.divide: return '/';
    case Texts.subtract: return '-';
    case Texts.exponent: return 'ᴇ';
    case Texts.reciprocal: return symbol.text;
    default: return symbol.hexDigit !== null
      ? symbol.text
      : DotFont.inPlaces(symbol.toText()).replaceAll(Texts.reciprocal, DotFont.inverseInOnePlace);
  }
}

const space = (width: number): Box => ({ width, up: 0, down: 0, drawAt: () => undefined });

/** An exponent: it ends above the middle line of its base. */
function raised(exponent: Box, font: DotFont): Box {
  const raise = font === DotFont.large ? 3 : 1;
  return {
    width: exponent.width,
    up: raise + heightOf(exponent),
    down: 0,
    drawAt: (picture, left, middle) => exponent.drawAt(picture, left, middle - raise - exponent.down),
  };
}

/** The root sign, with the bar over the radicand and the index in the small font at its left. */
function root(index: Box | null, radicand: Box, font: DotFont): Box {
  const sign = font === DotFont.large ? 7 : 5;
  const indexWidth = index === null ? 0 : Math.max(0, index.width - Math.floor(sign / 2));

  // The index ends just above the short stroke of the sign.
  const up = Math.max(radicand.up + 2, index === null ? 0 : sign - 1 - radicand.down + heightOf(index) + 1);
  return {
    width: indexWidth + sign + radicand.width + barMargin,
    up,
    down: radicand.down,
    drawAt: (picture, left, middle) => {
      const x = left + indexWidth;
      const top = middle - radicand.up - 2;
      const bottom = middle + radicand.down - 1;

      // The long stroke, the bar, and the short stroke that falls to the bottom.
      picture.fill(x + sign - 1, top, 1, bottom - top + 1);
      picture.fill(x + sign - 1, top, radicand.width + barMargin + 1, 1);
      for (let i = 0; i < sign - 1; i++) {
        picture.set(x + i, bottom - (sign - 2) + i);
      }

      index?.drawAt(picture, left, bottom - (sign - 1) - index.down);
      radicand.drawAt(picture, x + sign, middle);
    },
  };
}
