import { Entry } from './entry';
import {
  AbsoluteTemplate, EntrySymbol, ExponentialTemplate, FractionTemplate, isText, type Item, LogarithmTemplate, MixedTemplate,
  PowerTemplate, ReciprocalTemplate, RootTemplate, Row, SeriesTemplate, Template, Texts,
} from './items';

/**
 * Writes the templates of MathPrint in one line of the symbols of Classic with the same value (Own choices of story 12:
 * "From MathPrint into one line"): `{1/2}` as `1⁄2`, `4{5/9}` as `4␣5⁄9`, `√{2}` as `√(2)`, `{3}√{64}` as `3ˣ√64`,
 * `2^{5}` as `2^5`, `e^{2}` as `e^(2)`, `log_{2}(8)` as `logBASE(8,2)`, `|x|` as `abs(x)`, and `Σ_{1}^{4}(x*2)` as
 * `sum(x*2,x,1,4)`. A field with more than one operand gets parentheses, and so does a part that its neighbours would
 * tear apart.
 */

const symbol = (text: string): EntrySymbol => new EntrySymbol(text);

/**
 * A copy of the row in one line; a row without templates stays as it is. For a row that is put into another one, the
 * items beside its place count as neighbours.
 */
export function of(row: Row, target: Row = new Row(), place = 0): Row {
  const all = [...target.items.slice(0, place), ...row.items, ...target.items.slice(place)];
  const line = new Row();

  // Where each item of the row starts in the line, to put parentheses around a power with its base.
  const starts: number[] = [];
  for (const [i, item] of row.items.entries()) {
    starts.push(line.count);
    if (item instanceof RootTemplate && item.index === null) {
      addAll(line, symbol(Texts.squareRoot), ...balanced(item.radicand).items, symbol(Texts.close));
    } else if (item instanceof ExponentialTemplate) {
      addAll(
        line, symbol(item.isTen ? Texts.powerOfTen : Texts.powerOfE), ...balanced(item.exponent).items,
        symbol(Texts.close));
    } else if (item instanceof LogarithmTemplate) {
      addAll(
        line, symbol(Texts.logarithmToBase), ...balanced(item.value).items, symbol(Texts.comma),
        ...balanced(item.base).items, symbol(Texts.close));
    } else if (item instanceof AbsoluteTemplate) {
      addAll(line, symbol(Texts.absolute), ...balanced(item.value).items, symbol(Texts.close));
    } else if (item instanceof SeriesTemplate) {
      addAll(
        line, symbol(item.isProduct ? Texts.product : Texts.sum), ...balanced(item.expression).items,
        symbol(Texts.comma), symbol(Texts.runningVariable), symbol(Texts.comma), ...balanced(item.lower).items,
        symbol(Texts.comma), ...balanced(item.upper).items, symbol(Texts.close));
    } else if (item instanceof PowerTemplate) {
      addAll(line, symbol(Texts.power), ...operand(item.exponent, true));
      const start = i - Entry.countOperand(row, i);
      if (!canPowerStandFree(all, place + start, place + i)) {
        enclose(line, starts[start]!);
      }
    } else if (item instanceof Template) {
      addAll(line, ...inOneLine(item));
      if (!canStandFree(all, place + i)) {
        enclose(line, starts[i]!);
      }
    } else {
      line.add(item.clone());
    }
  }

  return line;
}

/** A fraction, a mixed number, 1/x, or an n-th root, without parentheses around it. */
function inOneLine(template: Template): Item[] {
  if (template instanceof FractionTemplate) {
    return fraction(operand(template.numerator, true), template.denominator);
  }

  if (template instanceof ReciprocalTemplate) {
    return fraction([symbol('1')], template.denominator);
  }

  if (template instanceof MixedTemplate) {
    // A sign before the whole number would count for the whole line, also with 0 as the whole number.
    return [
      ...operand(template.whole, false), symbol(Texts.mixedSpace),
      ...fraction(operand(template.numerator, true), template.denominator),
    ];
  }

  if (template instanceof RootTemplate && template.index !== null) {
    return [...operand(template.index, false), symbol(Texts.root), ...operand(template.radicand, true)];
  }

  throw new RangeError('The template has no form in one line');
}

