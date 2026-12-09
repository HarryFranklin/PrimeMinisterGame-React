import React, { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { ElectionCycle, Respondent } from '../../../utils/types';
import { FRAMEWORK_RULES } from '../../../utils/frameworkRules';
import { PM_PROFILES, getPMProfile } from '../../../utils/pmProfiles';
import { track } from '../../../client/telemetry';
import { useGame } from '../../../context/GameStateContext';
import { PM_TONES } from '../../desk/deskTheme';
import { makePoll, formatPollRange, POLL_HALF_WIDTH_FINAL, POLL_HALF_WIDTH_POLLING_DAY, WIN_THRESHOLD } from '../../../utils/polls';
import PMFigure from './PMFigure';
import BlockHistogram, { blockRows, blockUnit, type SpreadStats } from '../../paper/BlockHistogram';
import RunnersAndRiders, { JUDGED, type RunnerEntry } from '../../paper/RunnersAndRiders';
import { setPendingStart } from '../../../utils/pendingStart';
import { buildTermTimeline } from './StageTermSummary';
import { computeCohortBreakdown } from './StagePopulationChange';
import { getLifeSituationLabel } from '../../../utils/lifeSituationLabels';
import { MEASURES } from '@study';
import { MEASURE_OF } from '../../../utils/measureIds';
import type { PressSummary } from './StagePressConference';
import { formatPoints, pointsBreakdown, termPoints, SHOW_POINTS } from '../../../utils/points';
import { inequalityWord, lsSpread, SPREAD_EPS } from '../../../utils/inequality';

/** Each page of the paper is one of the old election stages, for telemetry. */
// Four pages (redesign): front → inside spread (what the term did | how it was judged) → back.
// The inside pages keep the telemetry names of the old stages they replace.
const PAGE_STAGES = ['paper_front', 'wellbeing_changes', 'measure_explainer', 'paper_back'] as const;
const LAST = PAGE_STAGES.length - 1;

export type PaperExit = 'restart' | 'next_term' | 'finish_game';

interface StageMorningPaperProps {
  currentCycle: ElectionCycle;
  won: boolean;
  /** True while this term's one optional retry is still unused (win or lose). */
  canRetry: boolean;
  isFinalCycle: boolean;
  approvalRating: number;
  pollError: number;
  initialPopulation: Respondent[];
  baselinePopulation: Respondent[];
  finalPopulation: Respondent[];
  pressSummary: PressSummary | null;
  /** Coming straight from the victory rally: the rally shrinks into the front-page photo. */
  fromRally: boolean;
  /** Back from the front page to election night. */
  onBack: () => void;
  /** election_stage_navigated, for turning between pages. */
  onNavigate: (from: string, to: string, direction: 'continue' | 'back', msOnStage: number, msAfterUnlock: number | null) => void;
  /** The back page's buttons (election_exit_clicked is logged by the caller). */
  onExit: (action: PaperExit, msOnStage: number, msAfterUnlock: number | null) => void;
}

// The paper sits on a 1440 × 900 stage, scaled to fit the screen.
const STAGE_W = 1440;
const STAGE_H = 900;
const subscribeResize = (cb: () => void) => {
  window.addEventListener('resize', cb);
  return () => window.removeEventListener('resize', cb);
};
const getViewW = () => window.innerWidth;
const getViewH = () => window.innerHeight;

const abs = (s: React.CSSProperties): React.CSSProperties => ({ position: 'absolute', ...s });

/** The front-page photo's size (the rally picture, 1440 × 900, scaled down). */
const PHOTO = { w: 312, h: 195 };

/**
 * The morning after: the term's sum-up as a newspaper you page through.
 * Front page (the result and the press conference) → p2 what the term did (the country
 * at the start and end, who gained and who lost) | p3 how the PM was judged (the measure's
 * trade-off, and what the other candidates' measures say) → back page (next up, and the exits).
 * Each page keeps the telemetry of the stage it replaces.
 */
export default function StageMorningPaper(props: StageMorningPaperProps) {
  const {
    currentCycle, won, canRetry, isFinalCycle, approvalRating, pollError,
    finalPopulation, pressSummary, fromRally, onBack, onNavigate, onExit,
  } = props;

  const cycleName = ElectionCycle[currentCycle];
  const rule = FRAMEWORK_RULES[currentCycle];
  // The term's target, worked out as the desk shows it
  const { cycleTargetScore, completedRuns, currentTermPoints, previousAttempt } = useGame();
  // Points: older saves have runs without points, worked out from approval alone
  const runPoints = (run: { approvalRating: number; points?: { total: number } }) => run.points?.total ?? termPoints(run.approvalRating, 0).total;
  // After a retry, the better attempt counts
  const bestThisTerm = Math.max(currentTermPoints.total, previousAttempt ? runPoints(previousAttempt) : 0);
  const scoreSoFar = completedRuns.filter((r) => r.cycle !== currentCycle).reduce((s, r) => s + runPoints(r), 0) + bestThisTerm;
  // The calibrated target the polls and election use (not rule.winThresholdScalar)
  const targetScore = cycleTargetScore;
  const profile = getPMProfile(currentCycle);
  const tone = PM_TONES[currentCycle];
  const fullName = profile.name.replace(/^PM\s+/, '');
  const surname = fullName.split(' ').slice(-1)[0];

  const viewW = useSyncExternalStore(subscribeResize, getViewW, () => STAGE_W);
  const viewH = useSyncExternalStore(subscribeResize, getViewH, () => STAGE_H);

  // ── Paging (one page in focus; moving into another spread turns one leaf,
  // forwards or, going back, the same turn in reverse) ──
  const [st, setSt] = useState(0);
  const [turn, setTurn] = useState<{ dir: 1 | -1; from: number }>({ dir: 1, from: 0 });
  // When the last turn's leaf has landed (both halves take 1.6 s): the old spread is then put away
  const [settledKey, setSettledKey] = useState(-1);
  const [turnKey, setTurnKey] = useState(0);
  const [readySt, setReadySt] = useState<number | null>(null);
  const stageShownAt = useRef(0);
  const stageReadyAt = useRef<number | null>(null);

  // Telemetry for the page in focus, exactly as its old stage logged it
  useEffect(() => {
    const openedAt = Date.now();
    stageShownAt.current = openedAt;
    stageReadyAt.current = null;
    const markReady = () => { stageReadyAt.current = Date.now(); setReadySt(st); };
    if (st === 1) track('wellbeing_changes_opened', { cycle: cycleName });
    if (st === 2) track('measure_explainer_opened', { cycle: cycleName });
    const timer = setTimeout(markReady, 0);
    return () => {
      clearTimeout(timer);
      if (st === 1) track('wellbeing_changes_closed', { cycle: cycleName, dwell_ms: Date.now() - openedAt });
      if (st === 2) track('measure_explainer_closed', { cycle: cycleName, dwell_ms: Date.now() - openedAt });
    };
  }, [st, cycleName]);

  const ready = readySt === st;
  const timing = () => {
    const now = Date.now();
    return { msOnStage: now - stageShownAt.current, msAfterUnlock: stageReadyAt.current ? now - stageReadyAt.current : null };
  };
  const go = (n: number) => {
    if (n < 0) { onBack(); return; }
    if (n > LAST || n === st) return;
    if (n > st && !ready) return;
    const t = timing();
    onNavigate(PAGE_STAGES[st], PAGE_STAGES[n], n > st ? 'continue' : 'back', t.msOnStage, t.msAfterUnlock);
    setTurn({ dir: n > st ? 1 : -1, from: st });
    setTurnKey((k) => k + 1);
    setSt(n);
  };
  useEffect(() => {
    const t = setTimeout(() => setSettledKey(turnKey), 1650);
    return () => clearTimeout(t);
  }, [turnKey]);
  const exit = (action: PaperExit) => {
    const t = timing();
    onExit(action, t.msOnStage, t.msAfterUnlock);
  };

  // Pages: 1 = front (right); then spreads (2|3), (4|5)
  const LEFT = 0, RIGHT = 640;
  const spreadOf = (x: number) => (x === 0 ? 0 : Math.ceil(x / 2));
  const cur = spreadOf(st);
  // Turning: the last move crossed into another spread. Forwards, the old right
  // page lifts off its spine and lands as the new left page; backwards, the old
  // left page lifts and lands as the new right page (the same leaf, reversed).
  const fromSpread = spreadOf(turn.from);
  const turning = fromSpread !== cur && settledKey !== turnKey;
  const page = (n: number) => {
    const sp = n === 1 ? 0 : Math.floor(n / 2);
    const side = n % 2 === 1 ? RIGHT : LEFT;
    const old = turning && sp === fromSpread, fresh = turning && sp === cur;
    const lifts = old && side === (turn.dir > 0 ? RIGHT : LEFT);
    const lands = fresh && side === (turn.dir > 0 ? LEFT : RIGHT);
    const anim = lifts ? (turn.dir > 0 ? 'paper-leafF' : 'paper-leafBr') : lands ? (turn.dir > 0 ? 'paper-leafB' : 'paper-leafFr') : '';
    const z = lifts ? 5 : lands ? 4 : fresh ? 2 : old ? 1 : 2;
    const focus = st === 0 ? n === 1 : n === st + 1;
    return {
      key: anim ? `p${n}-turn-${turnKey}` : `p${n}`,
      // text-pretty: no single word left alone on the last line of a paragraph
      className: `paper-page text-pretty ${side === LEFT ? 'paper-pl' : 'paper-pr'} ${anim}`,
      style: { left: side, display: sp === cur || old ? 'flex' : 'none', zIndex: z } as React.CSSProperties,
      dim: focus ? 0 : 0.55,
    };
  };
  const focusSide = st === 0 ? RIGHT : ((st + 1) % 2 === 0 ? LEFT : RIGHT);
  const tx = focusSide === LEFT ? 320 : -320;

  // ── Front page ──
  const finalPoll = makePoll(approvalRating, POLL_HALF_WIDTH_FINAL, pollError);
  const morningPoll = pressSummary ? makePoll(pressSummary.startApproval, POLL_HALF_WIDTH_POLLING_DAY, pollError) : null;

  // Where the photo landed on the stage, for the rally to shrink into
  const photoRef = useRef<HTMLDivElement>(null);
  const [photoAt, setPhotoAt] = useState<{ x: number; y: number } | null>(null);

  // ── The measure's start and end (front page teaser, back page result) ──
  const timelineData = useMemo(() => buildTermTimeline(finalPopulation, currentCycle), [finalPopulation, currentCycle]);
  const startMetric = timelineData[0]?.score || 0;
  const endMetric = timelineData[timelineData.length - 1]?.score || 0;

  // ── p2: what the term did ──
  const cohorts = useMemo(() => computeCohortBreakdown(finalPopulation, currentCycle), [finalPopulation, currentCycle]);
  // Starting life situations, as on the old Wellbeing Changes screen
  const COHORTS = [
    { key: 'improved' as const, label: 'better off', colour: '#1d4ed8' },
    { key: 'stable' as const, label: 'unchanged', colour: '#57534e' },
    { key: 'declined' as const, label: 'worse off', colour: '#b45309' },
  ];
  const SITUATIONS: [string, string][] = [['Struggling', '0–3'], ['Just Getting By', '3–5'], ['Comfortable', '5–8'], ['Thriving', '8–10']];
  // Each citizen's start and end of this term (their ledger), and every measure on both
  const term = useMemo(() => {
    const rows = finalPopulation
      .map((p) => p.historicalLedger.find((l) => l.cycle === currentCycle))
      .filter((l): l is NonNullable<typeof l> => !!l && l.turns.length > 0)
      .map((l) => ({ a: l.turns[0], b: l.turns[l.turns.length - 1] }));
    const mean = (xs: number[]) => (xs.length ? xs.reduce((t, v) => t + v, 0) / xs.length : 0);
    const spread = (xs: number[]): SpreadStats & { bottom: number; sd: number } => {
      const v = [...xs].sort((p, q) => p - q);
      const q = (f: number) => v[Math.min(v.length - 1, Math.floor(f * (v.length - 1)))] ?? 0;
      return { avg: mean(v), min: v[0] ?? 0, max: v[v.length - 1] ?? 0, q1: q(0.25), q3: q(0.75), bottom: v.length ? v.filter((x) => x < 2.5).length / v.length : 0, sd: lsSpread(v) };
    };
    const counts = (xs: number[]) => Array.from({ length: 11 }, (_, i) => xs.filter((x) => Math.round(x) === i).length);
    const scores = (k: 'a' | 'b'): Record<ElectionCycle, number> => ({
      [ElectionCycle.Benthamite]: mean(rows.map((r) => r[k].ls)),
      [ElectionCycle.Rawlsian]: rows.length ? Math.min(...rows.map((r) => r[k].ls)) : 0,
      [ElectionCycle.SocietalUtility]: mean(rows.map((r) => r[k].societalUtility)),
      [ElectionCycle.PersonalUtility]: mean(rows.map((r) => r[k].personalUtility)),
    });
    const startLS = rows.map((r) => r.a.ls), endLS = rows.map((r) => r.b.ls);
    const groups = SITUATIONS.map(([name, band]) => {
      const g = rows.filter((r) => getLifeSituationLabel(r.a.ls) === name);
      return { name, band, n: g.length, d: mean(g.map((r) => r.b.ls - r.a.ls)) };
    });
    return { start: spread(startLS), end: spread(endLS), startCounts: counts(startLS), endCounts: counts(endLS), before: scores('a'), after: scores('b'), groups };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finalPopulation, currentCycle]);
  const unit = blockUnit(Math.max(1, ...term.startCounts, ...term.endCounts));
  // Both charts just tall enough for the tallest column of either, so the blocks can be bigger
  const chartRows = blockRows([...term.startCounts, ...term.endCounts], unit);
  // Blocks as big as fit in about the height the stats panel beside each chart already takes
  const chartBlock = Math.max(10, Math.min(16, Math.floor((132 - 24) / chartRows - 1.5)));
  // The gained / lost bars: full width = 1.5 LS (the largest group change is shown to that scale)
  const groupScale = Math.max(1.5, ...term.groups.map((g) => Math.abs(g.d)));

  // ── Back page: next up ──
  const levelIndex = PM_PROFILES.findIndex((p) => p.cycle === currentCycle);
  // The next candidate's campaign advert (front page strip, page 3 box); none after the last term
  const adFor = PM_PROFILES[levelIndex + 1] ?? null;
  const adTone = adFor ? PM_TONES[adFor.cycle] : null;
  const adName = adFor ? adFor.name.replace(/^PM\s+/, '') : '';
  const adQuote = adFor ? CAMPAIGN_QUOTES[adFor.cycle] : '';

  // ── p3: how the PM was judged ──
  const copy = PAPER_COPY[currentCycle];
  const piece = copy.piece({
    before: term.before[currentCycle], after: term.after[currentCycle],
    improved: cohorts.improved.percentage, declined: cohorts.declined.percentage,
    groups: term.groups, startBottom: term.start.bottom, endBottom: term.end.bottom,
  });
  // The other candidates on this term: L1 hears from the next one; later terms from those before
  const opponents = (levelIndex === 0 ? PM_PROFILES.slice(1, 2) : PM_PROFILES.slice(0, levelIndex)).map((p) => {
    const before = term.before[p.cycle], after = term.after[p.cycle];
    const eps = p.cycle === ElectionCycle.Rawlsian ? 0.05 : 0.005;
    const dir: 'up' | 'down' | 'same' = after - before > eps ? 'up' : before - after > eps ? 'down' : 'same';
    const abbr = FRAMEWORK_RULES[p.cycle].targetMetricAbbreviation;
    const verdict = dir === 'same' ? `${abbr} · no change`
      : p.cycle === ElectionCycle.Rawlsian ? `${abbr} ${dir === 'up' ? '▲' : '▼'} LS ${before.toFixed(1)} → ${after.toFixed(1)}`
      : `${abbr} ${dir === 'up' ? '▲ +' : '▼ −'}${Math.abs(after - before).toFixed(2)}`;
    return { cycle: p.cycle, name: p.name.replace(/^PM\s+/, ''), abbr, dir, verdict, quote: OPPONENT_QUOTES[p.cycle][dir] };
  });

  // ── Front page: what's inside ──
  const teasers = [
    { st: 1, kicker: 'The term in review', head: `What ${surname}’s term did`, dek: `${cohorts.improved.percentage} better off, ${cohorts.declined.percentage} worse off. ${rule.targetMetricAbbreviation} ${endMetric >= startMetric ? 'rose' : 'fell'} from ${startMetric.toFixed(2)} to ${endMetric.toFixed(2)}.` },
    { st: 2, kicker: 'Analysis', head: `How ${surname} was judged`, dek: `What ${rule.targetMetricAbbreviation} rewarded this term, what it missed, and what ${levelIndex === 0 ? 'the next candidate says' : 'the other candidates say'}.` },
    { st: 3, kicker: 'Runners and riders', head: 'Who stands next', dek: 'Your record so far, and the next term.' },
  ];
  // The back cover: Runners and riders (the level select), with this term's result on it
  const runners: RunnerEntry[] = PM_PROFILES.map((p, i) => {
    const r = FRAMEWORK_RULES[p.cycle];
    if (i < levelIndex) {
      const run = completedRuns.find((c) => c.cycle === p.cycle);
      const runWon = (run?.approvalRating ?? 0) >= WIN_THRESHOLD;
      return {
        cycle: p.cycle, status: runWon ? 'won' : 'lost', population: run?.finalPopulation,
        // "line one · line two": the back page shows them on two lines (the measure is named above)
        result: run ? `${runWon ? 'Won' : 'Lost'} · Score ${run.finalScore.toFixed(2)} vs target ${run.targetScore.toFixed(2)}` : 'Played',
        points: run ? runPoints(run) : undefined,
      };
    }
    if (i === levelIndex) {
      // One optional retry per term, won or lost; the better score counts
      return {
        cycle: p.cycle, status: won ? 'won' : 'lost', population: finalPopulation,
        onReplay: canRetry ? () => exit('restart') : undefined,
        replayLabel: won ? 'Replay ↺' : 'Try again ↺',
        points: currentTermPoints.total,
        result: `${won ? 'Re-elected' : 'Voted out'} on ${approvalRating.toFixed(1)}% · Score ${endMetric.toFixed(2)} vs target ${targetScore.toFixed(2)}`,
      };
    }
    if (i === levelIndex + 1) {
      return {
        cycle: p.cycle, status: 'next',
        action: { label: `Start term ${i + 1} ▶`, disabled: !ready, onClick: () => { setPendingStart(p.cycle); exit('next_term'); } },
      };
    }
    return { cycle: p.cycle, status: 'locked' };
  });

  // ── Scale the stage to fit ──
  const scale = Math.min(viewW / STAGE_W, viewH / STAGE_H);
  const offX = (viewW - STAGE_W * scale) / 2;
  const offY = (viewH - STAGE_H * scale) / 2;

  const headline = won ? `${surname.toUpperCase()} HOLDS ON` : `${surname.toUpperCase()} IS OUT`;
  const subline = won
    ? (finalPoll.status === 'Too close to call' ? 'The polls called it a coin toss. The country has given the Prime Minister another term.' : 'The country has given the Prime Minister another term.')
    : (endMetric >= targetScore ? 'The target was met. It wasn’t enough for the voters.' : 'The voters have shown the Prime Minister the door.');
  // How the press conference changed the result, told as a story
  const correctCount = pressSummary ? pressSummary.questions.filter((q) => q.correct).length : 0;
  const asked = pressSummary?.questions.length ?? 0;
  const pressStart = pressSummary?.startApproval ?? approvalRating;
  const pressSwing = approvalRating - pressStart;
  const swungIt = pressStart < WIN_THRESHOLD && approvalRating >= WIN_THRESHOLD;
  const costIt = pressStart >= WIN_THRESHOLD && approvalRating < WIN_THRESHOLD;
  const pressHeadline = swungIt ? 'The press conference won it' : costIt ? 'The press conference cost it' : 'The final press conference';
  const answered = asked === 0 ? 'took no questions'
    : correctCount === asked ? (asked === 1 ? 'got the question right' : asked === 2 ? 'got both questions right' : `got all ${asked} questions right`)
    : correctCount === 0 ? (asked === 1 ? 'got the question wrong' : asked === 2 ? 'got both questions wrong' : `got all ${asked} questions wrong`)
    : `got ${correctCount} of ${asked} questions right`;
  const atCeiling = pressSwing <= 0.05 && correctCount > 0 && pressStart >= 99.95;
  const atFloor = pressSwing >= -0.05 && correctCount < asked && pressStart <= 0.05;
  const swingText = atCeiling ? 'There was no room left to climb: the polls were already as high as they go.'
    : atFloor ? 'There was no further to fall.'
    // No numbers here (Dec 2026): "worth 5 points" read like the game's score
    : pressSwing > 0.05 ? 'The answers won voters over.' : pressSwing < -0.05 ? 'The answers cost votes.' : 'The answers left the vote where it was.';
  const pressStory = morningPoll
    ? `${surname} polled at ${formatPollRange(morningPoll)} moments before the press conference, and ${answered}. ${swingText} The final poll put ${surname} on ${formatPollRange(finalPoll)}.${swungIt ? ` Without those answers, ${surname} would have lost.` : costIt ? ` Before them, ${surname} was on course to win.` : ''}`
    : '';

  // Measure the photo once the paper is laid out (the stage is scaled, so undo that)
  useLayoutEffect(() => {
    const el = photoRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPhotoAt({ x: (r.left - offX) / scale, y: (r.top - offY) / scale });
    // Measured once, when the paper lands
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[9999] overflow-hidden desk-wood">
      <div className="absolute left-0 top-0 origin-top-left" style={{ width: STAGE_W, height: STAGE_H, transform: `translate(${offX}px, ${offY}px) scale(${scale})` }}>
        <div style={abs({ left: 80, top: 14, width: 1280, height: 830, perspective: 2800, transform: `translateX(${tx}px)`, transition: 'transform 1.6s cubic-bezier(.45,0,.3,1)' })}>

          {/* ── Front page: the result and the press conference ── */}
          {(() => { const p = page(1); return (
            <div key={p.key} className={p.className} style={p.style}>
              <div className="shrink-0 flex flex-col items-center gap-1 border-b-4 border-double border-stone-900 pb-2">
                <div className="w-full flex justify-between paper-cap whitespace-nowrap"><span>Morning edition</span><span>The morning after the vote</span><span>Page 1</span></div>
                <span className="font-display font-black italic text-[46px] leading-none tracking-tight whitespace-nowrap">The Daily Ledger</span>
              </div>
              <div className="shrink-0 flex flex-col gap-1.5">
                <span className="font-display font-black text-[54px] leading-[.95]" style={{ color: won ? '#15803d' : '#b91c1c' }}>{headline}</span>
                <span className="font-display italic font-bold text-[17px] text-stone-600">{subline}</span>
              </div>
              <div className="grid grid-cols-[312px_1fr] gap-4 flex-1 min-h-0">
                <div className="flex flex-col gap-2 min-h-0">
                  {/* The photo: the rally (or the exit from No. 10), in newsprint */}
                  <div ref={photoRef} className="relative shrink-0 overflow-hidden" style={{ width: PHOTO.w, height: PHOTO.h, filter: 'saturate(.55) sepia(.25) contrast(1.05)' }}>
                    <div style={abs({ left: 0, top: 0, width: STAGE_W, height: STAGE_H, transform: `scale(${PHOTO.w / STAGE_W})`, transformOrigin: '0 0' })}>
                      {won ? <RallyPicture cycle={currentCycle} surname={surname} slogan={profile.slogan} /> : <ExitPicture cycle={currentCycle} />}
                    </div>
                  </div>
                  <span className="text-[11.5px] text-stone-600">{won ? `${fullName} celebrates with supporters as the result comes in.` : `${fullName} leaves No. 10 after the count.`}</span>
                  <div className="border-[3px] border-stone-900 px-3 pt-2 pb-3 flex flex-col gap-2">
                    <div className="flex justify-between items-baseline gap-2"><span className="paper-cap whitespace-nowrap">The result</span><span className="font-display font-black text-[32px] leading-none" style={{ color: won ? '#15803d' : '#b91c1c' }}>{approvalRating.toFixed(1)}%</span></div>
                    <div className="relative h-[18px] bg-[#e7dfcb]">
                      <div style={abs({ left: 0, top: 0, bottom: 0, width: `${Math.min(100, approvalRating)}%`, background: won ? '#15803d' : '#b91c1c' })} />
                      <div style={abs({ left: `${WIN_THRESHOLD}%`, top: -6, bottom: -6, borderLeft: '3px solid #1c1917' })} />
                    </div>
                    <span className="text-[12px] text-stone-700">Approval on the night · 51% needed to win</span>
                  </div>
                  {pressSummary && (
                    <div className="flex flex-col gap-1 pt-1">
                      <span className="font-display font-black text-[19px] leading-tight">{pressHeadline}</span>
                      <p className="m-0 text-[14.5px] leading-snug text-stone-800">{pressStory}</p>
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-2 border-l border-stone-900 pl-3.5 min-h-0">
                  <span className="paper-cap">Also inside</span>
                  {teasers.map((t) => (
                    <button
                      key={t.st}
                      type="button"
                      onClick={() => go(t.st)}
                      className="paper-tease text-left border-t-2 border-stone-900 px-1.5 pt-2 pb-2.5 flex flex-col gap-1"
                    >
                      <span className="flex justify-between items-baseline gap-2"><span className="paper-cap paper-tease-sub" style={{ color: tone.dark }}>{t.kicker}</span><span className="paper-cap">p{t.st + 1}</span></span>
                      <span className="font-display font-black text-[20px] leading-tight">{t.head}</span>
                      <span className="paper-tease-sub text-[14px] leading-snug text-stone-700">{t.dek}</span>
                    </button>
                  ))}
                </div>
              </div>
              {/* Advertisement along the foot: the next candidate */}
              {adFor && adTone && (
                <div className="shrink-0 flex justify-between items-center px-3 py-1.5 text-white" style={{ background: adTone.dark }}>
                  <span className="paper-cap opacity-75">Advertisement</span>
                  <span className="font-display font-black text-[18px] tracking-[.04em] uppercase">{adName} · {adFor.slogan}</span>
                  <span className="paper-cap opacity-75">Next term</span>
                </div>
              )}
              <div className="paper-dim" style={{ opacity: p.dim }} />
            </div>
          ); })()}

          {/* ── p2: what the term did (the country at the start and end; who gained and who lost) ── */}
          {(() => { const p = page(2); return (
            <div key={p.key} className={p.className} style={{ ...p.style, gap: 10 }}>
              <div className="flex justify-between border-b-2 border-stone-900 pb-1"><span className="paper-cap">p2</span><span className="paper-cap">The term in review</span></div>
              <span className="font-display font-black text-[36px] leading-[.95]">What {surname}’s term did</span>
              {[
                { label: 'Life satisfaction · start of term', s: term.start, counts: term.startCounts, ghost: null, prev: undefined },
                { label: 'Life satisfaction · end of term', s: term.end, counts: term.endCounts, ghost: term.startCounts, prev: term.start },
              ].map((c) => (
                <div key={c.label} className="grid grid-cols-[minmax(0,1fr)_190px] gap-4 border-t-2 border-stone-900 pt-1.5">
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="paper-cap text-stone-500">{c.label}</span>
                    <BlockHistogram counts={c.counts} ghost={c.ghost} unit={unit} stats={c.s} block={chartBlock} rows={chartRows} axisTitle={false} />
                  </div>
                  <StatsPanel s={c.s} prev={c.prev} />
                </div>
              ))}
              <span className="font-display font-black text-[22px] leading-tight border-t-2 border-stone-900 pt-1.5">Who gained and who lost</span>
              <div className="flex gap-[18px] flex-wrap items-baseline -mt-1.5 leading-none">
                {COHORTS.map(({ key, label, colour }) => (
                  <span key={key}>
                    <span className="font-display font-black text-[24px] leading-none" style={{ color: colour }}>{cohorts[key].percentage}</span>{' '}
                    <span className="paper-cap">{label}</span>
                  </span>
                ))}
              </div>
              <div className="flex flex-col">
                <div className="grid grid-cols-[148px_minmax(0,1fr)_64px] gap-2.5 border-b-2 border-stone-900 pb-0.5">
                  <span className="paper-cap">Started the term</span><span className="paper-cap text-center">◀ lost · gained ▶</span><span className="paper-cap text-right">Change</span>
                </div>
                {term.groups.map((g) => {
                  const col = g.d > 0.05 ? '#1d4ed8' : g.d < -0.05 ? '#b45309' : '#57534e';
                  const w = `${(Math.abs(g.d) / groupScale) * 50}%`;
                  return (
                    <div key={g.name} className="grid grid-cols-[148px_minmax(0,1fr)_64px] gap-2.5 items-center border-b border-stone-400 py-0.5">
                      <span className="text-[14px]"><span className="font-bold">{g.name}</span> <span className="text-[12px] text-stone-600">LS {g.band}</span></span>
                      <div className="relative h-[18px]">
                        {g.n > 0 && Math.abs(g.d) > 0.05 && (
                          <div className="absolute top-[3px] bottom-[3px]" style={{ background: col, width: w, ...(g.d > 0 ? { left: '50%' } : { right: '50%' }) }} />
                        )}
                        <div className="absolute left-1/2 top-0 bottom-0 border-l-[1.5px] border-stone-900" />
                      </div>
                      <span className="text-[13.5px] font-bold text-right" style={{ color: col }}>
                        {g.n === 0 ? '–' : `${g.d > 0.05 ? '+' : g.d < -0.05 ? '−' : '±'}${Math.abs(g.d).toFixed(1)} LS`}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="paper-dim" style={{ opacity: p.dim }} />
            </div>
          ); })()}

          {/* ── p3: how the PM was judged (the measure's trade-off; the other candidates' measures) ── */}
          {(() => { const p = page(3); return (
            <div key={p.key} className={p.className} style={{ ...p.style, gap: 10 }}>
              <div className="flex justify-between border-b-2 border-stone-900 pb-1"><span className="paper-cap">Analysis</span><span className="paper-cap">p3</span></div>
              <span className="paper-cap" style={{ color: tone.dark }}>{JUDGED[currentCycle].approach}</span>
              <span className="font-display font-black text-[38px] leading-[.95] -mt-1">How {surname} was judged</span>
              <p className="m-0 text-[15.5px] leading-snug">{surname}’s score was the <strong>{rule.targetMetricName}</strong>: {copy.what}</p>
              <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4 items-center border-[3px] border-stone-900 px-3.5 py-2">
                <div className="flex flex-col gap-0.5">
                  <span className="paper-cap">{rule.targetMetricAbbreviation} this term</span>
                  <span className="font-display font-black text-[28px] leading-none lining-nums tabular-nums">{startMetric.toFixed(2)} → {endMetric.toFixed(2)}</span>
                </div>
                <div className="flex flex-col gap-0.5 text-right">
                  <span className="text-[15px] font-bold" style={{ color: endMetric >= startMetric ? '#1d4ed8' : '#b45309' }}>{endMetric >= startMetric ? '▲ +' : '▼ −'}{Math.abs(endMetric - startMetric).toFixed(2)}</span>
                  <span className="text-[13px] text-stone-700">Target {targetScore.toFixed(2)} · {endMetric >= targetScore ? 'met' : 'missed'}</span>
                </div>
              </div>
              {/* The economist's piece: what the measure rewarded and missed, with this term's numbers */}
              <div className="flex flex-col gap-1.5 border-t-4 border-double border-stone-900 pt-1.5">
                <div className="flex justify-between items-baseline"><span className="paper-cap">Analysis · the trade-off</span><span className="paper-cap text-stone-500">By our Economics Editor</span></div>
                <span className="font-display font-black text-[23px] leading-[1.1]">{piece.head}</span>
                <div className="grid grid-cols-[minmax(0,1fr)_26px_minmax(0,1fr)]">
                  <div className="flex flex-col gap-1 border-t-4 border-[#15803d] px-2.5 py-2" style={{ background: 'rgba(21,128,61,.12)' }}>
                    <span className="paper-cap text-[#15803d]">{rule.targetMetricAbbreviation} rewarded</span>
                    <span className="font-display font-black text-[23px] leading-none text-[#15803d]">{piece.gainBig}</span>
                    <span className="text-[13.5px] leading-snug">{piece.gainText}</span>
                  </div>
                  <div className="flex items-center justify-center"><span className="font-display font-black text-[20px]">⇄</span></div>
                  <div className="flex flex-col gap-1 border-t-4 border-[#b91c1c] px-2.5 py-2" style={{ background: 'rgba(185,28,28,.10)' }}>
                    <span className="paper-cap text-[#b91c1c]">{rule.targetMetricAbbreviation} missed</span>
                    <span className="font-display font-black text-[23px] leading-none text-[#b91c1c]">{piece.lossBig}</span>
                    <span className="text-[13.5px] leading-snug">{piece.lossText}</span>
                  </div>
                </div>
              </div>
              {/* The approach's pros and cons (shared wording with the wiki) */}
              <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 items-center border-t-4 border-double border-stone-900 pt-2">
                <span className="paper-cap text-white px-2 py-1 text-center bg-[#15803d]">For</span>
                <span className="font-display font-black text-[16px] leading-tight">{MEASURES[MEASURE_OF[currentCycle]].pro}</span>
                <span className="paper-cap text-white px-2 py-1 text-center bg-[#b91c1c]">Against</span>
                <span className="font-display font-black text-[16px] leading-tight">{MEASURES[MEASURE_OF[currentCycle]].con}</span>
              </div>
              {/* The other candidates' measures on this same term, then the next candidate's advert as the
                  page's footer (Dec 2026: For / Against moved above them) */}
              <div className="mt-auto flex flex-col gap-2.5">
              <div className="flex flex-col mt-0.5">
                <span className="paper-cap border-b-2 border-stone-900 pb-0.5">{opponents.length > 1 ? 'The other candidates say' : levelIndex === 0 ? 'Their opponent says' : 'Their predecessor says'}</span>
                {opponents.map((o) => {
                  const c = PM_TONES[o.cycle].dark;
                  const vc = o.dir === 'up' ? '#1d4ed8' : o.dir === 'down' ? '#b45309' : '#57534e';
                  return (
                    <div key={o.cycle} className="grid grid-cols-[34px_minmax(0,1fr)_auto] gap-2.5 items-center border-b border-stone-400 py-1.5">
                      <div className="w-[34px] h-[34px] rounded-full flex items-center justify-center text-white" style={{ background: c }}>
                        <span className="paper-cap tracking-[.04em]">{o.name.split(' ').map((w) => w[0]).join('')}</span>
                      </div>
                      <div className="flex flex-col gap-px min-w-0">
                        <span className="text-[13.5px] leading-snug italic">“{boldParts(o.quote)}”</span>
                        <span className="paper-cap text-[10px]" style={{ color: c }}>{o.name} · judged on {o.abbr}</span>
                      </div>
                      <span className="text-[12.5px] font-bold whitespace-nowrap text-right" style={{ color: vc }}>{o.verdict}</span>
                    </div>
                  );
                })}
              </div>
              {/* Room to spare (one or two opponents): the next candidate's advert */}
              {adFor && adTone && opponents.length < 3 && (
                <div className="flex gap-4 items-center px-4 py-3 text-white" style={{ background: adTone.dark }}>
                  <div className="relative w-[60px] h-[74px] shrink-0 overflow-hidden" style={{ background: adTone.color }}>
                    <div style={abs({ left: (60 - 90 * 0.65) / 2, top: 7 })}><PMFigure cycle={adFor.cycle} scale={0.65} /></div>
                  </div>
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="paper-cap opacity-75">Advertisement · paid for by the {adName.split(' ').slice(-1)[0]} campaign</span>
                    <span className="font-display font-black text-[24px] leading-none uppercase">{adFor.slogan}</span>
                    <span className="text-[13.5px] leading-snug opacity-90">“{adQuote}”</span>
                    <span className="text-[12.5px] leading-snug opacity-80">{adName}, standing next term.</span>
                  </div>
                </div>
              )}
              </div>
              <div className="paper-dim" style={{ opacity: p.dim }} />
            </div>
          ); })()}

          {/* ── Back cover: Runners and riders (the level select) ── */}
          {(() => { const p = page(4); return (
            <div key={p.key} className={p.className} style={p.style}>
              <RunnersAndRiders
                entries={runners}
                resultsSoFar={levelIndex + 1}
                score={scoreSoFar}
                note={SHOW_POINTS ? (
                  `This term: ${pointsBreakdown(currentTermPoints)}.` +
                  (previousAttempt ? ` Your first attempt scored ${formatPoints(runPoints(previousAttempt))}; the better one counts.`
                    : canRetry ? ` You can play this term once more: the better score counts.` : '')
                ) : canRetry ? 'You can play this term once more if you like.' : undefined}
                footer={isFinalCycle ? (
                  <button
                    type="button"
                    onClick={() => { setPendingStart('final'); exit('finish_game'); }}
                    disabled={!ready}
                    className="paper-btn shrink-0 bg-[#d6b25e] text-stone-900 py-3 font-black text-[14px] tracking-[.06em] uppercase disabled:opacity-50"
                  >
                    All four terms played · Finish game ▶
                  </button>
                ) : undefined}
              />
              <div className="paper-dim" style={{ opacity: p.dim }} />
            </div>
          ); })()}
        </div>

        {/* Page controls */}
        <div style={abs({ left: 0, right: 0, bottom: 8, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 10, zIndex: 50 })}>
          <button type="button" onClick={() => go(st - 1)} className="text-[13px] font-extrabold text-[#f5e9d6] bg-black/50 rounded-lg px-3.5 py-2 cursor-pointer disabled:opacity-30 disabled:cursor-default">{st === 0 ? '‹ Election night' : '‹ Back'}</button>
          <span className="text-[13px] font-extrabold text-[#f5e9d6] bg-black/50 rounded-lg px-3.5 py-2">Page {st + 1} of {LAST + 1}</span>
          {st < LAST && (
            <button type="button" onClick={() => go(st + 1)} disabled={!ready} className="text-[13px] font-black text-stone-900 bg-[#d6b25e] rounded-lg px-4 py-2 cursor-pointer disabled:opacity-30 disabled:cursor-default">
              {['Open the paper', 'Next page', 'Close the paper'][st]} ›
            </button>
          )}
        </div>

        {/* From the rally: the scene shrinks into the front-page photo */}
        {fromRally && won && (
          <motion.div
            initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
            animate={photoAt ? { x: photoAt.x, y: photoAt.y, scale: PHOTO.w / STAGE_W, opacity: [1, 1, 0] } : { x: 0, y: 0, scale: 1, opacity: 1 }}
            transition={{ duration: 1.4, ease: [0.5, 0, 0.2, 1], opacity: { duration: 1.9, times: [0, 0.74, 1] } }}
            style={abs({ left: 0, top: 0, width: STAGE_W, height: STAGE_H, transformOrigin: '0 0', pointerEvents: 'none', zIndex: 60 })}
          >
            <RallyPicture cycle={currentCycle} surname={surname} slogan={profile.slogan} />
          </motion.div>
        )}
      </div>
    </div>,
    document.body,
  );
}

type PieceData = {
  before: number; after: number; improved: string; declined: string;
  groups: { name: string; n: number; d: number }[]; startBottom: number; endBottom: number;
};
type Piece = { head: string; gainBig: string; gainText: string; lossBig: string; lossText: string };
const signed = (v: number, dp = 2) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(dp)}`;
const pct = (v: number) => `${Math.round(v * 100)}%`;
const group = (d: PieceData, name: string) => d.groups.find((g) => g.name === name);
/** The group (with anyone in it) that did worst this term. */
const worstGroup = (d: PieceData) => d.groups.filter((g) => g.n > 0).reduce((a, b) => (b.d < a.d ? b : a));

/** p3, per measure: what it is and the economist's trade-off piece (from this term's numbers). The For / Against lines come from the shared wording (MEASURES). */
const PAPER_COPY: Record<ElectionCycle, { what: string; piece: (d: PieceData) => Piece }> = {
  [ElectionCycle.Benthamite]: {
    what: 'everyone’s life satisfaction added up and divided by the number of people.',
    piece: (d) => {
      const w = worstGroup(d);
      return {
        head: d.after < d.before ? 'A term that lowered the average' : parseFloat(d.declined) > 0 ? 'Gains for many, paid for by some' : 'Gains across the board',
        gainBig: `${signed(d.after - d.before)} average`,
        gainText: `${d.improved} of citizens ended the term better off. Every point gained counted the same, whoever gained it.`,
        lossBig: `${d.declined} worse off`,
        lossText: `${w.d < -0.05 ? `The ${w.name.toLowerCase()} lost ${Math.abs(w.d).toFixed(1)} LS on average.` : `The ${w.name.toLowerCase()} gained least (${signed(w.d, 1)} LS).`} Maximise counts a point lost at the bottom no more than a point gained at the top.`,
      };
    },
  },
  [ElectionCycle.Rawlsian]: {
    what: 'the single lowest life satisfaction anyone in the country has.',
    piece: (d) => ({
      head: d.after - d.before > 0.05 ? 'The floor rose; nothing else counted' : d.before - d.after > 0.05 ? 'The floor fell' : 'The floor didn’t move, so nothing else counted',
      gainBig: `LS ${d.before.toFixed(1)} → ${d.after.toFixed(1)}`,
      gainText: 'Only the single worst-off citizen moves this score. Lift them, and the score rises.',
      lossBig: `${d.improved} better off`,
      lossText: 'Every gain above the very bottom counted for nothing, however large, and however many people got it.',
    }),
  },
  [ElectionCycle.SocietalUtility]: {
    what: 'how people judge the country’s spread of life satisfaction when deciding for others.',
    piece: (d) => {
      const low = group(d, 'Struggling'), top = group(d, 'Thriving');
      return {
        head: d.after >= d.before ? 'Gains at the bottom paid off' : 'Too little for those at the bottom',
        gainBig: low && low.n > 0 ? `${signed(low.d, 1)} LS, the struggling` : `${pct(d.endBottom)} at LS 0–2`,
        gainText: 'Deciding for others, citizens weigh a gain at the bottom far more heavily than a gain at the top.',
        lossBig: top && top.n > 0 ? `${signed(top.d, 1)} LS, the thriving` : `${d.improved} better off`,
        lossText: 'Gains near the top count for little under Intermediate Safety Net, however many people get them.',
      };
    },
  },
  [ElectionCycle.PersonalUtility]: {
    what: 'how much people value a gain in their own lives, from the risks they would take for themselves.',
    piece: (d) => ({
      head: d.after < d.before ? 'Not enough gained to count' : d.endBottom > d.startBottom ? 'Many gained; a few were left behind' : 'Gains spread widely',
      gainBig: `${d.improved} better off`,
      gainText: 'For their own lives, people value a point more the lower they start, but many gains further up still add up.',
      lossBig: `${pct(d.endBottom)} at LS 0–2`,
      lossText: `${d.endBottom > d.startBottom ? 'More citizens now sit at the bottom.' : 'Some citizens still sit at the bottom.'} Under Light Safety Net, enough gains elsewhere can outweigh them.`,
    }),
  },
};

/** **Bold** in a quote: the key point, in heavier type so it stands out on the page. */
function boldParts(text: string): React.ReactNode {
  return text.split('**').map((part, i) => (i % 2 ? <b key={i} className="font-extrabold">{part}</b> : part));
}

/** What each candidate says about another term, by whether their own measure rose, fell or stayed put.
 *  The key point is in **bold**. */
const OPPONENT_QUOTES: Record<ElectionCycle, Record<'up' | 'down' | 'same', string>> = {
  [ElectionCycle.Benthamite]: {
    up: '**Most people are better off** than when this term began. That’s a good term.',
    same: 'The country as a whole is **no better off** than when this term began.',
    down: '**Most people are worse off.** The country has gone backwards.',
  },
  [ElectionCycle.Rawlsian]: {
    up: '**The worst-off are a little better off.** That’s what matters.',
    same: '**The worst-off are still struggling.** What is being done to protect the most vulnerable?',
    down: '**The worst-off are worse off than ever.** A country should be judged by how it treats the people at the bottom.',
  },
  [ElectionCycle.SocietalUtility]: {
    up: '**Those at the bottom were lifted.** Choosing for the whole country, that’s what people want.',
    same: '**Little changed for those at the bottom.** Choosing for the whole country, that’s not enough.',
    down: '**More people have been pushed towards the bottom.** Choosing for the whole country, nobody would sign up for that.',
  },
  [ElectionCycle.PersonalUtility]: {
    // Not "by their own standards" (supervisor, 8 Dec): the measure uses one shared curve.
    up: 'Judged the way people weigh their own lives, **the country is better off.** That’s what counts.',
    same: 'Judged the way people weigh their own lives, **the country is no better off.**',
    down: 'Judged the way people weigh their own lives, **the country is worse off.**',
  },
};

/** p2: the numbers beside each chart. The end of term also shows the change since the start. */
function StatsPanel({ s, prev }: { s: SpreadStats & { bottom: number; sd: number }; prev?: SpreadStats & { bottom: number; sd: number } }) {
  const row = (name: string, value: string, d?: number, opts: { goodUp?: boolean; eps?: number; fmt?: (x: number) => string } = {}) => {
    const { goodUp = true, eps = 0.005, fmt = (x: number) => x.toFixed(2) } = opts;
    let change: React.ReactNode = null;
    if (d !== undefined) {
      if (Math.abs(d) < eps) change = <span className="text-[12px] font-bold text-stone-500">–</span>;
      else {
        const good = d > 0 === goodUp;
        change = <span className="text-[12px] font-bold" style={{ color: good ? '#1d4ed8' : '#b45309' }}>{d > 0 ? '▲' : '▼'} {fmt(Math.abs(d))}</span>;
      }
    }
    return (
      <div className="flex justify-between items-baseline gap-1.5 border-b border-stone-400 py-1">
        <span className="text-[13px]">{name}</span>
        <span className="flex gap-1.5 items-baseline"><span className="font-display font-black text-[17px] lining-nums tabular-nums">{value}</span>{change}</span>
      </div>
    );
  };
  return (
    // Dec 2026: cut to three rows (supervisor: page 2 had too much detail).
    <div className="flex flex-col justify-center min-w-0">
      {row('Average', `LS ${s.avg.toFixed(2)}`, prev && s.avg - prev.avg)}
      {row('Worst-off', `LS ${s.min.toFixed(1)}`, prev && s.min - prev.min, { eps: 0.05, fmt: (x) => x.toFixed(1) })}
      {/* Inequality as a word, with an arrow when it changed (▲ more unequal) */}
      {(() => {
        const sd = s.sd, d = prev ? sd - prev.sd : 0;
        const changed = prev !== undefined && Math.abs(d) >= SPREAD_EPS;
        return (
          <div className="flex justify-between items-baseline gap-1.5 border-b border-stone-400 py-1">
            <span className="text-[13px]">Inequality</span>
            <span className="flex gap-1.5 items-baseline">
              <span className="font-display font-black text-[17px]">{inequalityWord(sd)}</span>
              {prev !== undefined && (changed
                ? <span className="text-[12px] font-bold" style={{ color: d > 0 ? '#b45309' : '#1d4ed8' }}>{d > 0 ? '▲' : '▼'}</span>
                : <span className="text-[12px] font-bold text-stone-500">–</span>)}
            </span>
          </div>
        );
      })()}
    </div>
  );
}

/** Each candidate's line on the stump, for their advert. */
const CAMPAIGN_QUOTES: Record<ElectionCycle, string> = {
  [ElectionCycle.Benthamite]: 'Every citizen counts the same.',
  [ElectionCycle.Rawlsian]: 'You judge a country by how it treats the person at the bottom.',
  [ElectionCycle.SocietalUtility]: 'It’s not just about you, it’s about all of us.',
  [ElectionCycle.PersonalUtility]: 'Only you know what a good life looks like for you.',
};

/** The victory rally as a still picture (the front-page photo), drawn at 1440 × 900. */
function RallyPicture({ cycle, surname, slogan }: { cycle: ElectionCycle; surname: string; slogan: string }) {
  const tone = PM_TONES[cycle];
  return (
    <div style={abs({ inset: 0, background: 'linear-gradient(180deg, #0b1023, #111a35)', overflow: 'hidden' })}>
      <div style={abs({ left: 0, right: 0, top: 0, height: 26, background: '#111827' })} />
      {[160, 350, 540, 720, 900, 1090, 1280].map(x => (
        <div key={x} style={abs({ left: x - 130, top: 18, width: 260, height: 640, clipPath: 'polygon(46% 0, 54% 0, 100% 100%, 0 100%)', background: 'linear-gradient(180deg, rgba(191,219,254,.22), rgba(191,219,254,0))' })} />
      ))}
      <div style={abs({ left: 180, right: 180, top: 80, height: 400, background: `linear-gradient(180deg, ${tone.color}, ${tone.dark})`, borderRadius: 6, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start', paddingTop: 22, gap: 6 })}>
        <span style={{ fontSize: 140, fontWeight: 900, lineHeight: 0.85, textTransform: 'uppercase', color: 'rgba(255,255,255,.95)' }}>{surname}</span>
        <span style={{ fontSize: 40, fontWeight: 800, letterSpacing: '.24em', textTransform: 'uppercase', color: 'rgba(255,255,255,.8)' }}>{slogan}</span>
      </div>
      <div style={abs({ left: 0, right: 0, top: 520, height: 40, background: '#1e293b', borderTop: `4px solid ${tone.color}` })} />
      <div style={abs({ left: 0, right: 0, top: 560, bottom: 0, background: '#0b1023' })} />
      <div style={abs({ left: 720 - (90 * 2.6) / 2, top: 250 })}><PMFigure cycle={cycle} scale={2.6} pose="cheering" legs /></div>
      <div style={abs({ left: 600, top: 430, width: 240, height: 130, background: tone.color, clipPath: 'polygon(0 0, 100% 0, 94% 100%, 6% 100%)', borderTop: '12px solid #e2e8f0', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 36, fontWeight: 900, textTransform: 'uppercase', color: '#ffffff' })}>{surname}</div>
      {Array.from({ length: 15 }, (_, i) => {
        const s = 78 + (i % 3) * 12;
        return (
          <div key={i} style={abs({ left: -20 + i * 100 + (i % 2) * 18, top: 700 + (i % 3) * 22, width: s, height: 400 })}>
            {i % 4 === 1 && (
              <div style={abs({ left: s * 0.6, top: -110, width: 4, height: 130, background: '#cbd5e1', transform: `rotate(${i % 2 ? -8 : 8}deg)` })}>
                <div style={abs({ left: 4, top: 0, width: 70, height: 44, background: i % 2 ? tone.color : '#ffffff' })} />
              </div>
            )}
            <div style={abs({ left: 0, top: 0, width: s, height: s, borderRadius: '50%', background: '#05070f' })} />
            <div style={abs({ left: -s * 0.35, top: s * 0.8, width: s * 1.7, height: 300, borderRadius: '60px 60px 0 0', background: '#05070f' })} />
          </div>
        );
      })}
      {Array.from({ length: 36 }, (_, i) => (
        <div key={i} style={abs({ left: (i * 211) % STAGE_W, top: (i * 97) % 640, width: 8 + (i % 3) * 3, height: 14 + (i % 4) * 3, background: [tone.color, tone.light, '#ffffff', '#facc15'][i % 4], transform: `rotate(${(i * 47) % 180}deg)` })} />
      ))}
    </div>
  );
}

/** A lost term's photo: the PM leaving No. 10, drawn at 1440 × 900. */
function ExitPicture({ cycle }: { cycle: ElectionCycle }) {
  return (
    <div style={abs({ inset: 0, background: '#2f2a26', overflow: 'hidden', filter: 'grayscale(1)' })}>
      <div style={abs({ left: 0, right: 0, top: 0, height: 640, background: 'repeating-linear-gradient(0deg, rgba(10,6,4,.55) 0 2px, transparent 2px 28px), repeating-linear-gradient(90deg, rgba(10,6,4,.4) 0 2px, transparent 2px 64px), linear-gradient(180deg, #2a201b, #3b2b23 70%, #2a201b)' })} />
      <div style={abs({ left: 600, top: 40, width: 240, height: 560, background: '#e7e5e4', borderRadius: '120px 120px 0 0' })} />
      <div style={abs({ left: 616, top: 166, width: 208, height: 434, background: '#111318' })} />
      <div style={abs({ left: 0, right: 0, top: 600, bottom: 0, background: '#1c1b1a' })} />
      <div style={abs({ left: 420, top: 300 })}><PMFigure cycle={cycle} scale={2.4} legs /></div>
      {Array.from({ length: 9 }, (_, i) => (
        <div key={i} style={abs({ left: -40 + i * 180, top: 720 + (i % 2) * 30, width: 150, height: 300, borderRadius: '75px 75px 0 0', background: '#0a0a0a' })} />
      ))}
    </div>
  );
}