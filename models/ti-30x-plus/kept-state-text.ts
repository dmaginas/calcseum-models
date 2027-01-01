import { DataEditor } from './data-editor';
import { Entry } from './entry';
import { PiMultiple, Surd, type SurdTerm } from './forms';
import { Functions } from './functions';
import {
  AbsoluteTemplate, EntrySymbol, ExponentialTemplate, FractionTemplate, type Item, LogarithmTemplate, MixedTemplate,
  PowerTemplate, ReciprocalTemplate, RootTemplate, Row, SeriesTemplate, Template, Texts,
} from './items';
import type { KeptList, KeptState, KeptTable } from './kept-state';
import { ListFormula } from './list-formula';
import type { ComplexFormat, ModeSettings } from './mode-menu';
import type { NumberBase } from './number-base';
import { type AngleUnit, type Notation, NumberFormat } from './number-format';
import { RandomSequence } from './random-sequence';
import { Rational } from './rational';
import { Statistics } from './statistics';
import { type HistoryPair, Ti30xCalculator } from './ti30x-calculator';
import { Ti30xException } from './ti30x-error';
import { Ti30xNumber } from './ti30x-number';
import { type ComplexParts, Ti30xResult } from './ti30x-result';
import { Value } from './value';

/**
 * The kept state as JSON. A row is an array: a symbol is its text, a template an object with its name and its fields,
 * `{"fraction": [["1"], ["3"]]}`. A rational is `"1/3"`. A value has its exact form, `{"surd": [["2", "1/3"]]}` or
 * `{"pi": "5/6"}`, or its number and whether it is decimal; a complex one has both parts.
 *
 * The reader takes only what the writer can write: each object has exactly its own fields, and each part must fit the
 * calculator. Else the whole text is damaged (Own choices of story 6: Damaged state).
 */

/** What `JSON.parse` gives. */
type Json = string | number | boolean | null | readonly Json[] | { readonly [name: string]: Json };

/** A later format gets another number, which this reader refuses. */
const format = 1;

/** More than the numerator and the denominator of any value have; a longer text would only take time. */
const longestNumber = 1000;

/** No text of the writer is nested as deeply. */
const deepest = 64;

const largestCount = 2 ** 31 - 1;

const angleUnits: readonly AngleUnit[] = ['Degree', 'Radian', 'Gradian'];
const notations: readonly Notation[] = ['Normal', 'Scientific', 'Engineering'];
const complexFormats: readonly ComplexFormat[] = ['Real', 'Rectangular', 'Polar'];
const numberBases: readonly NumberBase[] = ['Decimal', 'Hexadecimal', 'Binary', 'Octal'];

/** A text that no writer gave. */
class DamagedError extends Error {}

/** The templates by their names: the number of their fields, and how they are made from them. */
const templates: ReadonlyMap<string, { readonly fields: number; readonly create: (fields: readonly Row[]) => Template }> =
  new Map([
    ['fraction', { fields: 2, create: ([a, b]: readonly Row[]) => new FractionTemplate(a!, b!) }],
    ['mixed', { fields: 3, create: ([a, b, c]: readonly Row[]) => new MixedTemplate(a!, b!, c!) }],
    ['squareRoot', { fields: 1, create: ([a]: readonly Row[]) => new RootTemplate(null, a!) }],
    ['root', { fields: 2, create: ([a, b]: readonly Row[]) => new RootTemplate(a!, b!) }],
    ['power', { fields: 1, create: ([a]: readonly Row[]) => new PowerTemplate(a!) }],
    ['reciprocal', { fields: 1, create: ([a]: readonly Row[]) => new ReciprocalTemplate(a!) }],
    ['powerOfE', { fields: 1, create: ([a]: readonly Row[]) => new ExponentialTemplate(false, a!) }],
    ['powerOfTen', { fields: 1, create: ([a]: readonly Row[]) => new ExponentialTemplate(true, a!) }],
    ['logarithm', { fields: 2, create: ([a, b]: readonly Row[]) => new LogarithmTemplate(a!, b!) }],
    ['absolute', { fields: 1, create: ([a]: readonly Row[]) => new AbsoluteTemplate(a!) }],
    ['sum', { fields: 3, create: ([a, b, c]: readonly Row[]) => new SeriesTemplate(false, a!, b!, c!) }],
    ['product', { fields: 3, create: ([a, b, c]: readonly Row[]) => new SeriesTemplate(true, a!, b!, c!) }],
  ]);

