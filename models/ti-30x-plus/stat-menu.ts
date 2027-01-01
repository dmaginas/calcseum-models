import type { MenuTab } from './data-menu';
import { DistributionSetup } from './distribution-setup';
import { lazy } from './lazy';
import { Regression } from './regression';

/**
 * The menu of 2nd [stat-reg/distr] with its two tabs (sections Statistics and Distributions). The items of DISTR are those
 * of `distributionKinds`.
 */

export const statisticsTab = 0;

/** The items of STAT-REG, counted from 0. */
export const values = 0;
export const oneVariable = 1;
export const twoVariables = 2;

/** From here on, the items are those of `Regression.all()`. */
export const firstRegression = 3;

export const tabs = lazy<readonly MenuTab[]>(() => [
  {
    title: 'STAT-REG',
    labels: ['StatVars', '1-VAR STATS', '2-VAR STATS', ...Regression.all().map((regression) => regression.label)],
  },
  { title: 'DISTR', labels: DistributionSetup.names() },
]);
