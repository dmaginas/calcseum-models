import { describe, expect, test } from 'vitest';
import content from './cases/ti-30x-plus.json';
import * as Constants from './constants';
import { DataEditor } from './data-editor';
import { EntrySymbol, Texts } from './items';
import { showsSame } from './screen';
import { check, checkOn, press, readCases, readNewestPair, split } from './shared-cases';
import { Statistics } from './statistics';
import { Ti30xCalculator } from './ti30x-calculator';

/**
 * REQ-23 to REQ-25: off and on, the state that is kept, and damaged states (sections Power and kept memory and Own choices
 * of story 6 of ti30x-behaviour.md). The shared cases hold the screens; here the calculator that was opened again is
 * compared with one that was only switched off and on.
 */

type Json = string | number | boolean | null | Json[] | JsonObject;
interface JsonObject {
  [name: string]: Json;
}

const setClassic = 'mode ▼ ▼ ▼ ▼ ▼ ▶ enter clear';

/** L1 and L2 with points that determine every regression. */
const twoLists = 'data 1 ▼ 2 ▼ 3 ▼ 4 ▼ 5 enter ▶ 2nd ▲ 2 ▼ 3 ▼ 7 ▼ 5 ▼ 11 enter 2nd quit';

const repeat = (key: string, count: number): string => new Array<string>(count).fill(key).join(' ');

/** A whole number, 1/3, √2, 5π/6, 2÷3, 1E−99, 1+2i, and −7 in x, y, z, t, a, b, c, and d. */
const variables = ['5', '1 n/d 3 ▶', '2nd √ 2 ▶', 'n/d 5 π ▼ 6 ▶', '2 ÷ 3', '1 EE (−) 99', '1 + 2 π π π', '(−) 7']
  .map((value, i) => `${value} sto→ ${repeat('x', i + 1)} enter`).join(' ');

/** Each part of the state has a value of its own, and each kind of value and of row occurs. */
const full = [
  variables,
  'data 1 ▼ 2 ▼ 3 enter ▶ 2nd ▲ 2 ▼ 3 ▼ 7 enter ▶ 2nd ▲ sto→ data 1 × 2 enter 2nd quit',
  '2nd data 4 ▼ ▼ ▼ ▼ enter 2nd quit',
  'table 1 2 x enter x + 1 enter clear 3 ▼ 2 ▼ ▶ enter 2nd quit',
  '4 n/d 6 enter 4 2nd U 5 ▼ 9 enter 2nd √ 2 ▶ enter ln ln ln 2 ▶ 8 ▶ enter e□ 2 ▶ enter math ▶ 1 (−) 3 ▶ enter',
  '127 2nd base n 1 enter 1.5 math ▶ ▶ 6 enter 3 + 4 π π π enter',
  '2nd set op × 2 enter 4 2nd op',
  '2nd expr-eval x + 1 enter 2nd quit',
  'mode ▶ enter ▼ ▶ enter ▼ ▶ ▶ enter ▼ ▶ enter clear',
].join(' ');

const start = (keys: string): Ti30xCalculator => press(new Ti30xCalculator(), keys);
const resetText = new Ti30xCalculator().keptText;
const parseKept = (calculator: Ti30xCalculator): JsonObject => JSON.parse(calculator.keptText) as JsonObject;

describe('REQ-24: when a case ends, the state read gives the same state again, and the screen of 2nd [off] and on', () => {
  test.each(readCases(content))('$group, $source: $steps', ({ group, source, steps }) => {
    const calculator = check(`${group}, ${source}`, steps);
    const text = calculator.keptText;
    const reopened = new Ti30xCalculator(99, text);
    expect(reopened.keptText).toBe(text);

    if (calculator.screen.isOff) {
      calculator.press('On');
    }

    if (calculator.screen.lines[0] === 'MEMORY CLEARED') {
      calculator.press('Clear'); // 2nd does not work on this screen.
    }

    press(calculator, calculator.screen.second ? 'off on' : '2nd off on');
    expect(calculator.keptText).toBe(text);
    expect(showsSame(calculator.screen, reopened.screen), `shows ${reopened.screen.lines.join('; ')}`).toBe(true);
  }, 60_000);
});

