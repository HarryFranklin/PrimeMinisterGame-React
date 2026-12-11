import React, { useMemo, useState, useEffect, useRef } from 'react';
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
import { MEASURE_CYCLES as CYCLES, replaySignedBills, verdictOf, type Verdict } from '../../utils/signedBills';

// ============================================================================
// The final debrief, on the desk: the game's version of the wiki's last page,
// "One Country, Four Verdicts". Five pages (Dec 2026 v2; one crowded page before):
//   1–4 · one term each: the country it left behind (dashed: the start), its average,
//         worst-off and inequality, start → end; the term's own measure vs its target;
//         how the other three measures judge the same country; the bills it signed,
//         each helped / hurt its measure (replayed: utils/signedBills).
//   5   · all four side by side (no start outline), each tagged with the measures that
//         rate it best; the scale; the closing line; "Leave office".
// Telemetry: final_debrief_opened; final_debrief_page_changed (page 1–5, the page left
// and the time on it); final_debrief_closed (marks the participant as completed on the
// server); final_debrief_celebrate_clicked.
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
  kicker: (n: number, of: number) => `Wellbeing Office · final report · ${n} of ${of}`,
  term: (n: number) => `Term ${n}`,
  judgedBy: 'Judged by',
  reElected: 'Re-elected',
  votedOut: 'Voted out',
  leftBehind: 'The country you left behind',
  ghost: 'Dashed: the country at the start',
  axis: 'Life satisfaction (0–10)',
  average: 'Average', worstOff: 'Worst-off', inequality: 'Inequality',
  counts: (m: string) => `what ${m} counts`,
  spreadNote: 'how spread out people are',
  yourMeasure: 'Your measure',
  target: 'Target', met: '✓ met', missed: '✗ missed', approval: 'Approval',
  othersTitle: 'How the other three measures judge this country',
  vsStart: { up: 'better than at the start', down: 'worse than at the start', flat: 'about the same as at the start' } as Record<Verdict, string>,
  billsTitle: 'The bills you signed',
  billWord: { up: 'helped', down: 'hurt', flat: 'barely moved' } as Record<Verdict, string>,
  noBills: 'No bills were signed this term.',
  allTitle: 'All four, side by side',
  allDek: (k: number) => `The same starting country, four ideas of success. ${k === 4 ? 'Each measure rates a different country best.' : k === 1 ? 'All four measures rate the same country best.' : `The four measures split their vote between ${k} countries.`}`,
  ratedBy: 'Rated best by',
  ratedNone: 'No measure rates it best',
  ratedNote: 'Each measure scores all four countries you left behind. The tags show which country each one rates best: where they differ, they disagree about what a good society is.',
  back: '◂ Back',
  next: (n: number, last: boolean) => (last ? 'Next: all four ▸' : `Next: Term ${n} ▸`),
  pillAll: 'All four',
  finish: 'Leave office ▸',
  finishedTitle: 'Thank you for playing',
  finishing: 'Wrapping up your time in office…',
  celebrate: 'Celebrate',
};

const ARROW: Record<Verdict, string> = { up: '↑', down: '↓', flat: '→' };
const INK: Record<Verdict, string> = { up: '#047857', down: '#b91c1c', flat: '#57534e' };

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
/** The term pages' big charts: blocks per row, and the most rows (so the unit stays small). */
const BIG_PER_ROW = 4;
const BIG_MAX_ROWS = 14;
const BOX = { background: 'rgba(255,255,255,.45)', border: '1.5px solid rgba(28,25,23,.2)' } as const;

function Stamp({ won }: { won: boolean }) {
  const c = won ? '#047857' : '#b91c1c';
  return (
    <span className="paper-cap shrink-0 px-2 py-1 border-2 rounded-sm" style={{ color: c, borderColor: c, transform: 'rotate(3deg)' }}>
      {won ? TEXT.reElected : TEXT.votedOut}
    </span>
  );
}

