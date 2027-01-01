import type { Ti30xScreen } from './screen';

/** The signs of the status line, separated by blanks: `2ND FIX DEG`; FULL is the chequered cursor. Empty when it is off. */
export function readSigns(screen: Ti30xScreen): string {
  if (screen.isOff) {
    return '';
  }

  const signs: [isShown: boolean, text: string][] = [
    [screen.second, '2ND'], [screen.fix, 'FIX'], [screen.base === 'Hexadecimal', 'H'], [screen.base === 'Binary', 'B'],
    [screen.base === 'Octal', 'O'], [screen.notation === 'Scientific', 'SCI'], [screen.notation === 'Engineering', 'ENG'],
    [screen.angle === 'Degree', 'DEG'], [screen.angle === 'Radian', 'RAD'], [screen.angle === 'Gradian', 'GRAD'],
    [screen.moreAbove, '▲'], [screen.moreBelow, '▼'], [screen.multiTap, '▸'], [screen.cursorFull, 'FULL'],
    [screen.listMarks, 'L1 L2 L3'],
  ];
  return signs.filter(([isShown]) => isShown).map(([, text]) => text).join(' ');
}

/**
 * The display as text for screen readers and for the browser tests: the signs, and the visible lines in the notation of
 * the shared cases, `DEG | {1/2}+{1/3}|{5/6}; `.
 */
export const describeScreen = (screen: Ti30xScreen): string =>
  (screen.isOff ? 'off' : `${readSigns(screen)} | ${screen.lines.join('; ')}`);