describe('REQ-23, own choices 2nd [off] and on after the three minutes: 2nd [off] leaves the empty home screen from '
  + 'everywhere, and after the three minutes, on brings back the same screen', () => {
  test.each([
    '12 +',
    '1 n/d',
    '1 enter ▲',
    '1 ÷ 0 enter',
    'mode ▼ ▶',
    'math ▶',
    '2nd random',
    '2nd recall',
    '2nd clrvar',
    '2nd reset',
    '2nd complex',
    '2nd base n',
    '2nd constants',
    '2nd convert',
    '2nd convert 1 ▼',
    'data',
    'data 5',
    'data sto→ data 2',
    'data sto→ data',
    'data data',
    'data data ◀ 1',
    'data data ◀ 3 enter enter x ▶',
    'data 1 ÷ 0 enter',
    '2nd data',
    '2nd data 2',
    '2nd data ▶ 1',
    '2nd data ▶ 1 7',
    'data 1 enter 2nd data 2 ▼ ▼ enter',
    'table',
    'table 1',
    'table 1 2 x ▶',
    'table 1 2 x enter enter 7',
    'table 1 2 x enter enter ▼ ▼ ▼ enter',
    '2nd set op × 2',
    '2nd set op × 2 enter',
    '2nd expr-eval x ▶',
    '2nd expr-eval x enter',
  ])('%s', (opening) => {
    const calculator = start(opening);
    const open = calculator.screen;
    expect(open.lines).not.toEqual(['']);

    checkOn(calculator, opening, 'wait <off> {} 3 enter 2nd clear <off> {} on');
    expect(showsSame(open, calculator.screen), `on shows ${calculator.screen.lines.join('; ')}`).toBe(true);

    const text = calculator.keptText;
    checkOn(calculator, opening, '2nd off <off> {} 5 <off> wait <off> on <>');
    expect(calculator.keptText).toBe(text);
    const { second, multiTap, listMarks } = calculator.screen;
    expect([second, multiTap, listMarks]).toEqual([false, false, false]);
    expect(press(calculator, '2nd off').screen.dots.flat()).not.toContain(true);
    expect(readNewestPair(press(calculator, 'on 7 enter').screen)).toBe('7|7');
  });
});

test('REQ-24: variables come back, and the calculator that was opened again shows the same with each of these keys', () => {
  const text = expectReopens(
    variables,
    `2nd recall ${repeat('▼', 7)} 2nd quit x + x x enter x x x x² enter x x x x × 6 enter 5 ◂▸≈ enter `
      + `${repeat('x', 5)} × 3 enter ${repeat('x', 6)} enter ${repeat('x', 7)} x² enter ${repeat('x', 8)} enter`).keptText;
  for (const part of ['"surd"', '"pi"', '"imaginary"', '"1/3"', '"-7"', '"isDecimal":true']) {
    expect(text).toContain(part);
  }
});

test('REQ-24: lists come back', () => {
  const many = Array.from({ length: DataEditor.largestLength }, (_, place) => `${place + 1}`).join(' ▼ ');
  const reopened = expectReopens(
    `data ${many} enter ▶ 2nd ▲ sto→ data 1 × 2 enter ▶ 1 n/d 3 ▼ 2nd √ 2 ) ▼ 2 ÷ 3 enter`,
    `data ${repeat('▼', 49)} ▶ ◂▸≈ 2nd ▲ ▶ ▼ enter clear ▼ ▼ ◂▸≈ ◀ ◀ 2nd ▲ 9 enter ▶ sto→ clear clear ▶ 2nd quit`);

  // The formula is not calculated again when it is read, but it follows the next change.
  checkOn(reopened, 'lists', 'data 9 enter ▶ ▲ <9|›18|1⁄3; 2|4|√2; 3|6|0.666667; 4|8|-------; [L2(1)=]18>');
});