export default function FinalDebriefModal() {
  const { completedRuns, setGamePhase } = useGame();
  const [confettiKey, setConfettiKey] = useState(0);
  const [finished, setFinished] = useState(false);
  const [page, setPage] = useState(0); // 0–3: the terms; 4: all four
  const pageStarted = useRef(0);
  const dwell = useDwellTimer();

  useEffect(() => {
    track('final_debrief_opened', {});
    dwell.start();
    pageStarted.current = Date.now();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Every term starts from the same baseline society.
  const baseline = useMemo(() => loadPopulation(), []);
  const runs = useMemo(() => [...completedRuns].sort((a, b) => a.cycle - b.cycle), [completedRuns]);
  const last = runs.length; // the "all four" page

  // Every run scored by every measure, and the country each measure rates best (ties share it).
  const table = useMemo(() => {
    const score = (pop: Respondent[], c: ElectionCycle) => MetricsEngine.getMetricScore(pop, c);
    const start = Object.fromEntries(CYCLES.map((c) => [c, score(baseline, c)])) as Record<ElectionCycle, number>;
    const byRun = runs.map((r) => Object.fromEntries(CYCLES.map((c) => [c, score(r.finalPopulation, c)])) as Record<ElectionCycle, number>);
    const picks = Object.fromEntries(CYCLES.map((c) => {
      const best = Math.max(...byRun.map((s) => s[c]));
      return [c, runs.map((r, i) => (fmt(byRun[i][c]) === fmt(best) ? i : -1)).filter((i) => i >= 0)];
    })) as Record<ElectionCycle, number[]>;
    const winners = new Set(CYCLES.flatMap((c) => picks[c])).size;
    return { start, byRun, picks, winners };
  }, [runs, baseline]);

  // One block size and chart height for every chart, so they compare by eye.
  const charts = useMemo(() => {
    const start = counts(baseline);
    const ends = runs.map((r) => counts(r.finalPopulation));
    const all = [start, ...ends].flat();
    const unit = blockUnit(Math.max(1, ...all));
    // The term pages' big charts: four blocks a row, so each block stands for fewer people.
    const bigUnit = blockUnit(Math.max(1, ...all), BIG_PER_ROW, BIG_MAX_ROWS);
    return {
      start, ends, unit, rows: blockRows(all, unit),
      bigUnit, bigRows: blockRows(all, bigUnit, BIG_PER_ROW),
      startStats: stats(baseline), stats: runs.map((r) => stats(r.finalPopulation)),
    };
  }, [runs, baseline]);

  const bills = useMemo(() => runs.map((r) => replaySignedBills(r, baseline)), [runs, baseline]);

  const name = (c: ElectionCycle) => FRAMEWORK_RULES[c].targetMetricName;

  const goPage = (next: number) => {
    if (next === page) return;
    const now = Date.now();
    track('final_debrief_page_changed', { page: next + 1, from: page + 1, dwell_ms: now - pageStarted.current });
    pageStarted.current = now;
    setPage(next);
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

  // ── Header: where you are, and a way to any page ──────────────────────────
  const header = (
    <div className="flex justify-between items-center gap-4">
      <span className="paper-cap text-stone-500">{TEXT.kicker(page + 1, last + 1)}</span>
      <div className="flex gap-1.5" role="tablist" aria-label="Final report pages">
        {[...runs.map((r, i) => ({ label: TEXT.term(i + 1), col: CYCLE_COLORS[r.cycle] })), { label: TEXT.pillAll, col: '#1c1917' }].map((p, i) => {
          const on = i === page;
          return (
            <button key={i} type="button" role="tab" aria-selected={on} onClick={() => goPage(i)} disabled={finished}
              className="px-3 py-1 rounded-full border-2 text-[12px] font-extrabold cursor-pointer disabled:cursor-default"
              style={{ ...SANS, borderColor: p.col, background: on ? p.col : 'transparent', color: on ? '#ffffff' : '#1c1917' }}>
              {p.label}
            </button>
          );
        })}
      </div>
    </div>
  );

  // ── Pages 1–4: one term ───────────────────────────────────────────────────
  const termPage = (i: number) => {
    const run = runs[i];
    const own = run.cycle;
    const col = CYCLE_COLORS[own];
    const rule = FRAMEWORK_RULES[own];
    const won = run.approvalRating >= 51;
    const s0 = charts.startStats, s1 = charts.stats[i];
    const met = run.finalScore >= run.targetScore;
    const chip = (label: string, a: string, b: string, note: string, noteColor?: string) => (
      <div className="flex-1 rounded-md px-3 py-2.5" style={BOX}>
        <div className="paper-cap text-[10px] text-stone-500">{label}</div>
        <div className="font-display font-black text-[24px] leading-tight mt-1 tabular-nums">{a} <span className="text-stone-400">→</span> {b}</div>
        <div className={`text-[12px] mt-0.5 ${noteColor ? 'font-bold' : 'text-stone-600'}`} style={{ ...SANS, color: noteColor }}>{note}</div>
      </div>
    );
    return (
      <>
        <div className="flex justify-between items-end gap-4 border-b-2 border-stone-900 pb-2.5">
          <div className="min-w-0">
            <h1 className="font-display font-black text-[36px] leading-[1.05] m-0">{TEXT.term(i + 1)} · {getPMProfile(own).name}</h1>
            <div className="text-[17px] font-extrabold mt-1" style={{ ...SANS, color: col }}>{TEXT.judgedBy} {name(own)}</div>
            <div className="text-[14px] text-stone-600 mt-0.5" style={SANS}>{rule.targetMetricDescription}</div>
          </div>
          <Stamp won={won} />
        </div>

        <div className="grid gap-6 flex-1 min-h-0" style={{ gridTemplateColumns: '7fr 5fr' }}>
          {/* Left: the country, and three plain facts about it */}
          <div className="flex flex-col gap-3.5 min-w-0">
            <div className="rounded-lg px-5 pt-4 pb-3" style={BOX}>
              <div className="flex justify-between items-baseline">
                <span className="paper-cap text-stone-500">{TEXT.leftBehind}</span>
                <span className="text-[12px] text-stone-600" style={SANS}>{TEXT.ghost}</span>
              </div>
              <div className="mt-2">
                <BlockHistogram counts={charts.ends[i]} ghost={charts.start} unit={charts.bigUnit} stats={s1}
                  block={12} perRow={BIG_PER_ROW} spread={false} lines={false} rows={charts.bigRows} axisTitle />
              </div>
            </div>
            <div className="flex gap-2.5">
              {chip(TEXT.average, s0.avg.toFixed(2), s1.avg.toFixed(2), TEXT.counts(name(ElectionCycle.Benthamite)), CYCLE_COLORS[ElectionCycle.Benthamite])}
              {chip(TEXT.worstOff, s0.min.toFixed(1), s1.min.toFixed(1), TEXT.counts(name(ElectionCycle.Rawlsian)), CYCLE_COLORS[ElectionCycle.Rawlsian])}
              {chip(TEXT.inequality, inequalityWord(s0.sd), inequalityWord(s1.sd), TEXT.spreadNote)}
            </div>
          </div>

          {/* Right: your measure, the other three, and the bills */}
          <div className="flex flex-col gap-3 min-w-0">
            <div className="rounded-lg px-4 py-3" style={{ background: `${col}14`, border: `2px solid ${col}` }}>
              <div className="paper-cap text-[10px]" style={{ color: col }}>{TEXT.yourMeasure} · {name(own)}</div>
              <div className="flex items-end gap-6 mt-1.5">
                <span className="font-display font-black text-[34px] leading-none tabular-nums">
                  {fmt(table.start[own])} <span className="text-stone-400">→</span> {fmt(run.finalScore)}
                </span>
                <div className="flex flex-col" style={SANS}>
                  <span className="text-[11px] font-bold text-stone-500">{TEXT.target}</span>
                  <span className="text-[17px] font-black tabular-nums">
                    {fmt(run.targetScore)} <span style={{ color: met ? '#047857' : '#b91c1c' }}>{met ? TEXT.met : TEXT.missed}</span>
                  </span>
                </div>
                <div className="flex flex-col" style={SANS}>
                  <span className="text-[11px] font-bold text-stone-500">{TEXT.approval}</span>
                  <span className="text-[17px] font-black tabular-nums" style={{ color: won ? '#047857' : '#b91c1c' }}>{fmtPct(run.approvalRating)}%</span>
                </div>
              </div>
            </div>

            <div className="rounded-lg px-4 py-2.5" style={BOX}>
              <div className="paper-cap text-[10px] text-stone-500 mb-1">{TEXT.othersTitle}</div>
              {CYCLES.filter((c) => c !== own).map((c) => {
                const v = verdictOf(table.byRun[i][c] - table.start[c]);
                return (
                  <div key={c} className="flex items-center gap-2.5 py-1.5 text-[15px]" style={{ ...SANS, borderTop: '1px solid rgba(28,25,23,.12)' }}>
                    <span className="w-[11px] h-[11px] rounded-full shrink-0" style={{ background: CYCLE_COLORS[c] }} />
                    <b className="flex-1" style={{ color: CYCLE_COLORS[c] }}>{name(c)}</b>
                    <span className="font-black text-[18px]" style={{ color: INK[v] }}>{ARROW[v]}</span>
                    <span className="font-bold w-[200px]" style={{ color: INK[v] }}>{TEXT.vsStart[v]}</span>
                  </div>
                );
              })}
            </div>

            <div className="rounded-lg px-4 py-2.5" style={BOX}>
              <div className="paper-cap text-[10px] text-stone-500 mb-1">{TEXT.billsTitle}</div>
              {bills[i].length === 0 && <div className="text-[14px] text-stone-600 py-1" style={SANS}>{TEXT.noBills}</div>}
              {bills[i].map((b, j) => {
                const v = verdictOf(b.d[own]);
                return (
                  <div key={j} className="flex items-center gap-2.5 py-1.5" style={{ borderTop: '1px solid rgba(28,25,23,.12)' }}>
                    <span className="font-display font-black text-[15px] flex-1 min-w-0 truncate">{b.name}</span>
                    <span className="text-[13px] font-extrabold shrink-0" style={{ ...SANS, color: INK[v] }}>{ARROW[v]} {TEXT.billWord[v]} {name(own)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex justify-between items-center">
          {i > 0 ? (
            <button type="button" onClick={() => goPage(i - 1)} className="paper-btn border-2 border-stone-900 px-4 py-2 rounded text-[14px] font-bold cursor-pointer" style={SANS}>{TEXT.back}</button>
          ) : <span />}
          <button type="button" onClick={() => goPage(i + 1)}
            className="paper-btn bg-stone-900 text-[#f4efe3] px-6 py-2.5 font-display font-black text-[20px] rounded cursor-pointer">
            {TEXT.next(i + 2, i + 1 === last)}
          </button>
        </div>
      </>
    );
  };

  // ── Page 5: all four, side by side ────────────────────────────────────────
  const allPage = (
    <>
      <div className="border-b-2 border-stone-900 pb-2.5">
        <h1 className="font-display font-black text-[36px] leading-[1.05] m-0">{TEXT.allTitle}</h1>
        <p className="m-0 mt-1 text-[16px] text-stone-700" style={SANS}>{TEXT.allDek(table.winners)}</p>
      </div>

      <div className="grid grid-cols-4 gap-4">
        {runs.map((run, i) => {
          const raters = CYCLES.filter((c) => table.picks[c].includes(i));
          return (
            <div key={run.cycle} className="rounded-lg px-3.5 py-3 flex flex-col gap-2 min-w-0" style={BOX}>
              <div className="flex justify-between items-center gap-2">
                <span className="paper-cap text-stone-500">{TEXT.term(i + 1)}</span>
                <Stamp won={run.approvalRating >= 51} />
              </div>
              <div>
                <div className="font-display font-black text-[19px] leading-tight whitespace-nowrap">{getPMProfile(run.cycle).name}</div>
                <div className="text-[13px] font-extrabold whitespace-nowrap" style={{ ...SANS, color: CYCLE_COLORS[run.cycle] }}>{TEXT.judgedBy} {name(run.cycle)}</div>
              </div>
              {/* No start outline here: just the four countries */}
              <BlockHistogram counts={charts.ends[i]} ghost={null} unit={charts.unit} stats={charts.stats[i]}
                block={10} spread={false} lines={false} rows={charts.rows} axisTitle={false} />
              <div className="paper-cap text-[10px] text-stone-500 mt-1">{TEXT.ratedBy}</div>
              <div className="flex flex-wrap gap-1.5 min-h-[24px]">
                {raters.length ? raters.map((c) => (
                  <span key={c} className="text-[12px] font-extrabold text-white px-2 py-0.5 rounded-sm" style={{ ...SANS, background: CYCLE_COLORS[c] }}>{name(c)}</span>
                )) : <span className="text-[12px] text-stone-500" style={SANS}>{TEXT.ratedNone}</span>}
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-8 items-center mt-auto" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <MeasureScale />
        <p className="m-0 text-[14px] text-stone-600 leading-snug" style={SANS}>{TEXT.ratedNote}</p>
      </div>

      <div className="flex justify-between items-center gap-3">
        {!finished ? (
          <button type="button" onClick={() => goPage(last - 1)} className="paper-btn border-2 border-stone-900 px-4 py-2 rounded text-[14px] font-bold cursor-pointer" style={SANS}>{TEXT.back}</button>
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
    </>
  );

  return (
    <>
      <DeskStage>
        <div className="absolute" style={{ left: 60, top: 22 }}><PlaceLine>{TEXT.place}</PlaceLine></div>
        <motion.div
          className="absolute flex flex-col gap-3 text-stone-900 bg-[#faf6ec] shadow-[0_6px_14px_rgba(0,0,0,.2)]"
          style={{ left: 40, top: 48, width: 1360, height: 830, padding: '22px 30px 20px' }}
          initial={{ opacity: 0, y: 30, rotate: -0.6 }}
          animate={{ opacity: 1, y: 0, rotate: -0.3 }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
        >
          {header}
          <AnimatePresence mode="wait">
            <motion.div key={page} className="flex flex-col gap-3 flex-1 min-h-0"
              initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22 }}>
              {page < last ? termPage(page) : allPage}
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </DeskStage>
      <OmniConfetti triggerKey={confettiKey} />
    </>
  );
}