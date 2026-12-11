import React, { useMemo, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ElectionCycle, GamePhase, Respondent } from '../../utils/types';
import { CYCLE_COLORS } from '../../utils/uiHelpers';
import { FRAMEWORK_RULES } from '../../utils/frameworkRules';
import { getPMProfile } from '../../utils/pmProfiles';
import { MetricsEngine } from '../../utils/MetricsEngine';
import { loadPopulation } from '../../utils/dataLoader';
import { DeskStage, PlaceLine } from '../desk/CabinetStage';
import BlockHistogram, { blockRows, blockUnit, type SpreadStats } from '../paper/BlockHistogram';
import MeasureScale from '../paper/MeasureScale';
import { useGame } from '../../context/GameStateContext';
import { track } from '../../client/telemetry';
import { useDwellTimer } from '../../client/hooks';
import { inequalityWord, lsSpread } from '../../utils/inequality';
import SignedBillsReport from '../paper/SignedBillsReport';

// ============================================================================
// The final debrief, on the desk (Dec 2026 redesign; was a dark modal).
// The game's version of the wiki's last page, "One Country, Four Verdicts":
// the four countries the player left behind, side by side, each judged by
// every measure, with the one scale all four measures sit on, and each
// measure's pick. Telemetry is unchanged: final_debrief_opened /
// _lens_changed / _definition_toggled / _closed (marks the participant as
// completed on the server) / _celebrate_clicked, plus _feature_shown (the
// "Compare the countries" buttons, Dec 2026). The old line charts'
// hover events (hoverTrackId "final_debrief") are gone with the charts.
// Page 2 (Dec 2026): "The bills you signed" (paper/SignedBillsReport), which every player
// passes through before "Leave office"; final_debrief_page_changed logs the moves.
// ============================================================================

const CONFETTI_COLORS = [...Object.values(CYCLE_COLORS), '#f59e0b'];