describe('REQ-24: the values, x′(, and y′( after 1-VAR STATS, 2-VAR STATS, and the nine regressions come back', () => {
  test.each([[1, 2], [2, 3], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4], [9, 4], [10, 4], [11, 4]])(
    'item %i', (item, rows) => {
      // Each value goes into an entry; behind a function, 5 is its argument.
      const use = Array.from({ length: 20 }, (_, place) => `2nd data 1 ${repeat('▼', place)} enter 5 ) enter clear clear`);
      const reopened = expectReopens(
        `${twoLists} 2nd data ${repeat('▼', item)} enter ${repeat('▼', rows)} enter`, use.join(' '));
      expect(reopened.keptText).not.toContain('"statistics":null');
    });
});

test('Sx of a single value and the line of equal x are Error, and stay so', () => {
  expectReopens('data 3 enter ▶ 4 enter 2nd quit 2nd data 3 ▼ ▼ ▼ enter', `2nd data 1 ${repeat('▼', 18)} 2nd quit`);
});

test.each([
  'mode ▶ enter ▼ ▶ enter ▼ ▶ ▶ enter ▼ ▶ enter ▼ ▼ ▶ enter clear',
  'mode ▶ ▶ enter ▼ ▶ ▶ enter ▼ ▶ enter ▼ ▶ ▶ enter ▼ ▶ enter clear',
  'mode ▼ ▼ ▼ ▼ ▶ ▶ enter clear',
  'mode ▼ ▼ ▼ ▼ ▶ ▶ ▶ enter clear',
])('REQ-24: modes come back: %s', (modes) => {
  const reopened = expectReopens(
    modes, '1 n/d 4 enter ◂▸≈ 5 π enter 2nd √ (−) 4 enter clear clear 7 enter mode ▼ ▼ ▼ ▼');
  expect(parseKept(reopened).settings).not.toEqual(parseKept(new Ti30xCalculator()).settings);
});

describe('REQ-24: 37 lines with each template and a result of each form; each line can be pasted, those of MATHPRINT also in '
  + 'CLASSIC', () => {
  test.each([
    [
      'MATHPRINT', '',
      '4 n/d 6 enter|4 2nd U 5 ▼ 9 enter|2nd √ 8 enter|3 2nd ⁿ√ 64 enter|2 xⁿ 5 enter|3 2nd 1/x enter|e□ 2 enter|'
        + 'e□ e□ 3 enter|ln ln ln 2 ▶ 8 enter|math ▶ 1 (−) 3 enter|math 5 1 ▶ 4 ▶ x × 2 enter|math 6 1 ▶ 5 ▶ x enter|'
        + '2 xⁿ 3 xⁿ 2 enter|9 n/d 2 ▶ math 1 enter|253 math 4 enter|1 + 2nd √ 2 enter|5 π n/d 6 enter|(−) 2 π enter|'
        + '2 ÷ 3 enter|1 EE 50 enter',
    ],
    [
      'CLASSIC', setClassic,
      '4 n/d 6 enter|4 2nd U 5 n/d 9 enter|2nd √ 8 ) enter|3 2nd ⁿ√ 64 enter|2 xⁿ 5 enter|3 2nd 1/x enter|e□ 2 ) enter|'
        + 'e□ e□ 3 ) enter|ln ln ln 8 2nd , 2 ) enter|math ▶ 1 (−) 3 ) enter|math 5 x × 2 2nd , x 2nd , 1 2nd , 4 ) enter|'
        + 'math 6 x 2nd , x 2nd , 1 2nd , 5 ) enter|2 xⁿ 3 xⁿ 2 enter|9 n/d 2 math 1 enter|253 math 4 enter|'
        + '1 + 2nd √ 2 ) enter|5 π n/d 6 enter|(−) 2 π enter|2 ÷ 3 enter|1 EE 50 enter',
    ],
  ])('%s', (_, setup, entries) => {
    const both = [
      ...entries.split('|'), '1.5 math ▶ ▶ 6 enter', '127 2nd base n 1 enter', '5 2nd base n 2 enter',
      '9 2nd base n 4 enter', '3 + 4 π π π enter', '( 3 + 4 π π π ) 2nd complex 4 enter', '5 2nd complex 4 enter',
      '2nd constants 1 enter', '2nd set op × 2 enter 4 2nd op', '2nd op', '( 2 ) 2nd convert 1 enter enter',
      '2nd random 1 enter', '2nd answer enter', '4 prb prb 2 enter', '8 enter', '1 ÷ 3 enter', '◂▸≈',
    ];
    expect(both).toHaveLength(Ti30xCalculator.historyLength);
    const before = `${setup} ${both.join(' ')}`;
    expect(parseKept(start(before)).history).toHaveLength(Ti30xCalculator.historyLength);

    const paste = Array.from({ length: 2 * both.length }, (__, line) => `${repeat('▲', line + 1)} enter clear`).join(' ');
    expectReopens(before, `◂▸≈ clear ${paste} ${setup === '' ? `${setClassic} ${paste}` : ''}`);
  }, 120_000);
});

