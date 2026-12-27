import { describe, expect, test } from 'vitest';
import cases from './cases/el-531th.json';
import baseCases from './cases/el-531th-bases.json';
import statisticsCases from './cases/el-531th-statistics.json';
import { El531thCalculator } from './el531th-calculator';
import { type El531thKey, el531thKeys } from './key';
import { check, checkDisplays, createCalculator, press, readBothLines, type SharedCase } from './shared-cases';

/**
 * The engine by its keys. The shared cases come from Calcseum; the other tests are ported from the C# tests there, with
 * their sources as el531th-behaviour.md names them: "M" is the manual, "G p." a page of the guide, "own choice" a case
 * of a section Own choices there. The numbers of the requirements are those of epic-sharp-el531th.
 */
const files: [name: string, atLeast: number, rows: SharedCase[]][] = [
  ['el-531th.json', 424, cases],
  ['el-531th-bases.json', 97, baseCases],
  ['el-531th-statistics.json', 64, statisticsCases],
];

/** REQ-11 and INV-5 of epic-web-version: the C# engine passes the same cases, see tests/Calcseum.SharpEl531th.Tests. */
describe.each(files)('%s', (_, atLeast, rows) => {
  test.each(rows)('$group, $source: $steps', (row) => {
    checkDisplays(row);
  });

  /** Notices when cases are lost. New ones may be added. */
  test('the shared cases are complete and name their group and source', () => {
    expect(rows.length).toBeGreaterThanOrEqual(atLeast);
    expect(rows.filter(({ group, source }) => !group?.trim() || !source?.trim())).toEqual([]);
  });
});

/** Invented broken cases: a wrong display, an unknown key, and no display. */
test.each([
  ['1+2=[4.]', 'shows 3.'],
  ['1?2=[3.]', 'unknown key'],
  ['1+2=[3.]?', 'unknown key'],
  ['1+2=', 'no display'],
])('the broken case %s fails and is named', (steps, problem) => {
  const run = () => checkDisplays({ group: 'Group', source: 'source', steps });
  expect(run).toThrow(`Group, source: ${steps}`);
  expect(run).toThrow(problem);
});

test('there are 49 different keys', () => expect(new Set(el531thKeys).size).toBe(49));

test('an unknown key is rejected', () => {
  expect(() => createCalculator().press('Digit10' as El531thKey)).toThrow(RangeError);
});

/** REQ-01, REQ-23 of epic-web-version. */
test('the start shows an empty upper line, 0., and DEG', () => {
  check(createCalculator(), 'M Display after the start', '[|0.]{DEG}');
});

/** REQ-11. Production uses Math.random; the source is outside the engine (INV-3). */
test('RANDOM asks its source', () => {
  const requests: number[] = [];
  let isLargest = false;
  const calculator = new El531thCalculator((limit) => {
    requests.push(limit);
    return isLargest ? limit - 1 : 0;
  });
  for (const [item, name, count, smallest, largest] of [
    ['0', 'RAN', 1000, '0.', '0.999'], ['1', 'DICE', 6, '1.', '6.'], ['2', 'COIN', 2, '0.', '1.'], ['3', 'INT', 100, '0.', '99.'],
  ] as const) {
    requests.length = 0;
    isLargest = false;
    const source = 'M Random Function; upper line: decision';
    check(calculator, source, `ON/C RANDOM ${item} ENT[${name}|${smallest}]`);
    isLargest = true;
    check(calculator, source, `ENT[${name}|${largest}] ON/C[|0.] RCL Y[Y=|${largest}]`);
    expect(requests).toEqual([count, count]);
  }
});

const repeat = (keys: string, count: number) => keys.repeat(count);

/** Enters an equation of this length whose value is its first number: zeros fill it. */
function enterLong(calculator: El531thCalculator, start: string, length: number): void {
  check(calculator, 'Preparation', `ON/C ${start}0[0.] ◀▶`); // Now each digit goes into the equation.
  for (let i = start.length + 1; i < length; i++) {
    calculator.press('Digit0');
  }
}