export const write = (state: KeptState): string => JSON.stringify({
  format,
  settings: {
    angle: state.settings.angle,
    notation: state.settings.format.notation,
    decimals: state.settings.format.decimals,
    isClassic: state.settings.isClassic,
    complex: state.settings.complex,
    base: state.settings.base,
  },
  variables: state.variables.map(writeResult),
  history: state.history.map((pair) => ({
    entry: writeRow(pair.entry),
    result: writeResult(pair.result),
    isClassic: pair.isClassic,
    count: pair.count,
  })),
  lists: state.lists.map((list) => ({
    elements: list.elements.map(writeResult),
    formula: list.formula === null ? null : writeRow(list.formula.entry),
  })),
  statistics: state.statistics === null
    ? null
    : {
      title: state.statistics.title,
      values: state.statistics.values.numbers.map((number) => (number === null ? null : writeRational(number))),
    },
  functions: state.functions.map(writeRow),
  table: {
    start: writeRow(state.table.start),
    step: writeRow(state.table.step),
    isAsked: state.table.isAsked,
  },
  operation: writeRow(state.operation),
  isOperationNew: state.isOperationNew,
  expression: writeRow(state.expression),
  random: state.random,
});

/** @returns Null without a text, and for a damaged one. */
export function read(text: string | null): KeptState | null {
  if (text === null) {
    return null;
  }

  try {
    const state = JSON.parse(text) as Json;
    checkNotation(text, state);
    return readState(state);
  } catch (error) {
    if ([SyntaxError, RangeError, DamagedError, Ti30xException].some((kind) => error instanceof kind)) {
      return null;
    }

    throw error;
  }
}

/**
 * Finds what `JSON.parse` hides: a field that an object has twice, and a whole number that is written with a point or an
 * exponent. Outside of the texts, each field has one colon, and only a number has a digit before a point or an E.
 */
