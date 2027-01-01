import type { MenuTab } from './data-menu';
import { lazy } from './lazy';
import { Rational } from './rational';
import { Value } from './value';

/** The 20 constants with their menu (section Constants of ti30x-behaviour.md). */

/** A physical constant of 2nd [constants]. */
export interface Constant {
  /** What stands in the menu and in the entry. */
  readonly sign: string;
  readonly name: string;
  readonly unit: string;

  /** A decimal number with all the digits of the guidebook (own choice Value of a constant). */
  readonly value: Value;
}

const create = (sign: string, name: string, unit: string, value: string): Constant =>
  ({ sign, name, unit, value: Value.decimal(Rational.parse(value)) });

/** In the order of the menu. */
export const all = lazy((): readonly Constant[] => [
  create('c', 'Speed Light', 'm/s', '299792458'),
  create('g', 'GravityAccel', 'm/s²', '9.80665'),
  create('h', 'Planck Const', 'J s', '6.626070040E-34'),
  create('NA', 'Avogadro Num', '1/mol', '6.022140857E23'),
  create('R', 'Gas Constant', 'J/(mol K)', '8.3144598'),
  create('me', 'ElectronMass', 'kg', '9.10938356E-31'),
  create('mp', 'Proton Mass', 'kg', '1.672621898E-27'),
  create('mn', 'Neutron Mass', 'kg', '1.674927471E-27'),
  create('mµ', 'Muon Mass', 'kg', '1.883531594E-28'),
  create('G', 'Gravitation', 'm³/(kg s²)', '6.67408E-11'),
  create('F', 'Faraday', 'C/mol', '96485.33289'),
  create('a0', 'Bohr Radius', 'm', '5.2917721067E-11'),
  create('re', 'Electron Rad', 'm', '2.8179403227E-15'),
  create('k', 'Boltzmann', 'J/K', '1.38064852E-23'),
  create('e', 'Elem Charge', 'C', '1.6021766208E-19'),
  create('u', 'Atomic Mass', 'kg', '1.66053904E-27'),
  create('atm', 'Atmosphere', 'Pa', '101325'),
  create('ε0', 'Permittivity', 'F/m', '8.85418781762E-12'),
  create('µ0', 'Permeability', 'N/A²', '1.256637061436E-6'),
  create('Cc', 'Coulomb', 'm/F', '8.987551787368E9'),
]);

/** The tabs of the menu: the same constants with their names and with their units (p. 55). */
export const tabs = lazy((): readonly MenuTab[] => [
  { title: 'NAMES', labels: all().map((constant) => constant.name) },
  { title: 'UNITS', labels: all().map((constant) => constant.unit) },
]);

/** The signs, which the menu shows before the labels of both tabs. */
export const signs = lazy((): readonly string[] => all().map((constant) => constant.sign));

const bySign = lazy(() => new Map(all().map((constant) => [constant.sign, constant])));

export function of(sign: string): Constant {
  const found = bySign().get(sign);
  if (found === undefined) {
    throw new RangeError(`There is no constant ${sign}`);
  }

  return found;
}
