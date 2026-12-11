import { WORTH_RATIO } from './measures';

/** A utility curve: value at each whole score from 2 to 10 (the game's and the wiki's tables). */
export type UtilityCurve = Readonly<Record<number, number>>;

/** What a +1 is worth from each score 0–10 on this curve. Scores below 2 count as 2 (the
 *  curves start there, as the scoring does); 10 has no +1, so 0. */
export function plusOneWorth(curve: UtilityCurve): number[] {
  return Array.from({ length: 11 }, (_, ls) => {
    if (ls >= 10) return 0;
    const from = Math.max(2, ls);
    return curve[from + 1] - curve[from];
  });
}

/** Each +1 as a multiple of a rise from 8 to 9: "12½×", "3×", "1.4×", "1×" ('' at 10).
 *  Rises from below 4 use WORTH_RATIO, so the labels match the memo and wiki text word for word
 *  (2→3 and 3→4 are equal: odd scores are midpoints on the curves). Game and wiki both use this. */
export function worthLabels(curve: UtilityCurve, of: 'others' | 'own'): string[] {
  const v = plusOneWorth(curve);
  const base = v[8];
  return v.map((x, ls) => {
    if (ls >= 10 || x <= 0 || base <= 0) return '';
    if (Math.max(2, ls) < 4) return `${WORTH_RATIO[of]}×`;
    const r = x / base;
    return `${r >= 5 ? Math.round(r) : Math.round(r * 10) / 10}×`;
  });
}

/** One line saying what the labels are measured against. */
export const WORTH_STRIP_COPY = {
  title: 'What a +1 is worth',
  base: '1× = a rise from 8 to 9',
};