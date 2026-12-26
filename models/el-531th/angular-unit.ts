/** The angular units in the order in which the key DRG changes them. */
export const angularUnits = ['Deg', 'Rad', 'Grad'] as const;

export type AngularUnit = (typeof angularUnits)[number];

/** The unit after this one, as DRG and DRG▶ change it. */
export const nextAngularUnit = (unit: AngularUnit): AngularUnit =>
  angularUnits[(angularUnits.indexOf(unit) + 1) % angularUnits.length]!;