test.each([
  [
    'table 1 clear 2 x + 1 enter x x² enter 3 ▼ 2 ▼ ▼ enter',
    'table 1 enter enter enter enter enter enter ▼ ▼ ▼ ▶ clear 2nd quit table 2 4 ) enter table 3 4 ) enter',
  ],
  ['table 1 clear n/d x ▼ 2 enter enter 3 ▼ 2 ▼ ▶ enter ▼ enter 5 enter', 'table 1 enter enter ▼ ▼ ▼ enter 5 enter'],
  ['2nd set op × n/d 2 ▼ 3 enter', '2nd set op 2nd quit 4 2nd op 2nd op'],
  ['2nd expr-eval 2 x + x x x enter 3 enter 4 enter', '2nd expr-eval enter enter enter'],
  ['table 1 clear 2 x', 'table 2 3 ) enter'],
  ['table 1 clear 2 x enter enter 7', 'table 2 3 ) enter table 1 enter enter'],
  ['1 ÷ 0 enter clear clear π π π enter', '2nd answer enter ◂▸≈ 2nd answer × 2 enter'],
  ['2 ÷ 3 enter', '2nd answer × 3 enter ◂▸≈'],
  ['2nd set op × 2 enter 3 2nd op 2nd set op + 1 enter', '2nd op 2nd op'],
])('REQ-24: texts and results come back: %s', (before, after) => {
  expectReopens(before, after);
});

test('REQ-24, own choice Damaged state: kept values count, also those of a formula with rand', () => {
  expectReopens(
    'data 1 ▼ 2 ▼ 3 enter ▶ 2nd ▲ sto→ 2nd random 1 × data 1 enter', 'data ▶ ▼ enter clear 2nd quit 2nd random 1 enter');
});

test('own choice Random numbers: only a calculator without a kept state uses the random start', () => {
  const rand = '2nd random 1 enter';
  const kept = new Ti30xCalculator(5).keptText;
  expect(readNewestPair(press(new Ti30xCalculator(7, kept), rand).screen)).toContain('0.000093165');
  expect(readNewestPair(press(new Ti30xCalculator(5, '{}'), rand).screen)).toContain('0.000093165');
});

const isObject = (node: Json): node is JsonObject => node !== null && typeof node === 'object' && !Array.isArray(node);

/** true and false are kinds of their own. */
const kindOf = (value: Json): string =>
  (value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value === 'boolean' ? `${value}` : typeof value);