describe('entry', () => {
  /** REQ-05. */
  test('the overwrite mode stays until RESET', () => {
    const source = 'M: 2ndF INS; ON/C: story, REQ-05';
    const calculator = createCalculator();
    check(calculator, source, '[0.]');
    expect(calculator.display.cursorForm).toBe('Insert');
    check(calculator, source, 'INS 12+34 ON/C 56+7=▶ 8[8_6+7|0.]');
    expect(calculator.display.cursorForm).toBe('Overwrite');
    check(calculator, source, 'CA 56+7=▶ 8[8_6+7|0.]');
    check(calculator, source, 'RESET 56+7=▶ 8[8_56+7|0.]');
    expect(calculator.display.cursorForm).toBe('Insert');
    check(calculator, source, 'INS 9[89_6+7|0.] INS 1[891_6+7|0.]');
  });

  /** REQ-06. Each equation has 48 or 47 characters with its =: three of 47 fit into 142, three of 48 do not. */
  test.each([
    [47, '[1+0000000000→|1.]'],
    [48, '[2+0000000000→|2.]'],
  ])('with %i characters each, the oldest equations go first', (length, oldest) => {
    const calculator = createCalculator();
    for (const first of [1, 2, 3]) {
      enterLong(calculator, `${first}+`, length - 1);
      calculator.press('Equals');
    }

    check(calculator, 'M: 142 characters for all stored equations; the = counts: own choice', `2ndF▲${oldest}`);
  });

  /** REQ-09: the long equation of the plan, 142 characters with its =. */
  test('an equation with 142 characters is accepted', () => {
    const calculator = createCalculator();
    enterLong(calculator, '1+', 141);
    check(calculator, 'M Error 4; the = counts: own choice', '=[1+0000000000→|1.] ON/C ▲[1+0000000000→|1.]');
  });

  /** REQ-09, REQ-10: the = as character 143. */
  test('the = as character 143 is Error 4', () => {
    const calculator = createCalculator();
    enterLong(calculator, '1+', 142);
    check(
      calculator, 'M Error 4; the = counts: own choice',
      '[←00000000000_|0.] =[Error 4|] ◀[←00000000000_|0.] DEL =[1+0000000000→|1.]');
  });

  /** REQ-09. The character is not entered, wherever it was typed. */
  test.each(['0', '+', '▶ 7', '◀ (', 'ab/c', "D°M'S"])('character 143 %s is Error 4', (keys) => {
    const calculator = createCalculator();
    enterLong(calculator, '1+', 142);
    if (keys.length > 1) {
      calculator.press('Left');
    }

    check(calculator, 'Own choice: Error 4 at the entry', `${keys}[Error 4|] ▶[←00000000000_|0.] DEL =[1.]`);
  });

  /** The number in the lower line counts too: Exp enters three characters. */
  test('the number under entry counts', () => {
    const calculator = createCalculator();
    enterLong(calculator, '1+', 138);
    check(calculator, 'Own choice: Error 4 at the entry', '+1[←0000000000+_|1.] Exp[Error 4|] ◀[←000000000+1_|0.]');
  });

  /** ANS has three characters. */
  test('ANS counts as three characters', () => {
    const calculator = createCalculator();
    calculator.press('Add');
    for (let i = 0; i < 68; i++) {
      calculator.press('Digit1');
      calculator.press('Add');
    }

    check(calculator, 'Own choice: ANS counts as three', '1[1.] =[ANS+1+1+1+1+→|69.] ◀ +[←+1+1+1+1+1+_|0.] 1[Error 4|]');
  });

  /** REQ-04: + and K are two characters more. */
  test('the constant counts for Error 4', () => {
    const calculator = createCalculator();
    check(calculator, 'M [3]', '1+2=[3.] 5▶[5.] ◀');
    for (let i = 0; i < 139; i++) {
      calculator.press('Digit0');
    }

    check(calculator, 'Own choice: Error 4', '=[Error 4|] ◀[←00000000005_|0.]');
  });

  /** REQ-23. */
  test.each([
    ['M Clearing: ON/C', 'ON/C', true, true, true],
    ['M Clearing: CA', 'CA', false, false, true],
    ['M Clearing: MODE 0', 'MODE 0', false, false, true],
    ['M Clearing: MODE 0', 'MODE ENT', false, false, true],
    ['Own choice: HOME', 'HOME', false, false, true],
    ['Own choice: OFF', 'OFF ON/C', false, false, true],
    ['M Clearing: M-CLR 0 0', 'M-CLR 0 0', false, false, true],
    ['M Clearing: M-CLR 0 ENT', 'M-CLR 0 ENT', false, false, true],
    ['M Clearing: M-CLR 1 0', 'M-CLR 1 0', false, false, false],
    ['M Clearing: M-CLR 1 ENT', 'M-CLR 1 ENT', false, false, false],
    ['M Menus: ◀ ▶ ENT', 'M-CLR ▶ ENT ENT', false, false, false],
    ['M Clearing: RESET', 'RESET', false, false, false],
  ])('%s: %s clears', (source, keys, keepsAnswer, keepsEquations, keepsSettings) => {
    for (const before of ['', '5×6', '5÷0=']) {
      const start = `SETUP 0 0 SETUP 1 2 3+4=[7.00] ${before} ${keys}[|0.]`;
      const settings = keepsSettings ? 'FIX DEG' : 'DEG';
      const stored = keepsSettings ? '7.00' : '7.';
      check(createCalculator(), source, start + (keepsEquations ? `{${settings} ▲}▲[3+4=|${stored}]` : `{${settings}}▲[|0.]`));
      const answer = keepsAnswer ? '8.00' : keepsSettings ? '1.00' : '1.';
      check(createCalculator(), source, `${start} +1=[${answer}]`);
      check(createCalculator(), source, `${start} 5=[5=|${keepsSettings ? '5.00' : '5.'}]`);
      check(
        createCalculator(), `${source}; TAB 9 after RESET: own choice`,
        `${start} SETUP 0 0 3+4=[${keepsSettings ? '7.00' : '7.000000000'}]`);
    }
  });

  /**
   * Own choice: the labels of the statistics, STAT VAR, and ALPHA before a logical operation have no effect in the
   * normal mode.
   */
  test('the labels of the statistics do nothing in the normal mode', () => {
    const afterSecondFunction: El531thKey[] = ['Alpha', 'OpenParenthesis', 'CloseParenthesis'];
    const afterAlpha: El531thKey[] = [
      ...el531thKeys.slice(0, 10), 'DecimalPoint', 'ChangeSign', 'Multiply', 'Divide', 'OpenParenthesis',
      'CloseParenthesis', 'Hyperbolic', 'Sine', 'Cosine', 'Tangent', 'Pi',
    ];
    const sequences: El531thKey[][] = [
      ...afterSecondFunction.map((key): El531thKey[] => ['SecondFunction', key]),
      ...afterAlpha.map((key): El531thKey[] => ['Alpha', key]),
    ];
    for (const keys of sequences) {
      for (const before of ['[|0.]', '3+4[3+_|4.]', '3+4=[3+4=|7.]', '1÷0=[Error 2|]', 'SETUP[_FSE TAB|0   1]']) {
        if (keys[0] === 'Alpha' && before.startsWith('SETUP')) {
          continue; // In a menu there is no ALPHA, so a digit after it chooses an item.
        }

        const calculator = createCalculator();
        check(calculator, 'Own choice', before);
        const expected = calculator.display;
        keys.forEach((key) => calculator.press(key));
        expect(calculator.display, `${keys.join(' ')} after ${before}`).toEqual(expected);
      }
    }
  });

  /** Own choice: after an error and in a menu, the keys for functions and memories have no effect. */
  test.each(['1÷0=[Error 2|]', 'SETUP[_FSE TAB|0   1]', 'RANDOM ENT[RAN|0.]'])('functions need an equation: %s', (before) => {
    const keys = [
      'hyp', 'archyp', 'sin', 'sin⁻¹', 'π', 'DRG', 'DRG▶', 'yˣ', 'ˣ√', '√', 'x²', 'x⁻¹', 'n!', 'nCr', 'nPr', '%', 'MDF',
      'RANDOM', ',', '→rθ', '→xy', '←,→', 'M+', 'M−', 'ALPHA', 'STO', 'RCL', 'ab/c', 'd/c', "D°M'S", '↔DEG',
    ];
    for (const key of keys) {
      const calculator = createCalculator();
      check(calculator, 'Own choice', before);
      const expected = calculator.display;
      check(calculator, `Own choice: ${key}`, `${key}${before.slice(before.indexOf('['))}`);
      expect(calculator.display).toEqual(expected);
    }
  });
});