const fraction = (numerator: readonly Item[], denominator: Row): Item[] =>
  [...numerator, symbol(Texts.fractionSlash), ...operand(denominator, true)];

/**
 * A field as one operand, in parentheses if it is more; an empty one becomes nothing.
 * @param mayBeNegative A negative sign may stand before the operand without parentheses.
 */
function operand(field: Row, mayBeNegative: boolean): readonly Item[] {
  const line = balanced(field);
  const sign = mayBeNegative && line.count > 1 && isText(line.at(0), Texts.negative) ? 1 : 0;
  if (Entry.countOperand(line, line.count) + sign < line.count) {
    enclose(line, 0);
  }

  return line.items;
}

/** A field in one line. Its end closes open parentheses, as enter does (D11), so here they are closed. */
function balanced(field: Row): Row {
  const line = of(field);
  let open = line.items.reduce((sum, item) =>
    sum + (item instanceof EntrySymbol && item.isOpen ? 1 : isText(item, Texts.close) ? -1 : 0), 0);
  for (; open > 0; open--) {
    line.add(symbol(Texts.close));
  }

  return line;
}

/** nCr, nPr, or an operator of LOGIC. */
const isWordBetween = (item: Item): boolean => item instanceof EntrySymbol && (item.isChoice || item.isLogic);

/**
 * A fraction, a mixed number, 1/x, or an n-th root needs no parentheses alone or beside + − × ÷ nCr nPr, an operator of
 * LOGIC, → a comma, a parenthesis, a negative sign before it, or a conversion after it. The sign of an exponent after E
 * is no such sign.
 */
function canStandFree(items: readonly Item[], place: number): boolean {
  const start = skipSigns(items, place);
  const before = items[start - 1];
  const after = items[place + 1];
  const isFreeBefore = before === undefined
    || (before instanceof EntrySymbol && before.isOpen)
    || isWordBetween(before)
    || isText(before, Texts.add, Texts.subtract, Texts.multiply, Texts.divide, Texts.comma)
    || (start < place
      && !isText(before, Texts.power, Texts.root, Texts.fractionSlash, Texts.mixedSpace, Texts.exponent));
  return isFreeBefore && (after === undefined
    || (after instanceof EntrySymbol && after.isConversion)
    || isWordBetween(after)
    || isText(
      after, Texts.add, Texts.subtract, Texts.multiply, Texts.divide, Texts.comma, Texts.store, Texts.close));
}

/**
 * A power needs parentheses, with its base, before x², x⁻¹, %, !, or a unit sign, which would work on the exponent
 * alone, and before a number, whose digits would join it; also after `^` or `ˣ√`, which would take only the base.
 */
function canPowerStandFree(items: readonly Item[], start: number, place: number): boolean {
  const before = items[skipSigns(items, start) - 1];
  const after = items[place + 1];
  return !isText(before, Texts.power, Texts.root)
    && !(after instanceof EntrySymbol && (after.isNumberPart || after.isUnit
      || isText(after, Texts.square, Texts.percent, Texts.reciprocal, Texts.factorial)));
}

/** The place of the first of the negative signs just before the place. */
function skipSigns(items: readonly Item[], place: number): number {
  while (place > 0 && isText(items[place - 1], Texts.negative)) {
    place--;
  }

  return place;
}

function addAll(line: Row, ...items: readonly Item[]): void {
  for (const item of items) {
    line.add(item);
  }
}

function enclose(line: Row, start: number): void {
  line.insert(start, symbol(Texts.open));
  line.add(symbol(Texts.close));
}