test('REQ-25: each part removed, or replaced by one of another kind, gives a reset calculator', () => {
  const others = ['null', 'true', '1.5', '"?"', '[]', '{}'].map((text) => JSON.parse(text) as Json);
  const optional = ['decimals', 'count', 'formula', 'statistics', 'parts', 'base'];
  const fixedLengths = ['variables', 'lists', 'functions', 'values'];
  const text = start(full).keptText;
  expect(new Ti30xCalculator(1, text).keptText).toBe(text);

  const root = JSON.parse(text) as JsonObject;
  let damaged = 0;
  const expectDamaged = (what: string) => {
    damaged++;
    expectIsReset(JSON.stringify(root), what);
  };

  const replace = (value: Json, put: (other: Json) => void, canBeNull: boolean, path: string) => {
    for (const other of others) {
      if (kindOf(value) !== kindOf(other) && !(other === null && canBeNull) && !(value === false && other === true)) {
        put(other);
        expectDamaged(`${JSON.stringify(other)} for ${path}`);
      }
    }

    put(value);
  };

  /** @param name The name of the field that holds the node; empty for one in an array. */
  const visit = (node: Json, name: string, path: string) => {
    if (isObject(node)) {
      const fields = Object.entries(node);
      for (const [field, value] of fields) {
        replace(value, (other) => {
          node[field] = other;
        }, optional.includes(field), `${path}.${field}`);

        delete node[field];
        expectDamaged(`without ${path}.${field}`);

        // All fields once more, so that they keep their order.
        for (const [other, kept] of fields) {
          delete node[other];
          node[other] = kept;
        }

        node.more = 1;
        expectDamaged(`with more in ${path}`);
        delete node.more;
        visit(value, field, `${path}.${field}`);
      }
    } else if (Array.isArray(node)) {
      for (const [i, value] of [...node.entries()]) {
        replace(value, (other) => {
          node[i] = other;
        }, name === 'values', `${path}[${i}]`);
        if (fixedLengths.includes(name)) {
          node.splice(i, 1);
          expectDamaged(`without ${path}[${i}]`);
          node.splice(i, 0, value);
        }

        visit(value, '', `${path}[${i}]`);
      }
    }
  };

  visit(root, '', '$');
  expect(JSON.stringify(root)).toBe(text);
  expect(damaged).toBeGreaterThan(2000);
}, 120_000);

test.each([null, '', 'not JSON', 'null', '[]', '{}', '1'])('REQ-25: texts that are no state at all: %s', (text) => {
  expectIsReset(text, text ?? 'null');
});

/** The kept state after `full`, with another content at a path. */
function change(path: string, create: (root: JsonObject, old: Json) => Json): string {
  const root = parseKept(start(full));
  const parts = path.slice(2).split(/[.[\]]+/).filter((part) => part !== '');
  const last = parts.pop()!;
  const parent = parts.reduce<Json>((node, part) => (node as JsonObject)[part]!, root) as JsonObject;
  parent[last] = create(root, parent[last]!);
  return JSON.stringify(root);
}

const copies = (node: Json, count: number): Json => new Array<Json>(count).fill(node);

/** The text is a state: its history is there again. */
function expectIsSound(text: string): void {
  const { history } = JSON.parse(text) as { history: Json[] };
  expect(parseKept(new Ti30xCalculator(0, text)).history).toHaveLength(history.length);
}