describe('calculation', () => {
  const source = 'M Error 3; count and place: own choice';

  /** REQ-09. Each open parenthesis is a pending operation. */
  test('24 pending operations give a result', () => {
    check(createCalculator(), source, `${repeat('(', 24)}7=[7.]`);
    check(createCalculator(), source, `${repeat('(', 25)}7=[Error 3|] ◀[←(((((((((((_(→|0.]`);
    check(createCalculator(), source, `1+2×${repeat('(', 22)}7=[15.]`);
    check(createCalculator(), source, `1+2×${repeat('(', 23)}7=[Error 3|]`);
    check(createCalculator(), source, `${repeat('(', 23)}1+(2=[Error 3|]`);
    check(createCalculator(), source, `${repeat('(', 23)}1+2×3=[7.]`);
    check(createCalculator(), source, `${repeat('(', 24)}1+2×3=[Error 3|] ◀[←((((((((((1_+→|0.]`);
  });

  /** REQ-09. */
  test('10 pending numbers give a result', () => {
    const ten = repeat('1+(', 10);
    check(createCalculator(), source, `${ten}1=[11.]`);
    check(createCalculator(), source, `${ten}1+2=[13.]`);
    check(createCalculator(), source, `${ten}1+2×3=[Error 3|] ◀[←(1+(1+(1+(1_+→|0.]`);
    check(createCalculator(), source, `${ten}1+(1=[Error 3|] ◀[←(1+(1+(1+(1_+→|0.]`);
    check(createCalculator(), source, `${repeat('(1+1)+', 20)}1=[41.]`); // Finished ones do not count.
  });

  /** REQ-09. A function waits only if something above it follows. */
  test('pending functions count', () => {
    check(createCalculator(), source, `${repeat('√', 25)}1=[1.]`);
    check(createCalculator(), source, `${repeat('√', 26)}1=[Error 3|] ◀[←√√√√√√√√√√√_√→|0.]`);
    check(createCalculator(), source, `${repeat('√', 25)}1x²=[Error 3|]`);
    check(createCalculator(), source, `${repeat('1+(', 9)}1+2x²=[14.]`);
    check(createCalculator(), source, `${repeat('1+(', 10)}1+2x²=[Error 3|]`);
  });

  /** REQ-18. Error 3: the parts of a fraction wait only for a parenthesis, and a mixed number is one number. */
  test('the parts of a fraction can wait', () => {
    const ten = repeat('1+(', 10);
    const fractionSource = 'M Error 3; count: own choice';
    check(createCalculator(), fractionSource, `${ten}1ab/c2ab/c3=[11r2r3.]`);
    check(createCalculator(), fractionSource, `${ten}1ab/c(2=[Error 3|]`);
    check(createCalculator(), fractionSource, `${repeat('(', 24)}1ab/c2ab/c3=[1r2r3.]`);
    check(createCalculator(), fractionSource, `${repeat('(', 22)}1ab/c2ab/c(3=[1r2r3.]`);
    check(createCalculator(), fractionSource, `${repeat('(', 23)}1ab/c2ab/c(3=[Error 3|]`);
  });

  /** REQ-09. Each sign of a form is a character. */
  test('functions count for Error 4', () => {
    const calculator = createCalculator();
    for (let i = 0; i < 28; i++) {
      calculator.press('Hyperbolic');
      calculator.press('Sine');
    }

    // 28 × 4 characters and 10 × 3; hyp is not needed.
    for (let i = 0; i < 10; i++) {
      calculator.press('Tangent');
    }

    check(calculator, 'Own choice: a form counts its characters', '[←antantantan_|0.] √[Error 4|]');
  });

  /** REQ-11: the key π and each step are rounded, so these angles are only almost a multiple. */
  test('calculated multiples of π are exact angles', () => {
    const exact = 'Own choice: exact angles';
    check(createCalculator(), exact, 'DRG sin(17π)=[0.] cos(7π÷2)=[0.] tan(7π÷2)=[Error 2|]');
    for (let k = 1; k <= 99; k++) {
      check(createCalculator(), exact, `DRG sin(${k}π)=[0.]`);
      if (k % 2 === 1) {
        check(createCalculator(), exact, `DRG tan(${k}π÷2)=[Error 2|]`);
      }
    }
  });
});