function checkNotation(text: string, state: Json): void {
  const bare = text.replace(/"[^"\\]*(?:\\.[^"\\]*)*"/g, '');
  ensure(!/\d[.eE]/.test(bare) && bare.split(':').length - 1 === countFields(state, 1));
}

/** The fields of all objects in a value. */
function countFields(value: Json, depth: number): number {
  if (value === null || typeof value !== 'object') {
    return 0;
  }

  ensure(depth <= deepest);
  const parts: readonly Json[] = Object.values(value);
  return parts.reduce<number>((sum, part) => sum + countFields(part, depth + 1), isArray(value) ? 0 : parts.length);
}

const writeRow = (row: Row): Json => row.items.map((item) => {
  if (item instanceof EntrySymbol) {
    return item.text;
  }

  if (item instanceof Template) {
    return { [nameOf(item)]: item.fields.map(writeRow) };
  }

  throw new RangeError('The row has an unknown item');
});

function nameOf(template: Template): string {
  if (template instanceof FractionTemplate) {
    return 'fraction';
  }

  if (template instanceof MixedTemplate) {
    return 'mixed';
  }

  if (template instanceof RootTemplate) {
    return template.index === null ? 'squareRoot' : 'root';
  }

  if (template instanceof PowerTemplate) {
    return 'power';
  }

  if (template instanceof ReciprocalTemplate) {
    return 'reciprocal';
  }

  if (template instanceof ExponentialTemplate) {
    return template.isTen ? 'powerOfTen' : 'powerOfE';
  }

  if (template instanceof LogarithmTemplate) {
    return 'logarithm';
  }

  if (template instanceof AbsoluteTemplate) {
    return 'absolute';
  }

  if (template instanceof SeriesTemplate) {
    return template.isProduct ? 'product' : 'sum';
  }

  throw new RangeError('The template has no name');
}

const writeResult = (result: Ti30xResult): Json => ({
  value: writeValue(result.value),
  answer: writeValue(result.answer),
  shown: writeRow(result.shown),
  isExact: result.isExact,
  parts: result.parts === null
    ? null
    : {
      first: writeResult(result.parts.first),
      second: writeResult(result.parts.second),
      isNegative: result.parts.isNegative,
      isPolar: result.parts.isPolar,
    },
  base: result.base,
});

/** The angle before a unit sign is left out: only a function in the same entry uses it. */
function writeValue(value: Value): Json {
  if (value.isComplex) {
    return { real: writeValue(value.real), imaginary: writeValue(value.imaginaryValue) };
  }

  if (value.form instanceof Surd) {
    return { surd: value.form.terms.map(({ radicand, coefficient }) => [`${radicand}`, writeRational(coefficient)]) };
  }

  if (value.form instanceof PiMultiple) {
    return { pi: writeRational(value.form.factor) };
  }

  return { number: writeRational(value.number), isDecimal: value.isDecimal };
}

const writeRational = (number: Rational): string =>
  (number.isWhole ? `${number.numerator}` : `${number.numerator}/${number.denominator}`);

function readState(json: Json): KeptState {
  const state = readFields(
    json, 'format', 'settings', 'variables', 'history', 'lists', 'statistics', 'functions', 'table', 'operation',
    'isOperationNew', 'expression', 'random');
  ensure(readWhole(state.format, format, format) === format);
  const lists = readArray(state.lists, readList, DataEditor.listCount);
  DataEditor.checkFormulas(lists.map((list) => list.formula));
  return {
    settings: readSettings(state.settings),
    variables: readArray(state.variables, readVariable, Texts.variables.length),
    history: readArray(state.history, readPair, 0, Ti30xCalculator.historyLength),
    lists,
    statistics: readOptional(state.statistics, readStatistics),
    functions: readArray(state.functions, (text) => readRow(text), Functions.count),
    table: readTable(state.table),
    operation: readRow(state.operation),
    isOperationNew: readBoolean(state.isOperationNew),
    expression: readRow(state.expression),
    random: readWhole(state.random, 1, RandomSequence.modulus - 1),
  };
}

function readSettings(json: Json): ModeSettings {
  const settings = readFields(json, 'angle', 'notation', 'decimals', 'isClassic', 'complex', 'base');
  return {
    angle: readName(settings.angle, angleUnits),
    format: new NumberFormat(
      readName(settings.notation, notations),
      readOptional(settings.decimals, (decimals) => readWhole(decimals, 0, 9))),
    isClassic: readBoolean(settings.isClassic),
    complex: readName(settings.complex, complexFormats),
    base: readName(settings.base, numberBases),
  };
}

/** A variable does not keep the base of its line. */
function readVariable(json: Json): Ti30xResult {
  const result = readResult(json);
  ensure(result.base === null);
  return result;
}

function readPair(json: Json): HistoryPair {
  const pair = readFields(json, 'entry', 'result', 'isClassic', 'count');
  const entry = readRow(pair.entry);
  ensure(entry.count > 0);
  return {
    entry,
    result: readResult(pair.result),
    isClassic: readBoolean(pair.isClassic),
    count: readOptional(pair.count, (count) => readWhole(count, 1, largestCount)),
  };
}

function readList(json: Json): KeptList {
  const list = readFields(json, 'elements', 'formula');
  const elements = readArray(list.elements, readResult, 0, DataEditor.largestLength);
  ensure(elements.every((element) => !element.value.isComplex));
  return { elements, formula: readOptional(list.formula, (formula) => new ListFormula(readRow(formula, true))) };
}

function readStatistics(json: Json): { title: string; values: Statistics } {
  const statistics = readFields(json, 'title', 'values');
  const title = readText(statistics.title);
  const numbers = readArray(statistics.values, (number) => readOptional(number, readDecimal), 0, Infinity);
  return { title, values: found(Statistics.restore(title, numbers)) };
}

function readTable(json: Json): KeptTable {
  const table = readFields(json, 'start', 'step', 'isAsked');
  return { start: readRow(table.start), step: readRow(table.step), isAsked: readBoolean(table.isAsked) };
}

/**
 * The symbols of a row: an entry has at most `Entry.largestSize`, but a stored operation can follow it, and the parentheses
 * that enter and CLASSIC add make up to 10 of a template.
 */
const largestLine = (): number => 10 * Entry.largestSize;

/** @param mayNameLists Only a formula has the names of the lists. */
function readRow(json: Json, mayNameLists = false): Row {
  const row = readItems(json);
  ensure(row.size <= largestLine() && row.depth <= Entry.largestLevel
    && (mayNameLists || !row.descendants().some((item) => item instanceof EntrySymbol && item.list !== null)));
  return row;
}

const readItems = (json: Json): Row => new Row(...readArray(json, readItem, 0, largestLine()));

function readItem(json: Json): Item {
  if (typeof json === 'string') {
    const symbol = new EntrySymbol(json);
    ensure(symbol.isKnown);
    return symbol;
  }

  const fields = Object.entries(readObject(json));
  ensure(fields.length === 1);
  const [name, rows] = fields[0]!;
  const template = found(templates.get(name));
  return template.create(readArray(rows, readItems, template.fields));
}

function readResult(json: Json): Ti30xResult {
  const result = readFields(json, 'value', 'answer', 'shown', 'isExact', 'parts', 'base');
  const value = readValue(result.value);
  const answer = readValue(result.answer);
  const shown = readRow(result.shown);
  const isExact = readBoolean(result.isExact);
  const parts = readOptional(result.parts, readParts);
  const base = readOptional(result.base, (name) => readName(name, numberBases));

  // ans has the value of the result, with 13 digits or all of them.
  ensure(shown.count > 0
    && haveSameDigits(value.real, answer.real) && haveSameDigits(value.imaginaryValue, answer.imaginaryValue)
    && (!value.isComplex || parts !== null)
    && (base === null || (isExact && parts === null)));
  return Ti30xResult.restore(value, answer, shown, isExact, parts, base);
}

const haveSameDigits = (left: Value, right: Value): boolean =>
  Ti30xNumber.fromRational(left.number).toRational().equals(Ti30xNumber.fromRational(right.number).toRational());

function readParts(json: Json): ComplexParts {
  const parts = readFields(json, 'first', 'second', 'isNegative', 'isPolar');
  const readPart = (element: Json): Ti30xResult => {
    const part = readResult(element);
    ensure(part.parts === null && part.base === null);
    return part;
  };
  return {
    first: readPart(parts.first), second: readPart(parts.second),
    isNegative: readBoolean(parts.isNegative), isPolar: readBoolean(parts.isPolar),
  };
}

function readValue(json: Json): Value {
  if (!Object.hasOwn(readObject(json), 'real')) {
    return readReal(json);
  }

  const value = readFields(json, 'real', 'imaginary');
  const real = readReal(value.real);
  const imaginary = readReal(value.imaginary);
  const complex = Value.complex(real, imaginary);
  ensure(complex.isComplex && real.isDecimal === imaginary.isDecimal);
  return complex;
}

/** The digits of a root and of a multiple of π are calculated again. */
function readReal(json: Json): Value {
  const fields = readObject(json);
  if (Object.hasOwn(fields, 'surd')) {
    return Value.ofSurd(found(Surd.restore(readArray(readFields(json, 'surd').surd, readTerm, 1, Surd.mostRoots + 1))));
  }

  if (Object.hasOwn(fields, 'pi')) {
    const multiple = Value.ofPi(readRational(readFields(json, 'pi').pi));
    ensure(multiple.form !== null);
    return multiple;
  }

  const value = readFields(json, 'number', 'isDecimal');
  const number = readRational(value.number);
  const isDecimal = readBoolean(value.isDecimal);
  const result = Value.of(number, isDecimal);
  ensure(result.number.equals(number) && result.isDecimal === isDecimal);
  return result;
}

function readTerm(json: Json): SurdTerm {
  const [radicand, coefficient] = readArray(json, readRational, 2);
  ensure(radicand!.isWhole);
  return { radicand: radicand!.numerator, coefficient: coefficient! };
}

/** A number of at most 13 digits. */
function readDecimal(json: Json): Rational {
  const number = readRational(json);
  ensure(Value.decimal(number).number.equals(number));
  return number;
}

/** Only in lowest terms, as the writer gives it. */
function readRational(json: Json): Rational {
  const text = readText(json);
  ensure(text.length <= longestNumber && /^-?\d+(?:\/\d+)?$/.test(text));
  const [numerator, denominator = '1'] = text.split('/');
  const number = Rational.create(BigInt(numerator!), BigInt(denominator));
  ensure(writeRational(number) === text);
  return number;
}

/** The name of a value of an enumeration, in the same spelling. */
const readName = <T extends string>(json: Json, names: readonly T[]): T => found(names.find((name) => name === json));

function readWhole(json: Json, smallest: number, largest: number): number {
  ensure(typeof json === 'number' && Number.isInteger(json) && json >= smallest && json <= largest);

  // -0 is 0, as in every whole number.
  return json + 0;
}

function readText(json: Json): string {
  ensure(typeof json === 'string');
  return json;
}

function readBoolean(json: Json): boolean {
  ensure(typeof json === 'boolean');
  return json;
}

const readOptional = <T>(json: Json, readValueOf: (json: Json) => T): T | null => (json === null ? null : readValueOf(json));

function readArray<T>(json: Json, readItemOf: (json: Json) => T, fewest: number, most = fewest): readonly T[] {
  ensure(isArray(json) && json.length >= fewest && json.length <= most);
  return json.map((item) => readItemOf(item));
}

const isArray = (json: Json): json is readonly Json[] => Array.isArray(json);

function readObject(json: Json): { readonly [name: string]: Json } {
  ensure(json !== null && typeof json === 'object' && !isArray(json));
  return json;
}

/** An object with exactly these fields. */
function readFields<Name extends string>(json: Json, ...names: readonly Name[]): Readonly<Record<Name, Json>> {
  const fields = readObject(json);
  ensure(Object.keys(fields).length === names.length && names.every((name) => Object.hasOwn(fields, name)));
  return fields as Readonly<Record<Name, Json>>;
}

/** What the text must have given. */
function found<T>(value: T | null | undefined): T {
  ensure(value !== null && value !== undefined);
  return value;
}

/** An error for a damaged text. */
function ensure(isSound: boolean): asserts isSound {
  if (!isSound) {
    throw new DamagedError();
  }
}
