import type { Hp35Key } from './key';

/** The codes of the keys, in octal (hp35-processor.md, Keys). */
export const keyCodes: Readonly<Record<Hp35Key, number>> = {
  'x^y': 0o06, 'log': 0o04, 'ln': 0o03, 'e^x': 0o02, 'CLR': 0o00,
  '√x': 0o56, 'arc': 0o54, 'sin': 0o53, 'cos': 0o52, 'tan': 0o50,
  '1/x': 0o16, 'x⇄y': 0o14, 'R↓': 0o13, 'STO': 0o12, 'RCL': 0o10,
  '↑': 0o76, 'CHS': 0o73, 'EEX': 0o72, 'CLx': 0o70,
  '−': 0o66, '7': 0o64, '8': 0o63, '9': 0o62,
  '+': 0o26, '4': 0o24, '5': 0o23, '6': 0o22,
  '×': 0o36, '1': 0o34, '2': 0o33, '3': 0o32,
  '÷': 0o46, '0': 0o44, '.': 0o43, 'π': 0o42,
};