describe('memories', () => {
  const names = ['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M'];

  /** REQ-14. */
  test('each memory keeps its value', () => {
    const source = 'M Memory Calculations; keys: G p. 3';
    const calculator = createCalculator();
    names.forEach((name, i) => check(calculator, source, `${i + 1} STO ${name}[${i + 1}⇒${name}|${i + 1}.]`));
    names.forEach((name, i) =>
      check(calculator, source, `RCL ${name}[${name}=|${i + 1}.] ALPHA ${name}×1=[${name}×1=|${i + 1}.]`));
  });

  test.each(['ALPHA A+1=', '5 STO A', '5 M+', '5 M−'])('%s clears the stored equations', (keys) => {
    check(createCalculator(), 'M Playback', `1+2= ${keys} ON/C{DEG${keys.includes('M') ? ' M' : ''}} ▲[|0.]`);
  });

  test.each([
    ['M Clearing: ON/C', 'ON/C', true, true],
    ['M Clearing: CA', 'CA', true, false],
    ['M Clearing: MODE 0', 'MODE 0', true, false],
    ['Own choice: HOME', 'HOME', true, false],
    ['Own choice: OFF', 'OFF ON/C', true, false],
    ['M Clearing: M-CLR 0 0', 'M-CLR 0 0', false, false],
    ['M Clearing: M-CLR 0 ENT', 'M-CLR 0 ENT', false, false],
    ['M Clearing: M-CLR 1 0', 'M-CLR 1 0', false, false],
    ['M Clearing: M-CLR 1 ENT', 'M-CLR 1 ENT', false, false],
    ['M Clearing: RESET', 'RESET', false, false],
  ])('%s: %s clears the memories', (source, keys, keepsM, keepsOthers) => {
    const steps = `DRG 5 STO M 6 STO A 7 STO Y 8 STO X ${keys}[|0.]`;
    const unit = ['RESET', 'M-CLR 1 0', 'M-CLR 1 ENT'].includes(keys) ? 'DEG' : 'RAD'; // All settings.
    check(createCalculator(), source, `${steps}{${unit}${keepsM ? ' M' : ''}} RCL M[${keepsM ? '5.' : '0.'}]`);
    const kept = (value: string) => (keepsOthers ? value : '0.');
    check(createCalculator(), source, `${steps} RCL A[${kept('6.')}] RCL Y[${kept('7.')}] RCL X[${kept('8.')}]`);
  });

  /** The memories live only while the page is open: a new calculator has none. */
  test('a new calculator starts with empty memories', () => {
    const calculator = createCalculator();
    press(calculator, '5 STO A 6 M+');
    check(createCalculator(), 'Decision', 'RCL A[0.] RCL M[0.]{DEG}');
  });
});

