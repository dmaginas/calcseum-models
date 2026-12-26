import type { Box } from './drawing';
import type { Mg880Key } from './key';

/** A key in the drawing (mg880-look.md, Keys). */
export interface KeyPlace {
  key: Mg880Key;

  /** The frame around the cap; all of it takes a press. */
  frame: Box;
}

const width = 96;

/** The centres of the columns from left to right. */
export const columns = [98, 219, 340, 461, 582] as const;

/** The keys from top to bottom, each row from left to right (mg880-behaviour.md, Keys and switch). */
export const keyPlaces: readonly KeyPlace[] = [
  // The first two places of this row belong to the switch, see ModeSwitch.svelte.
  ...createRow(609.5, 65, [undefined, undefined, 'MR', 'M-', 'M+']),
  ...createRow(720.5, 75, ['GAME', '7', '8', '9', '÷']),
  ...createRow(831.5, 75, ['%', '4', '5', '6', '×']),
  ...createRow(942.5, 75, ['C', '1', '2', '3', '-']),
  ...createRow(1053, 75, ['AC', '0', '.', '=', '+']),
];

function createRow(y: number, height: number, keys: (Mg880Key | undefined)[]): KeyPlace[] {
  return keys.flatMap((key, i) =>
    key ? [{ key, frame: { x: columns[i]! - width / 2, y: y - height / 2, width, height } }] : []);
}
