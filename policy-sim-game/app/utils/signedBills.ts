import { CompletedRun, ElectionCycle, Respondent } from './types';
import { MetricsEngine } from './MetricsEngine';
import { PolicyEngine } from './PolicyEngine';
import { availablePolicies } from '../data/policies';

/** The four measures, in game order. */
export const MEASURE_CYCLES = [ElectionCycle.Benthamite, ElectionCycle.Rawlsian, ElectionCycle.SocietalUtility, ElectionCycle.PersonalUtility];

/** A change smaller than this (half a point in the second decimal) counts as "barely moved". */
export const VERDICT_EPS = 0.005;
export type Verdict = 'up' | 'down' | 'flat';
export const verdictOf = (d: number): Verdict => (d > VERDICT_EPS ? 'up' : d < -VERDICT_EPS ? 'down' : 'flat');

export interface SignedBill { id: string; name: string; d: Record<ElectionCycle, number> }

/**
 * The bills a term signed, each with its effect on every measure at the moment it was signed.
 * The term is replayed from the shared starting country, bill by bill, with the game's own
 * PolicyEngine (deterministic), so this matches what the player saw. Warns in the console if the
 * replay doesn't end at the term's recorded score.
 */
export function replaySignedBills(run: CompletedRun, start: Respondent[]): SignedBill[] {
  const score = (pop: Respondent[], c: ElectionCycle) => MetricsEngine.getMetricScore(pop, c);
  let pop = start;
  const out: SignedBill[] = [];
  for (const h of run.enactedLegislation) {
    const policy = h.enactedPolicyId ? availablePolicies.find((p) => p.id === h.enactedPolicyId) : undefined;
    if (!policy) continue;
    const after = PolicyEngine.applyPolicy(pop, policy);
    out.push({
      id: policy.id,
      name: policy.policyName,
      d: Object.fromEntries(MEASURE_CYCLES.map((c) => [c, score(after, c) - score(pop, c)])) as Record<ElectionCycle, number>,
    });
    pop = after;
  }
  const replayed = score(pop, run.cycle);
  if (out.length && Math.abs(replayed - run.finalScore) > 1e-6) {
    console.warn(`Signed-bills replay: ${ElectionCycle[run.cycle]} ended at ${replayed}, the run recorded ${run.finalScore}`);
  }
  return out;
}