/** REQ-19. The high stroke and the mark for minutes are different characters, so that the drawing can tell them apart. */
test('minutes have their own mark', () => {
  const time = createCalculator();
  check(time, 'Own choice: mark for minutes', "1D°M'S30=[1°30'0\"]");
  expect(time.display.number).toBe('1°30′0"');
  const thousand = createCalculator();
  check(thousand, 'M [2]', "1000=[1'000.]");
  expect(thousand.display.number).toBe("1'000.");
});

/** The display that a situation ends with, to check that a key does not change it. */
const lastDisplay = (situation: string) => situation.slice(situation.lastIndexOf('['));

/** REQ-20. "Own choice" is a case of the section Own choices for story 6. */
describe('number bases', () => {
  test.each(['CA', 'MODE 0', 'HOME', 'OFF ON/C', 'M-CLR 0 0', 'M-CLR 1 0', 'RESET'])('%s ends the base', (keys) => {
    check(
      createCalculator(), 'Own choice: changing the base',
      `▶HEX A= ON/C[|0]{DEG ▲ H} ${keys}[|0.]{DEG} A[ANS^_|0.]`);
  });

  test.each(['0 0', '0 1', '0 2', '0 4'])('the notation %s has no influence', (item) => {
    check(
      createCalculator(), 'Own choice: display',
      `SETUP 1 1 SETUP ${item} ▶HEX 12345[_|12345] =[12345] STO A RCL A[12345] ON/C▲[|0] 12345▶OCT[221505] ▶HEX[12345]`
        + " ▶DEC SETUP 0 3[74'565.]");
  });

  /**
   * Own choice, for RANDOM manual (Random Function): these keys have no meaning in any base. DRG▶ to eˣ and the like
   * stand for 2ndF and their key.
   */
  const keysWithoutMeaning = [
    '.', 'Exp', 'ab/c', 'd/c', "D°M'S", '↔DEG', 'DRG', 'DRG▶', 'MDF', 'RANDOM', '%', ',', '←,→', '→rθ', '→xy', 'n!', 'nCr',
    'nPr', 'archyp', 'sin⁻¹', 'cos⁻¹', 'tan⁻¹', 'ˣ√', 'x⁻¹', '³√', '10ˣ', 'eˣ', '2ndF.', '2ndF DRG', '2ndF(', '2ndF)',
    'ALPHA.', 'ALPHA 1', 'ALPHA+/−', 'ALPHA×', 'ALPHA(', 'ALPHA DRG', 'STO.', 'RCL Exp',
    '2ndF ALPHA', 'ALPHA÷', 'ALPHA)', 'ALPHA Exp', 'ALPHA ab/c', "ALPHA D°M'S",
  ];
  const letters = ['A', 'B', 'C', 'D', 'E', 'F', '2ndF√'];

  test.each([
    ['BIN', ['2', '3', '4', '5', '6', '7', '8', '9', '2ndF 2', ...letters]],
    ['PEN', ['5', '6', '7', '8', '9', ...letters]],
    ['OCT', ['8', '9', ...letters]],
    ['HEX', []],
  ])('keys without a meaning change nothing in %s', (name, digits) => {
    const situations = [
      '[|0]', '11[_|11]', '11+[11+_|0]', '11+1[11+_|1]', '11+1◀◀[11_+1|0]', '11=[11=|11]', '1+0=[1+0=|1]',
      '11 STO B RCL B[B=|11]', '11= ON/C▲[11=|11]', `11▶${name}[11]`, '1÷0=[Error 2|]', 'SETUP 0 0 11=[11]',
    ];
    for (const situation of situations) {
      for (const key of [...keysWithoutMeaning, ...digits]) {
        const start = `1.5 STO A ON/C ▶${name} ${situation}`;
        const [expected, actual] = [createCalculator(), createCalculator()];
        check(expected, 'Own choice', start);
        check(actual, 'Own choice', start);
        check(actual, 'Own choice: keys without a meaning', `${key}${lastDisplay(situation)}`);
        expect(actual.display, `${key} after ${start}`).toEqual(expected.display);

        // What is not in the display: the entry, the constant, the prefix, the memories, and the unit.
        for (const later of ['1', '=', '+1=', '1=', 'RCL ANS', 'ON/C', '▶DEC', 'RCL A', 'RCL M', 'RCL Y', 'sin 1=']) {
          press(expected, later);
          press(actual, later);
          expect(actual.display, `${key} after ${start}, then ${later}`).toEqual(expected.display);
        }
      }
    }
  });

  /** The clicks of the C# tests of the plugin. */
  test('the examples of the guide', () => {
    check(createCalculator(), 'M [9]', '25▶BIN[25▶BIN|11001]{DEG b}');
    check(
      createCalculator(), 'G p. 26',
      '▶HEX 1AC[_|1AC]{DEG H} ▶BIN[1AC▶BIN|110101100]{DEG b} ▶PEN[110101100▶PE→|3203]{DEG P} ▶OCT[3203▶OCT|654]{DEG o}'
        + ' ▶DEC[654▶DEC|428.]{DEG} ON/C ▶BIN 1011 AND[1011AND_|0]{DEG b} 101=[1011AND101=|1]{DEG b}');
    check(createCalculator(), 'M [9]', '▶HEX 5A OR C3=[5AORC3=|db]{DEG H}');
    check(
      createCalculator(), 'Own choice: form',
      '▶HEX 5A OR C3= ON/C NOT[NOT_|0] ON/C XOR[ANSXOR_|0] ON/C XNOR[ANSXNOR_|0] ON/C NEG[NEG_|0]');
  });

  /** Table [16]; the matrix of the plan. */
  test('511 fits into BIN, and 512 does not', () => {
    check(createCalculator(), 'M [16]', '511▶BIN[511▶BIN|111111111]{DEG b}');
    check(createCalculator(), 'M [16]', '512▶BIN[Error 2|]{DEG}');
  });
});

