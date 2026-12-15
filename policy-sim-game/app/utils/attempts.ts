/**
 * Attempts at a term. Each term can be played once more (win or lose); the
 * better attempt, the one with higher final approval, is the one that counts
 * (the level select, the final debrief and the export use it).
 *
 * Dec 2026: the term points score (approval x 100 plus bonuses) was removed. It
 * felt bolted on, and approval already says how a term went.
 */
import type { CompletedRun } from './types';

/** Attempts allowed per term: the first, plus one optional retry. */
export const MAX_ATTEMPTS = 2;

/** Of a term's two attempts, the one that counts: higher final approval (a tie goes to the later one). */
export const betterRun = (first: CompletedRun | undefined, latest: CompletedRun): CompletedRun =>
  first && first.approvalRating > latest.approvalRating ? first : latest;
