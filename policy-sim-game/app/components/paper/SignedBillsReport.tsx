import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CompletedRun, ElectionCycle, Respondent } from '../../utils/types';
import { CYCLE_COLORS } from '../../utils/uiHelpers';
import { FRAMEWORK_RULES } from '../../utils/frameworkRules';
import { getPMProfile } from '../../utils/pmProfiles';
import { MetricsEngine } from '../../utils/MetricsEngine';
import { PolicyEngine } from '../../utils/PolicyEngine';
import { availablePolicies } from '../../data/policies';
import { track } from '../../client/telemetry';

// ============================================================================
// Final report, page 2: "The bills you signed" (Dec 2026).
// Every bill the player signed, one row per term. Each tile says whether the bill
// helped the measure that term was judged on; tapping it shows how all four
// measures judged it. A sentence above makes the point for the player: most
// bills that helped their own measure hurt another, and few or none helped all four.
// Each term is replayed from the shared starting country, bill by bill, with the
// game's own PolicyEngine, so every verdict is the bill's effect at the moment it
// was signed. The wiki's match is its last page ("One Country, Four Verdicts").
// Telemetry: final_debrief_bill_opened.
// ============================================================================

const CYCLES = [ElectionCycle.Benthamite, ElectionCycle.Rawlsian, ElectionCycle.SocietalUtility, ElectionCycle.PersonalUtility];
const SANS = { fontFamily: 'var(--font-geist-sans)' } as const;
/** A change smaller than this (half a point in the second decimal) counts as "barely moved". */
const EPS = 0.005;

type Verdict = 'up' | 'down' | 'flat';
const verdict = (d: number): Verdict => (d > EPS ? 'up' : d < -EPS ? 'down' : 'flat');
const ARROW: Record<Verdict, string> = { up: '↑', down: '↓', flat: '→' };
const INK: Record<Verdict, string> = { up: '#047857', down: '#b91c1c', flat: '#57534e' };

interface SignedBill { id: string; name: string; d: Record<ElectionCycle, number> }

const TEXT = {
  kicker: 'Wellbeing Office · final report · page 2',
  title: 'The bills you signed',
  dek: 'Each bill, judged by the measure of its term, and by the other three. Tap a bill to see all four verdicts.',
  term: (n: number) => `Term ${n}`,
  judgedBy: 'Judged by',
  own: { up: 'Helped your measure', down: 'Hurt your measure', flat: 'Barely moved your measure' } as Record<Verdict, string>,
  word: { up: 'helped', down: 'hurt', flat: 'barely moved' } as Record<Verdict, string>,
  others: (up: number, down: number) => `Other measures: ${up} up, ${down} down`,
  allFour: 'Every measure, at the moment you signed it',
  takeaway: 'Which measure you use decides which bills look good.',
};

function summary(bills: SignedBill[][], runs: CompletedRun[]): string[] {
  let total = 0, helpedOwn = 0, helpedOwnHurtOther = 0, helpedAll = 0;
  bills.forEach((row, i) => row.forEach((b) => {
    total++;
    const own = runs[i].cycle;
    if (verdict(b.d[own]) === 'up') {
      helpedOwn++;
      if (CYCLES.some((c) => c !== own && verdict(b.d[c]) === 'down')) helpedOwnHurtOther++;
    }
    if (CYCLES.every((c) => verdict(b.d[c]) === 'up')) helpedAll++;
  }));
  const lines = [`${helpedOwn} of your ${total} bills helped the measure you were judged on that term.`];
  if (helpedOwn > 0) lines.push(`${helpedOwnHurtOther} of those ${helpedOwn} hurt at least one of the other measures.`);
  lines.push(helpedAll === 0 ? 'Not one bill helped all four.' : helpedAll === 1 ? 'Only one bill helped all four.' : `Only ${helpedAll} bills helped all four.`);
  return lines;
}

