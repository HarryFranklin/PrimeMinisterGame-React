/**
 * Utility conversion: maps a raw 0-10 Life Satisfaction score onto a 0-1
 * utility value, using the diminishing-marginal-utility curves described in
 * the wiki (see /wiki/mathematics-of-utility, /wiki/personal-utility,
 * /wiki/societal-utility).
 *
 * Two curves are provided:
 *  - Personal Utility: how a person weighs a change in their own LS.
 *  - Societal Utility: how a change in someone's LS should be weighed when
 *    evaluating a policy's effect on society (more front-loaded — it
 *    penalises low scores more heavily, reflecting inequality aversion).
 *
 * Both tables are only defined for whole-number LS scores from 2 to 10.
 * Scores below 2 are treated as 0 utility (no meaningful cushion left to
 * diminish from); scores are linearly interpolated between whole numbers.
 */

// Same values as the game's reference curves (WelfareMetrics.ts): the SD-weighted average of
// the game's 261 respondents' curves (supervisor's recipe, 9 Dec 2026). Keep the two in step.
export const PERSONAL_UTILITY_TABLE: Readonly<Record<number, number>> = {
  2: 0.0,
  3: 0.276898,
  4: 0.553797,
  5: 0.66784,
  6: 0.781884,
  7: 0.846002,
  8: 0.91012,
  9: 0.95506,
  10: 1.0,
};

export const SOCIETAL_UTILITY_TABLE: Readonly<Record<number, number>> = {
  2: 0.0,
  3: 0.349724,
  4: 0.699447,
  5: 0.783243,
  6: 0.867038,
  7: 0.905913,
  8: 0.944787,
  9: 0.972394,
  10: 1.0,
};

/** Linearly interpolates a raw LS score against a whole-number utility table. */
function lookupUtility(table: Readonly<Record<number, number>>, lifeSatisfaction: number): number {
  if (lifeSatisfaction <= 2) return 0;
  if (lifeSatisfaction >= 10) return 1;

  const lower = Math.floor(lifeSatisfaction);
  const upper = Math.ceil(lifeSatisfaction);

  if (lower === upper) return table[lower];

  const lowerValue = table[lower];
  const upperValue = table[upper];
  const t = lifeSatisfaction - lower;

  return lowerValue + (upperValue - lowerValue) * t;
}

/** Converts a raw 0-10 Life Satisfaction score into Personal Utility (0-1). */
export function personalUtility(lifeSatisfaction: number): number {
  return lookupUtility(PERSONAL_UTILITY_TABLE, lifeSatisfaction);
}

/** Converts a raw 0-10 Life Satisfaction score into Societal Utility (0-1). */
export function societalUtility(lifeSatisfaction: number): number {
  return lookupUtility(SOCIETAL_UTILITY_TABLE, lifeSatisfaction);
}

/** Societal Utility measured by asking directly (Layard & Oparina, 2026).
 * Built from their mean step values (Appendix F, Table 11) for 2→3 … 9→10,
 * added up and rescaled so 2 = 0 and 10 = 1. Means are used to match the
 * gamble-based tables above, which are averages. Societal only: the direct
 * method did not measure Personal Utility. */
const DIRECT_STEP_VALUES = [100, 76, 74, 70, 65, 58, 51, 46];

export const DIRECT_SOCIETAL_UTILITY_TABLE: Readonly<Record<number, number>> = (() => {
  const total = DIRECT_STEP_VALUES.reduce((a, b) => a + b, 0);
  const table: Record<number, number> = { 2: 0 };
  let running = 0;
  DIRECT_STEP_VALUES.forEach((v, i) => {
    running += v;
    table[3 + i] = running / total;
  });
  return table;
})();

/** Converts a raw 0-10 Life Satisfaction score into direct-asking Societal Utility (0-1). */
export function directSocietalUtility(lifeSatisfaction: number): number {
  return lookupUtility(DIRECT_SOCIETAL_UTILITY_TABLE, lifeSatisfaction);
}