// ============================================================================
// Inequality as a word (Dec 2026): both arms say "Low", "High" etc. instead of
// a range of scores (game: newspaper page 2, final debrief; wiki: worked examples). Measured as the standard deviation
// of life satisfaction, the same "spread" the post-test's chart questions use
// (study-kit scoring.mjs). Bands set so the starting country is "Medium"
// (SD 1.66), a Maximise term usually ends "High" or "Very high" and a Full
// Safety Net term "Low" or "Very low".
// ============================================================================

export type InequalityWord = 'Very low' | 'Low' | 'Medium' | 'High' | 'Very high';

/** Standard deviation of a set of life satisfaction scores. */
export function lsSpread(values: number[]): number {
  if (values.length === 0) return 0;
  const mean = values.reduce((t, v) => t + v, 0) / values.length;
  return Math.sqrt(values.reduce((t, v) => t + (v - mean) ** 2, 0) / values.length);
}

/** The word for a spread (standard deviation). */
export function inequalityWord(sd: number): InequalityWord {
  if (sd < 0.9) return 'Very low';
  if (sd < 1.3) return 'Low';
  if (sd < 1.75) return 'Medium';
  if (sd < 2.2) return 'High';
  return 'Very high';
}

/** A change smaller than this is shown as no change. */
export const SPREAD_EPS = 0.05;

/** Spread (standard deviation) from counts of people at each LS 0–10. */
export function spreadOfCounts(counts: number[]): number {
  return lsSpread(counts.flatMap((n, ls) => Array<number>(n).fill(ls)));
}