export default function SignedBillsReport({ runs, baseline, footer }: {
  runs: CompletedRun[];
  /** The country every term started from. */
  baseline: Respondent[];
  /** The page's buttons (back, leave office). */
  footer: React.ReactNode;
}) {
  const [openKey, setOpenKey] = useState<string | null>(null);

  // Replay each term from the starting country: each bill's effect on every measure.
  const bills = useMemo(() => runs.map((run) => {
    const score = (pop: Respondent[], c: ElectionCycle) => MetricsEngine.getMetricScore(pop, c);
    let pop = baseline;
    const out: SignedBill[] = [];
    for (const h of run.enactedLegislation) {
      const policy = h.enactedPolicyId ? availablePolicies.find((p) => p.id === h.enactedPolicyId) : undefined;
      if (!policy) continue;
      const after = PolicyEngine.applyPolicy(pop, policy);
      out.push({ id: policy.id, name: policy.policyName, d: Object.fromEntries(CYCLES.map((c) => [c, score(after, c) - score(pop, c)])) as Record<ElectionCycle, number> });
      pop = after;
    }
    // The replay should end where the term ended; say so in the console if it doesn't.
    const replayed = score(pop, run.cycle);
    if (out.length && Math.abs(replayed - run.finalScore) > 1e-6) {
      console.warn(`Signed-bills replay: ${ElectionCycle[run.cycle]} ended at ${replayed}, the run recorded ${run.finalScore}`);
    }
    return out;
  }), [runs, baseline]);

  const lines = useMemo(() => summary(bills, runs), [bills, runs]);

  const toggle = (key: string, cycle: ElectionCycle, policyId: string) => {
    const open = openKey !== key;
    setOpenKey(open ? key : null);
    track('final_debrief_bill_opened', { cycle: ElectionCycle[cycle], policy_id: policyId, open });
  };

  const name = (c: ElectionCycle) => FRAMEWORK_RULES[c].targetMetricName;

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Masthead */}
      <span className="paper-cap text-stone-500">{TEXT.kicker}</span>
      <h1 className="font-display font-black text-[34px] leading-tight m-0 mt-1">{TEXT.title}</h1>
      <p className="m-0 mt-1 text-[16px] text-stone-700">{TEXT.dek}</p>
      <div className="border-t-2 border-stone-900 mt-3 mb-3" />

      {/* The point, made for the player */}
      <div className="border-2 border-stone-900 px-4 py-2.5 mb-3 text-[16px] leading-snug" style={SANS}>
        {lines.map((l, k) => <span key={k}>{l} </span>)}
        <b className="block mt-1 font-display text-[18px]">{TEXT.takeaway}</b>
      </div>

      {/* One row per term */}
      <div className="flex flex-col gap-2.5 flex-1 min-h-0">
        {runs.map((run, i) => {
          const own = run.cycle;
          const col = CYCLE_COLORS[own];
          const profile = getPMProfile(own);
          return (
            <div key={own} className="grid gap-3 items-stretch" style={{ gridTemplateColumns: '230px 1fr' }}>
              <div className="flex flex-col justify-center rounded-md px-3 py-2" style={{ background: `${col}14`, border: `1.5px solid ${col}66` }}>
                <span className="paper-cap text-stone-500">{TEXT.term(i + 1)}</span>
                <span className="font-display font-black text-[18px] leading-tight truncate">{profile.name}</span>
                <span className="text-[13px] font-extrabold" style={{ ...SANS, color: col }}>{TEXT.judgedBy} {name(own)}</span>
              </div>
              <div className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(${Math.max(4, bills[i].length)}, minmax(0, 1fr))` }}>
                {bills[i].map((b, j) => {
                  const key = `${i}-${j}`;
                  const v = verdict(b.d[own]);
                  const others = CYCLES.filter((c) => c !== own).map((c) => verdict(b.d[c]));
                  const isOpen = openKey === key;
                  return (
                    <div key={key} className="relative">
                      <button
                        type="button"
                        onClick={() => toggle(key, own, b.id)}
                        aria-expanded={isOpen}
                        className="w-full h-full text-left rounded-md px-3 py-2 flex flex-col gap-1 cursor-pointer transition-shadow hover:shadow-md"
                        style={{
                          background: v === 'up' ? `${col}26` : 'rgba(255,255,255,.6)',
                          border: `2px ${v === 'up' ? 'solid' : 'dashed'} ${v === 'up' ? col : 'rgba(28,25,23,.35)'}`,
                        }}
                      >
                        <span className="font-display font-black text-[16px] leading-tight line-clamp-2">{b.name}</span>
                        <span className="text-[13px] font-extrabold" style={{ ...SANS, color: INK[v] }}>{ARROW[v]} {TEXT.own[v]}</span>
                        <span className="text-[12px] text-stone-600" style={SANS}>
                          {TEXT.others(others.filter((o) => o === 'up').length, others.filter((o) => o === 'down').length)}
                        </span>
                      </button>
                      <AnimatePresence>
                        {isOpen && (
                          <motion.div
                            initial={{ opacity: 0, y: i < 2 ? -6 : 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                            className="absolute left-0 right-0 z-20 rounded-md p-3 shadow-xl"
                            style={{ ...(i < 2 ? { top: 'calc(100% + 6px)' } : { bottom: 'calc(100% + 6px)' }), background: '#fbf6e9', border: '1px solid rgba(28,25,23,.3)', minWidth: 280 }}
                          >
                            <span className="paper-cap text-stone-500">{TEXT.allFour}</span>
                            {CYCLES.map((c) => {
                              const cv = verdict(b.d[c]);
                              return (
                                <div key={c} className="flex items-center gap-2 py-1 text-[13px]" style={{ ...SANS, borderTop: '1px solid rgba(28,25,23,.12)' }}>
                                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: CYCLE_COLORS[c] }} />
                                  <span className={`flex-1 ${c === own ? 'font-black' : 'font-bold'}`}>{name(c)}</span>
                                  <span className="font-black" style={{ color: INK[cv] }}>{ARROW[cv]} {TEXT.word[cv]}</span>
                                  <span className="w-12 text-right tabular-nums text-stone-600">{b.d[c] >= 0 ? '+' : ''}{b.d[c].toFixed(2)}</span>
                                </div>
                              );
                            })}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {footer}
    </div>
  );
}