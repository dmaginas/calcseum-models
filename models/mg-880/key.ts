/** The 23 keys of the MG-880, with the names of the shared test cases. `GAME` is the blue key MELODY / GAME. */
export const mg880Keys = [
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '+', '-', '×', '÷', '%', '=', 'MR', 'M-', 'M+', 'GAME', 'C', 'AC',
] as const;

/** In the game, `.` is AIM and `+` is FIRE. */
export type Mg880Key = (typeof mg880Keys)[number];
