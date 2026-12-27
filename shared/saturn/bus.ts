/** Everything that the processor reaches: memory, devices, and keys. All addresses have 20 bits and count nibbles. */
export interface SaturnBus {
  /** The active lines, flags of `SaturnLines`. The processor reads them once in each step. */
  readonly lines: number;

  /** Reads one nibble. Memory without a device reads as 0. */
  read(address: number): number;

  /** Reads one nibble of an instruction. A device that tells instructions from data needs it; without it, `read` reads. */
  fetch?(address: number): number;

  /** Writes one nibble. A device that cannot be written ignores it. */
  write(address: number, nibble: number): void;

  /** CONFIG: the next device without a configuration takes this value. */
  configure(address: number): void;

  /** UNCNFG: the device at this address loses its configuration. */
  unconfigure(address: number): void;

  /** C=ID: the identity of the next device without a configuration, or 0. */
  identify(): number;

  /** RESET: all devices lose their configuration and reset themselves. */
  reset(): void;

  /** SREQ?: the answers of the devices, combined by OR. */
  requestService(): number;

  /** IN for this OUT: bits 0 to 8 are the key lines, bit 15 is ON. The processor also calls it once in each step. */
  readInput(output: number): number;

  /** OUT has this value now, after OUT=C and OUT=CS. */
  setOutput(output: number): void;

  /** Whether a hardware register is at this address. It changes only the time of a transfer, and only its first address counts. */
  isRegisterMemory(address: number): boolean;
}