describe('REQ-25: well-formed JSON with a content that no calculator can have', () => {
  test.each([
    ['later format', '$.format', '2'],
    ['unknown symbol', '$.functions[0]', '["?"]'],
    ['empty symbol', '$.functions[0]', '[""]'],
    ['two digits as one symbol', '$.functions[0]', '["12"]'],
    ['constant that does not exist', '$.functions[0]', '["\\uE011?"]'],
    ['name of a list outside of a formula', '$.functions[0]', '["L1"]'],
    ['unknown template', '$.functions[0]', '[{"fractions": [["1"], ["3"]]}]'],
    ['fraction without its denominator', '$.functions[0]', '[{"fraction": [["1"]]}]'],
    ['two templates in one', '$.functions[0]', '[{"power": [["1"]], "absolute": [["1"]]}]'],
    [
      'five levels', '$.functions[0]',
      '[{"power": [[{"power": [[{"power": [[{"power": [[{"power": [["2"]]}]]}]]}]]}]]}]',
    ],
    ['denominator 0', '$.variables[1].value.number', '"1/0"'],
    ['fraction not in lowest terms', '$.variables[1].value.number', '"2/6"'],
    ['another value than ans', '$.variables[1].value.number', '"1/4"'],
    ['1E100', '$.variables[0].value.number', '"1E100"'],
    ['√4 as an exact root', '$.variables[2].value', '{"surd": [["4", "1"]]}'],
    ['√0 as an exact root', '$.variables[2].value', '{"surd": [["0", "1"]]}'],
    ['no root', '$.variables[2].value', '{"surd": [["1", "1"]]}'],
    ['roots in another order', '$.variables[2].value', '{"surd": [["2", "1"], ["3", "1"]]}'],
    ['0π', '$.variables[3].value', '{"pi": "0"}'],
    ['imaginary part 0', '$.variables[6].value.imaginary.number', '"0"'],
    ['circle of formulas', '$.lists[0].formula', '["L3"]'],
    ['formula of its own list', '$.lists[1].formula', '["L2"]'],
    ['formula without a list', '$.lists[1].formula', '["1"]'],
    ['formula with a syntax error', '$.lists[1].formula', '["L1", "+"]'],
    ['start 0 of rand', '$.random', '0'],
    ['start of rand that is too large', '$.random', '2147483563'],
    ['10 decimals', '$.settings.decimals', '10'],
    ['number of an angle unit', '$.settings.angle', '"1"'],
    ['regression without its coefficients', '$.statistics.values[0]', 'null'],
    ['regression without its count', '$.statistics.values[4]', 'null'],
    ['unknown statistics', '$.statistics.title', '"ax+c:L1,L2,1"'],
    ['statistics of L4', '$.statistics.title', '"ax+b:L1,L4,1"'],
    ['values of another regression', '$.statistics.title', '"Cubic:L1,L2,1"'],
    ['counter 0', '$.history[0].count', '0'],
    ['empty entry', '$.history[0].entry', '[]'],
  ])('%s', (what, path, json) => {
    expectIsReset(change(path, () => JSON.parse(json) as Json), what);
  });

  test('five levels: one fewer is sound', () => {
    expectIsSound(change(
      '$.functions[0]', () => JSON.parse('[{"power": [[{"power": [[{"power": [[{"power": [["2"]]}]]}]]}]]}]') as Json));
  });

  test.each([
    ['38 entries', '$.history', 38],
    ['51 elements', '$.lists[0].elements', 51],
  ])('%s: one fewer is sound', (what, path, count) => {
    const text = (length: number) => change(path, (_, old) => copies((old as Json[])[0]!, length));
    expectIsSound(text(count - 1));
    expectIsReset(text(count), what);
  });

  test('complex list element', () => {
    expectIsReset(
      change('$.lists[0].elements', (root) => copies((root.variables as Json[])[6]!, 1)), 'complex list element');
  });

  test.each([
    ['1E100 with all digits', '$.variables[0]', `1${'0'.repeat(100)}`],
    ['14 digits in a decimal number', '$.variables[4]', '3'.repeat(14)],
  ])('%s', (what, path, digits) => {
    expectIsReset(change(path, (_, old) => {
      const variable = old as { value: JsonObject; answer: JsonObject };
      variable.value.number = digits;
      variable.answer.number = digits;
      return old;
    }), what);
  });
});

