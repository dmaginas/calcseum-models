import { EntrySymbol, isText, type Item, PowerTemplate, RootTemplate, Row, Texts } from './items';

/**
 * Puts the text of the stored operation behind an entry or behind the last result (section Stored operation). It knows
 * no keys and no screen, and it evaluates nothing.
 */

/**
 * How firmly a result holds together, in the order of the levels of `Evaluator`. An operation needs one of these levels
 * before it.
 */
const bindings = {
  /** `1+√{2}`. */
  sum: 0,

  /** `2√{2}`, `5π`, `5i`, `5∠{π/2}`, or prime factors. */
  product: 1,

  /** A mixed number of Classic, `4␣1⁄2`, which takes no further `⁄`. */
  mixedNumber: 2,

  /** A fraction of Classic, `1⁄2`. */
  fraction: 3,

  /** `⁻5`. */
  negative: 4,

  /** A power of Classic, `2^3`. */
  power: 5,

  /** A number, one template, or an angle of ▸DMS. */
  single: 6,
} as const;

const isNumberPart = (item: Item | undefined): boolean => item instanceof EntrySymbol && item.isNumberPart;

/** A copy of the entry with the operation behind its end. */
export const append = (entry: Row, operation: Row): Row =>
  new Row(...entry.clone().items, ...operation.clone().items);

/**
 * The last result as it stands before the operation: in parentheses only if the operation would otherwise change its
 * value, as in `(⁻5)²`, `(1+√{2})*2`, and `(11)2` (own choice).
 */
export function enclose(result: Row, first: Item): Row {
  const joins = isNumberPart(first) && isNumberPart(result.items.at(-1));
  const binding = bindingOf(result);
  return joins || (binding < bindingBefore(first) && !canWorkInside(binding, first))
    ? new Row(new EntrySymbol(Texts.open), ...result.clone().items, new EntrySymbol(Texts.close))
    : result.clone();
}

/**
 * % and a unit sign give the same behind the last factor or behind a negative sign, `⁄` behind the last factor, and
 * `⁻¹` and `␣` behind a negative sign.
 */
function canWorkInside(binding: number, first: Item): boolean {
  const isPercentOrUnit = isText(first, Texts.percent) || (first instanceof EntrySymbol && first.isUnit);
  return binding === bindings.product
    ? isPercentOrUnit || isText(first, Texts.fractionSlash)
    : binding === bindings.negative && (isPercentOrUnit || isText(first, Texts.reciprocal, Texts.mixedSpace));
}

function bindingOf(result: Row): number {
  let binding: number = isText(result.at(0), Texts.negative) ? bindings.negative : bindings.single;
  let depth = 0;
  for (const [index, item] of result.items.entries()) {
    if (depth === 0) {
      binding = Math.min(binding, bindingAt(item, index > 0 ? result.at(index - 1) : null));
    }

    depth += item instanceof EntrySymbol && item.isOpen ? 1 : isText(item, Texts.close) ? -1 : 0;
  }

  return binding;
}

function bindingAt(item: Item, before: Item | null): number {
  if (isText(item, Texts.add, Texts.subtract)) {
    return bindings.sum;
  }

  // A root, π, or i behind its factor, and r∠θ (own choice of story 5).
  if (isText(item, Texts.multiply, Texts.angle)
    || ((item instanceof RootTemplate || isText(item, Texts.squareRoot, Texts.pi))
      && before !== null && isNumberPart(before))
    || (isText(item, Texts.imaginary) && before !== null && !isText(before, Texts.negative))) {
    return bindings.product;
  }

  return isText(item, Texts.mixedSpace) ? bindings.mixedNumber
    : isText(item, Texts.fractionSlash) ? bindings.fraction
      : isText(item, Texts.power) ? bindings.power : bindings.single;
}

/** The weakest binding that keeps its value before this item. */
function bindingBefore(first: Item): number {
  if (first instanceof PowerTemplate) {
    return bindings.single;
  }

  if (!(first instanceof EntrySymbol)) {
    return bindings.product;
  }

  if (isText(first, Texts.add, Texts.subtract, Texts.store, Texts.close, Texts.comma)
    || first.isConversion || first.isLogic) {
    return bindings.sum;
  }

  if (first.isChoice) {
    return bindings.mixedNumber;
  }

  if (first.text === Texts.fractionSlash) {
    return bindings.fraction;
  }

  if (isText(first, Texts.power, Texts.root, Texts.mixedSpace)) {
    return bindings.power;
  }

  // × and ÷, or an operand, which is multiplied.
  return first.isUnit || isText(first, Texts.square, Texts.percent, Texts.reciprocal, Texts.factorial)
    ? bindings.single
    : bindings.product;
}
