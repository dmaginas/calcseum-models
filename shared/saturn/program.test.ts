import { expect, test } from 'vitest';
import { SaturnProcessor } from './processor.ts';
import { TestBus, toHex } from './test-bus.ts';

/**
 * REQ-02: an own program that runs as a whole, as ProgramTests.cs of Calcseum. Sources: hp48gx-processor.md, sections
 * Opcode map and Decimal mode for the effect, the column GX for the time.
 */
test('REQ-02: the program adds the numbers from 1 to 100', () => {
  const program = [
    '05', //      00000 SETDEC
    'D0', //      00002 A=0 A        the sum
    '3400100', // 00004 LC(5) 00100
    'D5', //      0000B B=C A        the last number
    'D2', //      0000D C=0 A        the number
    'E6', //      0000F C=C+1 A
    'CA', //      00011 A=A+C A
    '8A59F', //   00013 ?B#C A, GOYES 0000F: 00016 - 7
  ];
  const end = 0x18;
  const maxSteps = 1000;

  // By the column GX: 97 before the loop, then 100 times 19 + 19 + 37 (the test starts at an odd address), and 19 for
  // each of the 99 jumps.
  const expectedTime = 97 + 100 * (19 + 19 + 37) + 99 * 19;
  const bus = new TestBus();
  bus.load(0, program.join(''));
  const processor = new SaturnProcessor(bus);
  const timeBefore = processor.time;

  for (let i = 0; i < maxSteps && processor.pc !== end; i++) {
    processor.step();
  }

  expect(processor.pc).toBe(end);
  expect(toHex(processor.a, 16)).toBe('0000000000005050');
  expect(toHex(processor.c, 16)).toBe('0000000000000100');
  expect(processor.time - timeBefore).toBe(expectedTime);
});
