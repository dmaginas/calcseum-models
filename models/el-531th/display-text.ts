import { type DisplaySign, DisplaySigns, type El531thDisplay } from './display';

/** The names of the signs, from left to right in the LCD, then the arrows; b, P, o, and H as the name of their base. */
const signNames: [DisplaySign, string][] = [
  ['SecondFunction', '2ndF'], ['Hyperbolic', 'HYP'], ['Alpha', 'ALPHA'], ['Fix', 'FIX'], ['Sci', 'SCI'], ['Eng', 'ENG'],
  ['Deg', 'DEG'], ['Rad', 'RAD'], ['Grad', 'GRAD'], ['Statistics', 'STAT'], ['Memory', 'M'], ['MoreLeft', '←'],
  ['MoreRight', '→'], ['MoreAbove', '▲'], ['MoreBelow', '▼'], ['Binary', 'BIN'], ['Pental', 'PEN'], ['Octal', 'OCT'],
  ['Hexadecimal', 'HEX'],
];

/**
 * The display as a text for screen readers and tests: the lit signs, the upper line, and the lower line, separated by
 * ` | `. The upper line stands as it is, with its spaces at the end removed; the lower line without the spaces before
 * it, with the exponent after `×10^`. At the start: `DEG |  | 0.`; the number 1.6 with the exponent 19 and the memory M:
 * `DEG M | 0.32÷ | 1.6 ×10^19`.
 */
export function describeDisplay({ signs, equation, number, exponent }: El531thDisplay): string {
  const names = signNames.filter(([sign]) => (signs & DisplaySigns[sign]) !== 0).map(([, name]) => name);
  const lower = number.trim() + (exponent === '' ? '' : ` ×10^${exponent}`);
  return [names.join(' '), equation.trimEnd(), lower].join(' | ');
}
