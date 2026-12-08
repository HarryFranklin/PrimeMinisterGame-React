import { ElectionCycle } from './types';

/**
 * What the morning paper's back page asked for: "Start term n" (that term) or,
 * after the last term, "Finish" ('final'). The game then goes straight there
 * (useGameEngine.resolveAcademicDebrief), without showing the level select in
 * between. Kept in memory only (a reload just shows the level select as normal).
 *
 * Dec 2026: peekPendingStart doesn't clear it, so React's development double
 * run of effects can't use it up; takePendingStart clears it when it is acted on.
 */
export type PendingStart = ElectionCycle | 'final';
let pending: PendingStart | null = null;

export function setPendingStart(next: PendingStart | null) {
  pending = next;
}

/** The pending request, without clearing it. */
export function peekPendingStart(): PendingStart | null {
  return pending;
}

/** Returns the pending request (once) and clears it. */
export function takePendingStart(): PendingStart | null {
  const c = pending;
  pending = null;
  return c;
}