/** REQ-21, REQ-22. "Own choice" is a case of the section Own choices for story 4, and "Mathematics" is calculated. */
describe('statistics', () => {
  /** Suitable for each regression mode. */
  const pairs = '1(x,y)2 DATA 2(x,y)3 DATA 3(x,y)5 DATA';

  /** The calculated table in the section Statistics. */
  test.each([
    [3, '1.527593357', '0.497593536', '0.999249763', '11.1793427', '3.775956534', '2.8', '29.81619914'],
    [4, '-0.123490477', '8.693134877', '0.856569719', '11.92775338', '3.204443775', '0.899961934', '47.12304319'],
    [5, '2.102216408', '1.193342928', '0.967713429', '10.99363855', '3.694742613', '0.899961934', '9.888381521'],
    [6, '14.2888322', '-13.92006803', '-0.716881171', '10.80881519', '3.245654616', '0.473333333', '12.76666667'],
  ])('the calculated regression of MODE 1 %i', (mode, a, b, r, y, x, mean, sum) => {
    const data = '1(x,y)2.5 DATA 2(x,y)4 DATA 3(x,y)7(x,y)2 DATA 5(x,y)18 DATA';
    check(
      createCalculator(), 'Mathematics',
      `MODE 1 ${mode}[Stat ${mode}|0.] ${data}[DATA SET=|4.] RCL a[${a}] RCL b[${b}] RCL r[${r}]`
        + ` 4 y'[4y'|${y}] 10 x'[10x'|${x}] ←,→[10x'|${x}] RCL x̄[${mean}] RCL Σxy[${sum}]`);
  });

  /** Own choice: too many items; M Data Entry: 100 items. */
  test.each([
    [0, '7', 100],
    [0, '7(x,y)1', 50],
    [1, '7(x,y)8', 50],
    [1, '7(x,y)8(x,y)2', 33],
  ])('the data are limited: MODE 1 %i takes %s %i times', (mode, set, count) => {
    const calculator = createCalculator();
    press(calculator, `MODE 1 ${mode}`);
    for (let i = 0; i < count; i++) {
      press(calculator, `${set} DATA`);
    }

    const n = set.endsWith('2') ? 2 * count : count;
    const entry = set.replaceAll('(x,y)', ',');
    check(
      calculator, 'M Data Entry',
      `[DATA SET=|${count}.] ${set} DATA[Error 3|] ◀[${entry}_|0.] ON/C RCL n[${n}.]`);
    check(
      calculator, 'Own choice: DATA again leads to the cleared display',
      `▼ 2ndF DATA ${set} DATA[${count}.] DATA[Error 3|] ◀[|0.] ▼[X1=|7.]`);
  });

  /** Own choice; the item stays selected. */
  test.each([
    ['5 DATA[DATA SET=|1.]', false, 1],
    ['5 DATA 6 DATA ▲ 2ndF DATA[DATA SET=|1.]', false, 1],
    ['5(x,y)4 DATA ▼[X1=|5.]', true, 1],
  ])('other keys do nothing at the data: %s', (situation, isSelected, count) => {
    for (const key of ['◀', '▶', 'DEL', '=', 'ab/c', 'd/c', '↔DEG', 'MDF', '←,→', 'ALPHA◀', "D°M'S"]) {
      const start = `MODE 1 0 ${situation}`;
      const [expected, calculator] = [createCalculator(), createCalculator()];
      check(expected, 'Own choice', start);
      check(calculator, 'Own choice: ◀, ▶, DEL …', `${start} ${key}${lastDisplay(situation)}`);
      expect(calculator.display, key).toEqual(expected.display);
      check(calculator, `Own choice: ${key}`, isSelected ? '9 DATA[X1=|9.]' : `9 DATA[DATA SET=|${count + 1}.]`);
    }
  });

  const allValues = ['n', 'x̄', 'sx', 'σx', 'Σx', 'Σx²', 'ȳ', 'sy', 'σy', 'Σy', 'Σy²', 'Σxy', 'r', 'a', 'b', 'c'];

  /**
   * Own choice: forms and available values. A value that the mode does not have changes nothing, and neither does any in
   * the normal mode after ALPHA.
   */
  test.each([
    [0, 6, ''],
    [1, 15, ''],
    [2, 16, 'r'],
    [3, 15, ''],
    [4, 15, ''],
    [5, 15, ''],
    [6, 15, ''],
  ])('the values that MODE 1 %i has', (mode, count, missing) => {
    const start = `MODE 1 ${mode} ${mode === 0 ? '1 DATA 2 DATA 4 DATA' : pairs} ON/C`;
    for (const [i, name] of allValues.entries()) {
      if (i < count && name !== missing) {
        check(
          createCalculator(), 'Own choice: forms',
          `${start} ALPHA ${name}[${name}_|0.]{DEG STAT} DEL[|0.] 2 RCL ${name}[2${name}_|0.] ◀[2_${name}|0.]`);
        const calculator = createCalculator();
        check(calculator, 'Own choice: forms', `${start} RCL ${name}{DEG STAT}`);
        expect(readBothLines(calculator).split('|')[0]).toBe(`${name}=`);
      } else {
        check(
          createCalculator(), 'Own choice: available values',
          `${start} RCL{ALPHA DEG STAT}${name}[|0.]{DEG STAT} 7 RCL ${name}[_|7.] ALPHA ${name}[_|7.] 1=[71=|71.]`);
      }
    }
  });

  /** Own choice, REQ-20: the keys for number bases, and in SD x' and y'. */
  test.each([0, 1, 2, 3, 4, 5, 6])('keys without a meaning change nothing in MODE 1 %i', (mode) => {
    const data = mode === 0 ? '5 DATA' : '5(x,y)1 DATA';
    const situations = [
      `[Stat ${mode}|0.]`, '7+[7+_|0.]', '7+8[7+_|8.]', '7+8=[7+8=|15.]', 'RCL n[n=|0.]', '1÷0=[Error 2|]',
      'SETUP[_FSE TAB|0   1]', `${data}[DATA SET=|1.]`, `${data} ▼[X1=|5.]`,
    ];
    for (const situation of situations) {
      for (const key of ['▶BIN', '▶PEN', '▶OCT', '▶HEX', '▶DEC', ...(mode === 0 ? ["x'", "y'"] : [])]) {
        const start = `MODE 1 ${mode} ${situation}`;
        const [expected, calculator] = [createCalculator(), createCalculator()];
        check(expected, 'Own choice', start);
        check(calculator, 'Own choice: number bases', `${start} ${key}${lastDisplay(situation)}`);
        expect(calculator.display, `${key} after ${start}`).toEqual(expected.display);
      }
    }
  });

  /** M Error 4; own choice: length. y' counts as two characters. The parabola is y = −1 + 4x − x². */
  test("y' counts as two characters", () => {
    const calculator = createCalculator();
    check(calculator, 'Preparation', 'MODE 1 2 1(x,y)2 DATA 2(x,y)3 DATA 3(x,y)2 DATA ON/C 1+0[0.] ◀▶');
    for (let i = 3; i < 141; i++) {
      calculator.press('Digit0');
    }

    check(calculator, 'Own choice: length', "y'[Error 4|] ◀ DEL y'[1+0000000000→|2.]");
  });

  /** The clicks of the C# tests of the plugin. */
  test('the example of the guide, and two values x\'', () => {
    check(
      createCalculator(), 'M [14]; lines and signs: G p. 29 and 30; sums: mathematics',
      'MODE 1 0[Stat 0|0.]{DEG STAT} 30 DATA[DATA SET=|1.] 40(x,y)2[40,_|2.] DATA[DATA SET=|2.] 50 DATA[DATA SET=|3.]'
        + ' ▼▼▼[X2=|40.]{DEG ▲ ▼ STAT} 45(x,y)3 DATA[X2=|45.]{DEG ▲ ▼ STAT} ▼[N2=|3.]{DEG ▲ ▼ STAT}'
        + ' ▼ 60 DATA[X3=|60.]{DEG ▲ ▼ STAT} ON/C RCL Σx[Σx=|225.] RCL n[n=|5.] RCL x̄[x̄=|45.]');
    check(
      createCalculator(), 'Mathematics: y = x²; upper line: own choice',
      "MODE 1 2 0(x,y)0 DATA 1(x,y)1 DATA 2(x,y)4 DATA 3 y'[3y'|9.] 4 x'[4x'|2.] ←,→[4x'|-2.]");
  });
});
