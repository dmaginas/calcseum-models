import { KeyInterruptState, type SaturnProcessor } from '../../shared/saturn/index.ts';
import { StateError, type StateReader } from './state-reader';
import type { StateWriter } from './state-writer';

/** The numbers of the C# enumeration. */
const keyInterruptStates = [KeyInterruptState.Waiting, KeyInterruptState.Requested, KeyInterruptState.Served];

/**
 * Keeps the state of the processor, as ProcessorState.cs of Calcseum. Its time is left out, because only differences of
 * it count.
 */
export function saveProcessor(processor: SaturnProcessor, writer: StateWriter): void {
  writer.uint64(processor.a);
  writer.uint64(processor.b);
  writer.uint64(processor.c);
  writer.uint64(processor.d);
  for (let i = 0; i < processor.r.length; i++) {
    writer.uint64(processor.r[i]!);
  }

  writer.int32(processor.d0);
  writer.int32(processor.d1);
  writer.int32(processor.pc);
  writer.int32(processor.p);
  writer.int32(processor.st);
  writer.int32(processor.hst);
  writer.boolean(processor.carry);
  writer.boolean(processor.isDecimal);
  writer.int32(processor.out);
  for (const address of processor.returnStack) {
    writer.int32(address);
  }

  writer.boolean(processor.isAsleep);
  writer.boolean(processor.isInInterrupt);
  writer.boolean(processor.areKeyInterruptsOn);
  writer.int32(keyInterruptStates.indexOf(processor.keyInterruptState));
  writer.boolean(processor.wasNintActive);
  writer.boolean(processor.wasOnActive);
}

export function loadProcessor(processor: SaturnProcessor, reader: StateReader): void {
  processor.a = reader.uint64();
  processor.b = reader.uint64();
  processor.c = reader.uint64();
  processor.d = reader.uint64();
  for (let i = 0; i < processor.r.length; i++) {
    processor.r[i] = reader.uint64();
  }

  processor.d0 = reader.int32();
  processor.d1 = reader.int32();
  processor.pc = reader.int32();
  processor.p = reader.int32();
  processor.st = reader.int32();
  processor.hst = reader.int32();
  processor.carry = reader.boolean();
  processor.isDecimal = reader.boolean();
  processor.out = reader.int32();
  processor.returnStack = processor.returnStack.map(() => reader.int32());
  processor.isAsleep = reader.boolean();
  processor.isInInterrupt = reader.boolean();
  processor.areKeyInterruptsOn = reader.boolean();
  const keyInterruptState = keyInterruptStates[reader.int32()];
  if (keyInterruptState === undefined) {
    throw new StateError('The state of the key interrupt is not known.');
  }

  processor.keyInterruptState = keyInterruptState;
  processor.wasNintActive = reader.boolean();
  processor.wasOnActive = reader.boolean();
}
