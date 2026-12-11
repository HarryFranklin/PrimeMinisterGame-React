import { Respondent, ElectionCycle } from './types';

/**
 * The reference curves (0 at LS 2, 1 at LS 10): the SD-weighted average of the game's 261
 * respondents' curves (supervisor's recipe, 9 Dec 2026). Each curve, rescaled between its own
 * LS 2 and LS 10 values (flat curves left out), is weighted by 1 / its standard deviation
 * across LS 2–10, that SD weighted by the UK share at each LS (ONS Table 3, YE March 2023;
 * LS 3, 5, 7, 9 split half to each neighbour, LS 0–1 counted as 2). Known at LS 2, 4, 6, 8,
 * 10; odd scores lie on straight lines between them. Notebook:
 * utility_curve_weighting_step_by_step.ipynb. Used for the scale (38% / 29%), the worth
 * ratios, the reveal screens, the press conference's towns and flat curves' fallback.
 * (Earlier values, of unrecorded origin, were within 0.05 (PU) and 0.17 (SU) of these.)
 */
export const UNIVERSAL_PERSONAL_UTILITY: Record<number, number> = {
  2: 0.0, 3: 0.276898, 4: 0.553797, 5: 0.66784, 6: 0.781884, 7: 0.846002, 8: 0.91012, 9: 0.95506, 10: 1.0
};

export const UNIVERSAL_SOCIETAL_UTILITY: Record<number, number> = {
  2: 0.0, 3: 0.349724, 4: 0.699447, 5: 0.783243, 6: 0.867038, 7: 0.905913, 8: 0.944787, 9: 0.972394, 10: 1.0
};

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/*
 * How Levels 3 and 4 are scored (from 9 Dec 2026): every citizen's LS through the SD-weighted
 * average curve of its type (the reference curves above), averaged over citizens. See
 * getCycleUtility. Before: per-person curves (Level 4) and the unweighted average (Level 3).
 */

export class WelfareMetrics {
  
  static getUtility(lsScore: number, type: 'personal' | 'societal'): number {
    const score = Math.max(2.0, Math.min(10.0, lsScore));
    const lowerIndex = Math.floor(score);
    const upperIndex = Math.ceil(score);
    const t = score - lowerIndex;

    const table = type === 'personal' ? UNIVERSAL_PERSONAL_UTILITY : UNIVERSAL_SOCIETAL_UTILITY;

    if (lowerIndex === upperIndex) return table[lowerIndex] * 10;
    return lerp(table[lowerIndex], table[upperIndex], t) * 10;
  }

  // Backward compatibility stub: Returns null so old hooks don't crash
  static getPopulationCurveMultipliers(populationLS: number[]): null {
    return null;
  }

  /** Anchor LS points the per-person PU/SU curves are sampled at in the
   * source JSON: [U_Death, U_2, U_4, U_6, U_8, U_10]. */
  private static readonly CURVE_ANCHORS = [0, 2, 4, 6, 8, 10];

  /** Interpolates ONE respondent's own PU or SU curve at a given LS score,
   * on the game's 0-10 points scale with LS 2 = 0 and LS 10 = 10 (the same
   * scale as the reveal and the utility intro). The source curves are
   * anchored on death = 0, which squashed LS 2-10 into the top quarter of
   * the scale and made Level 3 barely reward lifting the worst-off; the game
   * never includes death, so each curve is rescaled between its own LS 2 and
   * LS 10 values. Missing, flat or inverted curves fall back to the
   * universal reference curve of the same type. */
  static getUtilityForPerson(lsScore: number, curve?: number[], fallback: 'personal' | 'societal' = 'personal'): number {
    const anchors = WelfareMetrics.CURVE_ANCHORS;
    if (!curve || curve.length !== anchors.length) return this.getUtility(lsScore, fallback);

    const u2 = curve[1];
    const u10 = curve[anchors.length - 1];
    if (!(u10 - u2 > 1e-6)) return this.getUtility(lsScore, fallback);

    const score = Math.max(2, Math.min(anchors[anchors.length - 1], lsScore));

    let i = 1;
    while (i < anchors.length - 2 && score > anchors[i + 1]) i++;

    const lower = anchors[i];
    const upper = anchors[i + 1];
    const t = upper === lower ? 0 : (score - lower) / (upper - lower);

    return ((lerp(curve[i], curve[i + 1], t) - u2) / (u10 - u2)) * 10;
  }

  /** Average utility a population's LS values would score when run through
   * ONE respondent's own curve (used for the "empathy citizen" comparison -
   * how would this specific person rate everyone else's welfare). */
  static evaluateDistribution(populationLS: number[], curve?: number[]): number {
    let totalUtility = 0;
    for (let i = 0; i < populationLS.length; i++) {
      totalUtility += this.getUtilityForPerson(populationLS[i], curve, 'societal');
    }
    return populationLS.length > 0 ? totalUtility / populationLS.length : 0;
  }