// Confetti for the final report: two bursts from the bottom corners that arc up and
// inwards, then flutter down. The paths are worked out once per burst: re-rolling them
// on every render (e.g. when the player changes the lens) made the pieces jump mid-flight.
const OmniConfetti = ({ triggerKey }: { triggerKey: number }) => {
  const pieces = useMemo(() => {
    if (typeof window === 'undefined') return [];
    const W = window.innerWidth, H = window.innerHeight;
    return Array.from({ length: 140 }).map((_, i) => {
      const left = i % 2 === 0;               // which corner it fires from
      const dir = left ? 1 : -1;
      const x0 = left ? -20 : W + 20;
      const y0 = H + 20;
      const reach = (0.15 + Math.random() * 0.4) * W;     // how far in it flies
      const peak = (0.35 + Math.random() * 0.5) * H;      // how high it gets
      const drift = (Math.random() * 0.12 - 0.02) * W;    // sideways drift on the way down
      const xs = [x0, x0 + dir * reach, x0 + dir * (reach + drift)];
      const ys = [y0, y0 - peak, H + 40];
      const spin = (Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 540);
      return {
        xs, ys, spin,
        w: 7 + Math.random() * 6, h: 4 + Math.random() * 5,
        round: i % 5 === 0,
        duration: 2.6 + Math.random() * 1.6,
        delay: Math.random() * 0.25,
        flutter: 0.35 + Math.random() * 0.35,
      };
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triggerKey]);

  return (
    <div key={triggerKey} className="fixed inset-0 overflow-hidden pointer-events-none z-[10000]">
      {pieces.map((p, i) => (
        <motion.div
          key={i}
          className="absolute left-0 top-0"
          style={{ width: p.w, height: p.round ? p.w : p.h, backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length], borderRadius: p.round ? '50%' : 2 }}
          initial={{ x: p.xs[0], y: p.ys[0], rotate: 0, opacity: 1 }}
          animate={{
            x: p.xs, y: p.ys, rotate: [0, p.spin * 0.4, p.spin],
            scaleY: [1, p.flutter, 1, p.flutter, 1, p.flutter, 1],
            opacity: [1, 1, 1, 0],
          }}
          transition={{
            duration: p.duration, delay: p.delay,
            x: { duration: p.duration, delay: p.delay, times: [0, 0.32, 1], ease: ['easeOut', 'linear'] },
            y: { duration: p.duration, delay: p.delay, times: [0, 0.32, 1], ease: ['easeOut', 'easeIn'] },
            opacity: { duration: p.duration, delay: p.delay, times: [0, 0.6, 0.85, 1] },
          }}
        />
      ))}
    </div>
  );
};

// "Leave office" moves on to the "Game complete!" screen (GameCompleteScreen), which
// leads to the post-test questions (shared study screens in /study-kit).

const TEXT = {
  place: '10 Downing Street · your last morning in office',
  kicker: 'Wellbeing Office · final report for the Prime Minister',
  title: 'Four terms, four ideas of a good society',
  dek: 'Every term started from the same country. Here is what each one left behind, and how each measure would judge it.',
  term: (n: number) => `Term ${n}`,
  judgedBy: 'Judged by',
  reElected: 'Re-elected',
  votedOut: 'Voted out',
  ghost: 'Life satisfaction 0–10 · dashed: the country at the start',
  target: 'Target',
  approval: 'Approval',
  highest: 'Rated best',
  showMeasured: 'What this measured',
  hideMeasured: 'Hide',
  lensLabel: 'Score every term on:',
  ownLens: 'Each term’s own measure',
  lensHint: 'Switch the measure to see the same four countries judged by a different idea of success.',
  compareLabel: 'Compare the countries:',
  features: { avg: 'Average', min: 'Worst-off', spread: 'Inequality' } as Record<Feature, string>,
  atStart: 'At the start:',
  best: { avg: 'Highest', min: 'Highest', spread: 'Lowest' } as Record<Feature, string>,
  picksTitle: 'Which country each measure rates best',
  pick: (n: number, pm: string) => `Term ${n}’s country (${pm})`,
  picksNote: 'Each measure scores all four countries. Two can rate the same one best.',
  closing: 'None of the four is neutral. Which one a government should use is a question of values, not maths.',
  finish: 'Leave office ▸',
  next: 'Next: the bills you signed ▸',
  back: '◂ Back to the four countries',
  finishedTitle: 'Thank you for playing',
  finishing: 'Wrapping up your time in office…',
  celebrate: 'Celebrate',
};

/** "Compare the countries": the three features of a spread the wiki's first page teaches. */
type Feature = 'avg' | 'min' | 'spread';
const FEATURES: Feature[] = ['avg', 'min', 'spread'];
const FEATURE_EVENT: Record<Feature, 'average' | 'worst_off' | 'spread'> = { avg: 'average', min: 'worst_off', spread: 'spread' };
const FEATURE_INK: Record<Feature, string> = { avg: '#1c1917', min: '#b45309', spread: '#1d4ed8' };
type Stats = SpreadStats & { sd: number };
/** Inequality is a word (utils/inequality.ts), as on the newspaper's page 2. */
const featureText = (f: Feature, s: Stats) =>
  f === 'avg' ? s.avg.toFixed(2) : f === 'min' ? s.min.toFixed(1) : inequalityWord(s.sd);
/** Higher is better for average and worst-off; lower for inequality. */
const featureRank = (f: Feature, s: Stats) =>
  f === 'avg' ? s.avg : f === 'min' ? s.min : -s.sd;

const CYCLES = [ElectionCycle.Benthamite, ElectionCycle.Rawlsian, ElectionCycle.SocietalUtility, ElectionCycle.PersonalUtility];

const counts = (pop: Respondent[]) => {
  const c = Array(11).fill(0) as number[];
  pop.forEach((r) => { c[Math.min(10, Math.max(0, Math.round(r.currentLS)))]++; });
  return c;
};
const stats = (pop: Respondent[]): SpreadStats & { sd: number } => {
  const v = pop.map((r) => r.currentLS).sort((a, b) => a - b);
  const q = (f: number) => v[Math.min(v.length - 1, Math.floor(f * (v.length - 1)))] ?? 0;
  return { avg: v.length ? v.reduce((t, x) => t + x, 0) / v.length : 0, min: v[0] ?? 0, max: v[v.length - 1] ?? 0, q1: q(0.25), q3: q(0.75), sd: lsSpread(v) };
};
const fmt = (n: number) => n.toFixed(2);
const fmtPct = (n: number) => (n.toFixed(1) === '100.0' ? '100' : n.toFixed(1));
const SANS = { fontFamily: 'var(--font-geist-sans)' } as const;

export default function FinalDebriefModal() {
  const { completedRuns, setGamePhase } = useGame();
  const [confettiKey, setConfettiKey] = useState(0);
  const [lens, setLens] = useState<ElectionCycle | null>(null);
  const [feature, setFeature] = useState<Feature | null>(null);
  const [openDefs, setOpenDefs] = useState<Record<number, boolean>>({});
  const [finished, setFinished] = useState(false);
  const [page, setPage] = useState<1 | 2>(1);
  const dwell = useDwellTimer();

  useEffect(() => {
    track('final_debrief_opened', {});
    dwell.start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Every term starts from the same baseline society.
  const baseline = useMemo(() => loadPopulation(), []);
  const runs = useMemo(() => [...completedRuns].sort((a, b) => a.cycle - b.cycle), [completedRuns]);

  // Every run scored by every measure, and each measure's pick (highest; ties share it).
  const table = useMemo(() => {
    const score = (pop: Respondent[], c: ElectionCycle) => MetricsEngine.getMetricScore(pop, c);
    const start = Object.fromEntries(CYCLES.map((c) => [c, score(baseline, c)])) as Record<ElectionCycle, number>;
    const byRun = runs.map((r) => Object.fromEntries(CYCLES.map((c) => [c, score(r.finalPopulation, c)])) as Record<ElectionCycle, number>);
    const picks = Object.fromEntries(CYCLES.map((c) => {
      const best = Math.max(...byRun.map((s) => s[c]));
      return [c, runs.map((r, i) => (fmt(byRun[i][c]) === fmt(best) ? i : -1)).filter((i) => i >= 0)];
    })) as Record<ElectionCycle, number[]>;
    return { start, byRun, picks };
  }, [runs, baseline]);

  // One block size and chart height for all four charts, so they compare by eye.
  const charts = useMemo(() => {
    const start = counts(baseline);
    const ends = runs.map((r) => counts(r.finalPopulation));
    const all = [start, ...ends].flat();
    const unit = blockUnit(Math.max(1, ...all));
    const runStats = runs.map((r) => stats(r.finalPopulation));
    const best = (f: Feature) => {
      const top = Math.max(...runStats.map((s) => featureRank(f, s)));
      return runStats.map((s) => Math.abs(featureRank(f, s) - top) < 1e-9);
    };
    return {
      start, ends, unit, rows: blockRows([start, ...ends].flat(), unit), stats: runStats, startStats: stats(baseline),
      best: { avg: best('avg'), min: best('min'), spread: best('spread') } as Record<Feature, boolean[]>,
    };
  }, [runs, baseline]);

  const handleLens = (next: ElectionCycle | null) => {
    setLens(next);
    track('final_debrief_lens_changed', { lens: next === null ? 'own' : ElectionCycle[next] });
  };

  /** Clicking the shown feature again clears it. */
  const handleFeature = (f: Feature) => {
    const next = feature === f ? null : f;
    setFeature(next);
    track('final_debrief_feature_shown', { feature: next === null ? 'none' : FEATURE_EVENT[next] });
  };

  const toggleDef = (cycle: ElectionCycle) => {
    const open = !openDefs[cycle];
    setOpenDefs((prev) => ({ ...prev, [cycle]: open }));
    track('final_debrief_definition_toggled', { cycle: ElectionCycle[cycle], open });
  };

  const handleFinish = () => {
    if (finished) return;
    // This event is what marks the participant as completed on the server.
    track('final_debrief_closed', { dwell_ms: dwell.stop() });
    setFinished(true);
    // Short pause so the player sees the confirmation, then the "Game complete!"
    // screen (which leads on to the final questions).
    setTimeout(() => setGamePhase(GamePhase.GameComplete), 1500);
  };

  const name = (c: ElectionCycle) => FRAMEWORK_RULES[c].targetMetricName;
  
  const goPage = (next: 1 | 2) => {
    setPage(next);
    track('final_debrief_page_changed', { page: next });
  };

  // Page 2's buttons: back to the countries, and leave office.
  const finishArea = (
    <div className="flex justify-between items-center gap-3 mt-3">
      {!finished ? (
        <button type="button" onClick={() => goPage(1)}
          className="paper-btn border-2 border-stone-900 px-4 py-2 rounded text-[14px] font-bold cursor-pointer" style={SANS}>
          {TEXT.back}
        </button>
      ) : <span />}
      <AnimatePresence mode="wait">
        {!finished ? (
          <motion.button key="finish" exit={{ opacity: 0 }} type="button" onClick={handleFinish}
            className="paper-btn bg-stone-900 text-[#f4efe3] px-7 py-3 font-display font-black text-[22px] rounded cursor-pointer">
            {TEXT.finish}
          </motion.button>
        ) : (
          <motion.div key="done" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-4">
            <div className="text-right">
              <div className="font-display font-black text-[20px] text-emerald-800">✓ {TEXT.finishedTitle}</div>
              <div className="text-[13px] text-stone-600" style={SANS}>{TEXT.finishing}</div>
            </div>
            <button type="button"
              onClick={() => { track('final_debrief_celebrate_clicked', {}); setConfettiKey((k) => k + 1); }}
              className="paper-btn border-2 border-stone-900 px-4 py-2 rounded text-[14px] font-bold cursor-pointer" style={SANS}>
              🎉 {TEXT.celebrate}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  return (
    <>
      <DeskStage>
        <div className="absolute" style={{ left: 60, top: 22 }}><PlaceLine>{TEXT.place}</PlaceLine></div>

        <motion.div
          className="absolute flex flex-col text-stone-900 bg-[#faf6ec] shadow-[0_6px_14px_rgba(0,0,0,.2)]"
          style={{ left: 40, top: 48, width: 1360, height: 830, padding: '22px 30px 20px' }}
          initial={{ opacity: 0, y: 30, rotate: -0.6 }}
          animate={{ opacity: 1, y: 0, rotate: -0.3 }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
        >
          {page === 2 ? (
            <SignedBillsReport runs={runs} baseline={baseline} footer={finishArea} />
          ) : (<>
          {/* Masthead */}
          <span className="paper-cap text-stone-500">{TEXT.kicker}</span>
          <h1 className="font-display font-black text-[34px] leading-tight m-0 mt-1">{TEXT.title}</h1>
          <p className="m-0 mt-1 text-[16px] text-stone-700">{TEXT.dek}</p>
          <div className="border-t-2 border-stone-900 mt-3 mb-2.5" />

          {/* Compare the countries: average, worst-off or spread, drawn on all four charts */}
          <div className="flex items-center gap-2 mb-2.5" style={SANS}>
            <b className="text-[14px] mr-1">{TEXT.compareLabel}</b>
            {FEATURES.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => handleFeature(f)}
                className={`paper-btn px-3 py-1 rounded text-[13px] font-bold border-2 border-stone-900 cursor-pointer ${feature === f ? 'bg-stone-900 text-[#f4efe3]' : ''}`}
              >
                {TEXT.features[f]}
              </button>
            ))}
            {feature && (
              <span className="text-[13px] text-stone-600 ml-2">
                {TEXT.atStart} <b className="text-stone-900">{featureText(feature, charts.startStats)}</b>
              </span>
            )}
            <span className="ml-auto text-[12px] text-stone-500">{TEXT.ghost}</span>
          </div>

          {/* The four countries */}
          <div className="grid grid-cols-4 gap-4">
            {runs.map((run, i) => {
              const profile = getPMProfile(run.cycle);
              const rule = FRAMEWORK_RULES[run.cycle];
              const won = run.approvalRating >= 51;
              const shown = lens ?? run.cycle;
              const col = CYCLE_COLORS[shown];
              const start = table.start[shown];
              const end = lens === null ? run.finalScore : table.byRun[i][shown];
              const isPick = lens !== null && table.picks[lens].includes(i);
              const defOpen = !!openDefs[run.cycle];
              return (
                <div key={run.cycle} className="relative flex flex-col gap-1.5 rounded-md px-3 py-2.5" style={{ background: 'rgba(255,255,255,.45)', border: '1px solid rgba(28,25,23,.18)' }}>
                  {/* Who: the stamp sits on the term line, so the name has the full width */}
                  <div className="flex flex-col">
                    <div className="flex items-center justify-between gap-2">
                      <span className="paper-cap text-stone-500">{TEXT.term(i + 1)}</span>
                      <span
                        className="paper-cap shrink-0 px-1.5 py-0.5 border-2 rounded-sm text-[10px]"
                        style={{ color: won ? '#047857' : '#b91c1c', borderColor: won ? '#047857' : '#b91c1c', transform: 'rotate(3deg)' }}
                      >
                        {won ? TEXT.reElected : TEXT.votedOut}
                      </span>
                    </div>
                    <div className="font-display font-black text-[19px] leading-tight whitespace-nowrap">{profile.name}</div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[13px] font-extrabold whitespace-nowrap" style={{ ...SANS, color: CYCLE_COLORS[run.cycle] }}>{TEXT.judgedBy} {name(run.cycle)}</span>
                      {/* What this term measured (was a link under the score) */}
                      <button type="button" onClick={() => toggleDef(run.cycle)} aria-expanded={defOpen}
                        aria-label={defOpen ? TEXT.hideMeasured : TEXT.showMeasured} title={TEXT.showMeasured}
                        className="w-[18px] h-[18px] shrink-0 rounded-full border-[1.5px] border-stone-500 text-stone-600 hover:border-stone-900 hover:text-stone-900 text-[11px] font-black leading-none flex items-center justify-center cursor-pointer"
                        style={{ ...SANS, background: defOpen ? 'rgba(28,25,23,.08)' : 'transparent' }}>
                        i
                      </button>
                    </div>
                  </div>

                  {/* What it left behind */}
                  {/* Space for the spread strip is kept, so the cards don't jump when it appears */}
                  {feature !== 'spread' && <div style={{ height: 29 }} aria-hidden="true" />}
                  <BlockHistogram
                    counts={charts.ends[i]}
                    ghost={charts.start}
                    unit={charts.unit}
                    stats={charts.stats[i]}
                    block={9}
                    spread={feature === 'spread'}
                    lines={feature === 'avg' ? 'avg' : feature === 'min' ? 'min' : false}
                    rows={charts.rows}
                    axisTitle={false}
                  />
                  {/* The compared feature's value (row kept when empty, for the same reason) */}
                  <div className="h-[22px] flex items-center justify-between gap-2 text-[13px]" style={SANS}>
                    {feature && <>
                      <span className="truncate"><b style={{ color: FEATURE_INK[feature] }}>{TEXT.features[feature]}:</b> {featureText(feature, charts.stats[i])}</span>
                      {charts.best[feature][i] && (
                        <span className="paper-cap shrink-0 px-1.5 py-0.5 rounded-sm text-white" style={{ background: FEATURE_INK[feature] }}>{TEXT.best[feature]}</span>
                      )}
                    </>}
                  </div>

                  {/* Score under the chosen measure */}
                  {/* Same height in every card and every view: the measure, start → end, then its target and
                      approval, or (scoring every term on one measure) whether it rates this country best */}
                  <div className="h-[52px] rounded px-2.5 flex flex-nowrap items-center gap-x-4" style={{ background: `${col}14`, border: `1.5px solid ${col}66` }}>
                    <div className="flex flex-col min-w-0">
                      <span className="text-[11px] font-extrabold" style={{ ...SANS, color: col }}>{name(shown)}</span>
                      <span className="font-display font-black text-[22px] leading-none tabular-nums">
                        {fmt(start)} <span className="text-stone-400">→</span> {fmt(end)}
                      </span>
                    </div>
                    {lens === null ? (
                      <>
                        <div className="flex flex-col">
                          <span className="text-[11px] font-bold text-stone-500" style={SANS}>{TEXT.target}</span>
                          <span className="text-[14px] font-black tabular-nums">{fmt(run.targetScore)}</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[11px] font-bold text-stone-500" style={SANS}>{TEXT.approval}</span>
                          <span className="text-[14px] font-black tabular-nums" style={{ color: won ? '#047857' : '#b91c1c' }}>{fmtPct(run.approvalRating)}%</span>
                        </div>
                      </>
                    ) : isPick ? (
                      <span className="ml-auto paper-cap px-2 py-1 rounded-sm text-white shrink-0" style={{ background: col }}>{TEXT.highest}</span>
                    ) : null}
                  </div>

                  <AnimatePresence>
                    {defOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                        className="absolute left-2 right-2 z-10 rounded-md p-3 text-[13px] leading-snug shadow-lg"
                        style={{ top: 64, background: '#fbf6e9', border: '1px solid rgba(28,25,23,.25)' }}
                      >
                        <p className="m-0"><b>{rule.targetMetricName}:</b> {rule.targetMetricDescription}</p>
                        <p className="m-0 mt-1.5 italic text-stone-700">“{profile.governance}”</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>

          {/* Score every term on: one row across the page */}
          <div className="flex flex-nowrap items-center gap-1.5 mt-3">
            <span className="paper-cap text-stone-500 mr-2 whitespace-nowrap">{TEXT.lensLabel}</span>
            <button
              type="button"
              onClick={() => handleLens(null)}
              className={`paper-btn shrink-0 whitespace-nowrap px-3 py-1.5 rounded text-[13px] font-bold border-2 border-stone-900 cursor-pointer ${lens === null ? 'bg-stone-900 text-[#f4efe3]' : ''}`}
              style={SANS}
            >
              {TEXT.ownLens}
            </button>
            {CYCLES.map((c) => {
              const on = lens === c;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => handleLens(c)}
                  className="shrink-0 whitespace-nowrap px-3 py-1.5 rounded text-[13px] font-bold border-2 cursor-pointer transition-colors"
                  style={{ ...SANS, borderColor: CYCLE_COLORS[c], background: on ? CYCLE_COLORS[c] : 'transparent', color: on ? '#ffffff' : '#1c1917' }}
                >
                  {name(c)}
                </button>
              );
            })}
          </div>

          {/* Half and half: the scale on the left, which country each measure rates best on the right */}
          <div className="grid gap-8 mt-3 flex-1 min-h-0" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div className="flex flex-col gap-2 min-w-0">
              <MeasureScale current={lens ?? undefined} />
              <p className="m-0 text-[13px] text-stone-600" style={SANS}>{TEXT.lensHint}</p>
            </div>

            <div className="flex flex-col gap-1.5 min-w-0">
              <span className="paper-cap text-stone-500">{TEXT.picksTitle}</span>
              {CYCLES.map((c) => (
                <div key={c} className="flex items-baseline gap-2 text-[14px] leading-snug" style={SANS}>
                  <span className="w-2.5 h-2.5 rounded-full shrink-0 self-center" style={{ background: CYCLE_COLORS[c] }} />
                  <b className="shrink-0" style={{ color: CYCLE_COLORS[c] }}>{name(c)}:</b>
                  <span className="text-stone-800 truncate">
                    {table.picks[c].length ? table.picks[c].map((i) => TEXT.pick(i + 1, getPMProfile(runs[i].cycle).name)).join(' and ') : '–'}
                  </span>
                </div>
              ))}
              <p className="m-0 mt-1 text-[13px] text-stone-600" style={SANS}>{TEXT.picksNote}</p>
            </div>
          </div>

          {/* The closing line, and on to page 2: the bills you signed */}
          <div className="flex justify-between items-center gap-6 mt-3 pt-3 border-t border-stone-300">
            <p className="m-0 font-display text-[17px] italic leading-snug">{TEXT.closing}</p>
            <button type="button" onClick={() => goPage(2)}
              className="paper-btn shrink-0 bg-stone-900 text-[#f4efe3] px-6 py-2.5 font-display font-black text-[20px] rounded cursor-pointer">
              {TEXT.next}
            </button>
          </div>
          </>)}
        </motion.div>
      </DeskStage>
      <OmniConfetti triggerKey={confettiKey} />
    </>
  );
}
