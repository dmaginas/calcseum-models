/**
 * The Saturn processor, core 1LT8, for any model that needs it. It has no memory map, no display, no
 * keys, and no clock: the bus of the model answers, and the model calls each step.
 */
export type { SaturnBus } from './bus.ts';
export { KeyInterruptState, SaturnLines } from './lines.ts';
export { SaturnProcessor, type ScratchRegisters } from './processor.ts';
