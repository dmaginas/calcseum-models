import { expect, test } from 'vitest';
import { Hp35Rom } from './rom';
import { parseRomFile } from './rom-file';

/** REQ-16: the form of hp35-processor.md, section ROM file. The words are invented; the texts are those of the story. */

/** The words 0, 1, 2 and so on, in the form of the published file. */
const validLines = Array.from({ length: 768 }, (_, i) => `${i.toString(8).padStart(4, '0')}:${i.toString(8)}`);

const parse = (lines: readonly string[], end = '\n') => parseRomFile('hp-35-v2.rom', lines.join(end));

test.each([['LF', '\n'], ['CR LF', '\r\n'], ['CR', '\r']])('the order of the lines decides the place, with %s', (_, end) => {
  const { rom, problem } = parse([...validLines, ''], end);
  expect(problem).toBeUndefined();
  expect([rom?.read(0, 0), rom?.read(0, 255), rom?.read(1, 0), rom?.read(2, 0), rom?.read(2, 255)])
    .toEqual([0, 255, 256, 512, 767]);
});

/** The addresses only have to ascend, for example with a gap between the banks. */
test('empty lines and gaps between addresses are allowed', () => {
  const lines = [...validLines.slice(0, 256), '', ...validLines.slice(256, 767), '02777:1777', '  '];
  const { rom } = parse(lines);
  expect([rom?.read(1, 0), rom?.read(2, 255)]).toEqual([256, 1023]);
});

test.each([
  ['a word above 1777', '0011:2000'],
  ['a digit 8 in the word', '0011:0018'],
  ['a digit 8 in the address', '0018:0011'],
  ['no word', '0011:'],
  ['a negative word', '0011:-1'],
  ['a very long word', '0011:77777777777777777777'],
  ['no colon', '0011 0011'],
  ['two colons', '0011:0011:0011'],
  ['an address that does not ascend', '0010:0011'],
])('an invalid line is named: %s', (_, line) =>
  expect(parse(validLines.with(9, line))).toEqual({ problem: 'hp-35-v2.rom, line 10 is not valid' }));

test('empty lines count for the number of the invalid line', () =>
  expect(parse(['', '', 'x'])).toEqual({ problem: 'hp-35-v2.rom, line 3 is not valid' }));

test('the number of words must be right', () => {
  expect(parse([])).toEqual({ problem: 'hp-35-v2.rom has 0 words instead of 768' });
  expect(parse(validLines.slice(0, 767))).toEqual({ problem: 'hp-35-v2.rom has 767 words instead of 768' });
  expect(parse([...validLines, '1400:0'])).toEqual({ problem: 'hp-35-v2.rom has more than 768 words' });
});

test('a picture is no ROM file', () => {
  const picture = new TextDecoder().decode(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]));
  expect(parseRomFile('photo.png', picture)).toEqual({ problem: 'photo.png, line 1 is not valid' });
});

test('a ROM refuses other words', () => {
  const words = new Array<number>(767).fill(0);
  expect(() => new Hp35Rom(words)).toThrow(RangeError);
  for (const word of [1024, -1, 0.5]) {
    expect(() => new Hp35Rom([...words, word])).toThrow(RangeError);
  }
});