/** REQ-25: what `JSON.parse` takes without a word, but no writer gives. */
describe('REQ-25: a text in another notation gives a reset calculator', () => {
  const text = start(full).keptText;

  test.each([
    ['a field twice', '"format":1,', '"format":1,"format":1,'],
    ['a field twice, and another one missing', '"isOperationNew":false,', '"format":1,'],
    ['a template twice', '{"fraction":', '{"fraction":[["1"],["3"]],"fraction":'],
    ['a whole number with a point', '"format":1,', '"format":1.0,'],
    ['a whole number with an exponent', '"format":1,', '"format":1e0,'],
    ['a number that is rounded to a whole one', '"format":1,', '"format":1.00000000000000000001,'],
    ['a number beyond 2^53', /"random":\d+/, '"random":9007199254740993'],
    ['a comma at the end', /}$/, ',}'],
    ['a name of every object', '"?"', '"?"'],
  ] as [string, string | RegExp, string][])('%s', (what, old, other) => {
    const changed = what === 'a name of every object'
      ? change('$.functions[0]', () => [{ constructor: [['1']] } as unknown as Json])
      : text.replace(old, other);
    expect(changed).not.toBe(text);
    expectIsReset(changed, what);
  });

  test('blanks and lines between the parts do not count', () => {
    expect(new Ti30xCalculator(0, JSON.stringify(JSON.parse(text), null, 2)).keptText).toBe(text);
  });
});

test('every symbol that a key or a menu types is known to the reader, also one of a later story', () => {
  const { variables: names, ...others } = Texts;
  const texts: string[] = Object.values(others);
  expect(texts.length).toBeGreaterThan(80);
  texts.push(
    ...'0123456789', ...names,
    ...[...'ABCDEF'].map((digit) => EntrySymbol.ofDigit(digit).text),
    ...Constants.all().map((constant) => EntrySymbol.ofConstant(constant)),
    ...Array.from({ length: DataEditor.listCount }, (_, list) => EntrySymbol.ofList(list)),
    ...[Statistics.count, Statistics.meanX, Statistics.estimateX, Statistics.estimateY, 'a', 'R²', 'r', 'Med']
      .map((name) => EntrySymbol.ofStatistics(name)),
    'sin(', 'sin⁻¹(', 'sinh(', 'sinh⁻¹(', 'cos(', 'cos⁻¹(', 'cosh(', 'cosh⁻¹(', 'tan(', 'tan⁻¹(', 'tanh(', 'tanh⁻¹(');
  const isKnown = (text: string) => new EntrySymbol(text).isKnown;

  // The marks alone are no symbols; the constants of their texts are only the first characters of others.
  expect(texts.filter((text) => !isKnown(text))).toEqual([Texts.statisticsMark, Texts.constantMark]);
  expect([
    '', ' ', '?', '12', 'L4', 'L', 'xy', 'sin', Texts.constantMark, `${Texts.statisticsMark}?`, `${Texts.firstHexDigit}1`,
    '\uE026', '\uE02F',
  ].filter(isKnown)).toEqual([]);
});

/**
 * After `before`, the calculator that is closed and opened again and the one that is switched off and on show the same with
 * each of the keys in `after`.
 */
function expectReopens(before: string, after: string): Ti30xCalculator {
  const switched = start(`${before} 2nd off on`);
  const reopened = start(`${before} reopen`);
  expect(reopened.keptText).not.toBe(resetText);
  const expectSame = (key: string) => {
    if (!showsSame(switched.screen, reopened.screen)) {
      throw new Error(
        `${before} reopen … ${key} shows ${reopened.screen.lines.join('; ')}, not ${switched.screen.lines.join('; ')}`);
    }
  };
  expectSame('');
  for (const key of split(after)) {
    press(switched, key);
    press(reopened, key);

    // The way up to a line of the history is long; what enter pastes from there tells a difference too.
    if (key !== '▲') {
      expectSame(key);
    }
  }

  expect(reopened.keptText).toBe(switched.keptText);
  return reopened;
}

function expectIsReset(text: string | null, what: string): void {
  const calculator = new Ti30xCalculator(0, text);
  if (calculator.keptText !== resetText) {
    throw new Error(`${what} is not noticed`);
  }

  expect(calculator.screen.lines).toEqual(['']);
}
