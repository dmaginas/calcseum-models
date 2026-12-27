/** The lines from the devices to the processor. A flag that is set means an active line; they can be combined. */
export const SaturnLines = {
  None: 0,
  /** NINTX: interrupts, sets MP, does not wake the processor. */
  Nint: 1,
  /** NINT2X: interrupts and wakes the processor. */
  Nint2: 2,
  /** NCD: a device wakes the processor, without an interrupt. */
  Wake: 4,
} as const;

/** One flag of {@link SaturnLines}, or several combined by OR. */
export type SaturnLines = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** How far the interrupt of a key is. It lets a key that is held interrupt only once. */
export const KeyInterruptState = {
  /** No key is down, or the program executed RSI. */
  Waiting: 'Waiting',
  /** A key went down, and its interrupt is due as soon as it is allowed. */
  Requested: 'Requested',
  /** The interrupt was taken. The next one needs the release of all keys, or RSI. */
  Served: 'Served',
} as const;

export type KeyInterruptState = (typeof KeyInterruptState)[keyof typeof KeyInterruptState];
