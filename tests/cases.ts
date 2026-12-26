/**
 * Keys and the display after the last of them, for both examples. The examples are invented calculators, so the cases
 * need no source: they follow from arithmetic and from the rules in docs/guide.md, section "The example".
 */
export const cases: [keys: string, display: string][] = [
  ['', '0'],
  ['12+3=', '15'],
  ['12-3=', '9'],
  ['12*3=', '36'],
  ['12/3=', '4'],
  ['1+2*3=', '9'],
  ['1+2+', '3'],
  ['1.5+.5=', '2'],
  ['1..5', '1.5'],
  ['007', '7'],
  ['3-5=', '-2'],
  ['2/3=', '0.66666667'],
  ['.1+.2=', '0.3'],
  ['5+=', '5'],
  ['5+-3=', '2'],
  ['5=3+1=', '4'],
  ['5=+1=', '6'],
  ['0-.000000001=', '0'],
  ['12345678901', '1234567890'],
  ['1234567890/7=', '176366841.4'],
  ['9999999999+.4=', '9999999999'],
  ['9999999999+.5=', 'Error'],
  ['9999999999+1=', 'Error'],
  ['1/0=', 'Error'],
  ['0/0=', 'Error'],
  ['1/0=7+', 'Error'],
  ['1/0=C', '0'],
  ['1/0=C12+3=', '15'],
];