  static getCycleUtility(
    respondent: Respondent, 
    cycle: ElectionCycle, 
    populationLength: number, 
    allLS: number[], 
    multipliers?: any // Kept for backwards compatibility
  ): number {
    const flooredLS = Math.max(2.0, respondent.currentLS);

    if (cycle === ElectionCycle.Benthamite || cycle === ElectionCycle.Rawlsian) {
      return flooredLS;
    } else if (cycle === ElectionCycle.PersonalUtility) {
      // 9 Dec 2026 (supervisor): Levels 3 and 4 are scored with the SD-weighted average curves
      // (the reference curves above), the same curves the scale's 38% / 29% describe. Was: each
      // citizen's own PU curve (Level 4) and each citizen judging everyone with their own SU
      // curve (Level 3, the same as the unweighted average curve). The per-person functions
      // below are kept for reference but no longer score anything.
      return WelfareMetrics.getUtility(flooredLS, 'personal');
    } else if (cycle === ElectionCycle.SocietalUtility) {
      return WelfareMetrics.getUtility(flooredLS, 'societal');
    }
    return flooredLS;
  }

  // Caches the bucket map keyed by the allLS array reference. Within one
  // scoring pass (MetricsEngine.getMetricScore, getColumnStats, etc.) the
  // SAME allLS array is passed in for every citizen - previously we rebuilt
  // the bucket map from scratch on every single call, which turned an O(N)
  // scoring pass into O(N^2) and was the source of the multi-second
  // stutter on "Initialise Study" (DifficultyEngine's calibration calls
  // this tens of thousands of times). Building it once per array and
  // reusing it fixes that. WeakMap means the cache entry is GC'd as soon
  // as the allLS array itself goes out of scope, so nothing leaks.
  private static bucketCache = new WeakMap<number[], Map<number, number>>();

  private static getLSBuckets(allLS: number[]): Map<number, number> {
    let buckets = WelfareMetrics.bucketCache.get(allLS);
    if (buckets) return buckets;

    // Bucket to 0.1 resolution so this is O(buckets) not O(population) per
    // citizen - it otherwise costs population² inside MAO search and
    // DifficultyEngine's random-walk calibration.
    buckets = new Map<number, number>();
    for (const ls of allLS) {
      const key = Math.round(Math.max(2.0, ls) * 10) / 10;
      buckets.set(key, (buckets.get(key) ?? 0) + 1);
    }
    WelfareMetrics.bucketCache.set(allLS, buckets);
    return buckets;
  }

  static getSocietalUtility(respondent: Respondent, allLS: number[]): number {
    if (allLS.length === 0) return 0;

    const buckets = WelfareMetrics.getLSBuckets(allLS);

    let total = 0;
    for (const [ls, count] of buckets) {
      total += this.getUtilityForPerson(ls, respondent.societalUtilities, 'societal') * count;
    }
    return total / allLS.length;
  }

  static getColumnStats(
    col: number,
    population: Respondent[],
    cycle: ElectionCycle,
    allLS: number[],
    multipliers?: any // Kept for backwards compatibility
  ): { count: number; avgUtility: number; totalYield: number } {
    const citizens = population.filter(
      r => Math.min(10, Math.max(0, Math.round(r.currentLS))) === col
    );
    const count = citizens.length;
    if (count === 0) return { count: 0, avgUtility: 0, totalYield: 0 };

    const totalYield = citizens.reduce(
      (sum, r) => sum + WelfareMetrics.getCycleUtility(r, cycle, population.length, allLS),
      0
    );

    return { count, avgUtility: totalYield / count, totalYield };
  }

  static calculateInequalityIndex(population: Respondent[]): number {
    if (population.length === 0) return 0;
    const mean = population.reduce((sum, r) => sum + r.currentLS, 0) / population.length;
    const squaredDiffs = population.map(r => Math.pow(r.currentLS - mean, 2));
    const variance = squaredDiffs.reduce((sum, diff) => sum + diff, 0) / population.length;
    return Math.sqrt(variance);
  }

  static calculateSocietalFloor(population: Respondent[]): number {
    if (population.length === 0) return 0;
    return Math.min(...population.map(r => r.currentLS));
  }

  static calculateApprovalRating(currentScore: number, cycleMAO: number, scalar: number): number {
    if (cycleMAO <= 0) return 0;
    const threshold = cycleMAO * scalar;
    let approvalRating = 0;
    if (currentScore >= threshold) {
      const range = cycleMAO - threshold;
      const progress = range <= 0 ? 1 : (currentScore - threshold) / range;
      approvalRating = 51 + (progress * 49);
    } else {
      const progress = Math.max(0, currentScore) / threshold;
      approvalRating = progress * 51;
    }
    const finalRating = Math.max(0, Math.min(100, approvalRating));
    return Math.round(finalRating * 10) / 10;
  }
}