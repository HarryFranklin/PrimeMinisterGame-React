import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { motion } from 'framer-motion';
import { ElectionCycle, type CompletedRun, type TurnHistory } from '../../utils/types';
import { FRAMEWORK_RULES } from '../../utils/frameworkRules';
import { getPMProfile, PM_PROFILES } from '../../utils/pmProfiles';
import { PM_TONES } from '../desk/deskTheme';
import { JUDGED } from '../paper/RunnersAndRiders';
import MeasureScale from '../paper/MeasureScale';
import PMFigure from './ElectionModal/PMFigure';
import { useGame } from '../../context/GameStateContext';
import { useTypewriter } from '../../hooks/useTypewriter';
import { track } from '../../client/telemetry';
import { useTypewriterTelemetry, useDwellTimer } from '../../client/hooks';
import { WIN_THRESHOLD } from '../../utils/polls';
import { MIN_TIMES, readMs, useMinDwell, waitLabel } from '@study';

interface BriefingModalProps {
  currentCycle: ElectionCycle;
  onAcknowledge: () => void;
}

/**
 * The new-term memo. The desk is dimmed and a memo from the PM's office is passed
 * across it, typing out as soon as it lands. Clicking the memo while it types
 * finishes the text; clicking once it's finished puts it aside and the term begins.
 * On a retry, "Skip briefing" is offered as before.
 *
 * Telemetry as before: briefing_opened, briefing_envelope_opened (now fires when the
 * memo lands and starts typing; there's nothing to open), briefing_metric_definition_clicked,
 * briefing_text_skipped, briefing_proceeded.
 */
const TYPE_SPEED = 25;

/** Retry memo: one practical tip per measure. */
const RETRY_TIPS: Record<ElectionCycle, string> = {
  [ElectionCycle.Benthamite]: 'Every point counts the same, whoever gets it. Look for the bill that moves the most people up, by the most, and the fewest down.',
  [ElectionCycle.Rawlsian]: 'Only the lowest score counts. Watch the faces furthest to the left: a bill that lifts them beats anything for everyone else, and one that pushes anyone lower costs you.',
  [ElectionCycle.SocietalUtility]: 'A point near the bottom counts far more than a point near the top. Lifting people out of the low scores beats bigger gains for people already doing well.',
  [ElectionCycle.PersonalUtility]: 'A point near the bottom still counts for more, but less so than last term. A big lift for many people in the middle can now be worth it.',
};

/** The retry memo: how the first attempt went, what this measure rewards, a
 * tip, and the best and worst bills of the first attempt. */
function retryMemo(cycle: ElectionCycle, run: CompletedRun, abbr: string): string {
  const metricOf = (h: TurnHistory) => h.metricScore ?? h.lsAverage;
  const days = run.enactedLegislation
    .filter((h) => h.enactedPolicyName && h.enactedPolicyId)
    .map((h) => {
      const prev = run.enactedLegislation.find((x) => x.turn === h.turn - 1);
      return { name: h.enactedPolicyName as string, delta: prev ? metricOf(h) - metricOf(prev) : 0 };
    });
  const fmt = (d: number) => `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(2)} ${abbr}`;
  let billsLine = '';
  if (days.length > 1) {
    const best = days.reduce((a, b) => (b.delta > a.delta ? b : a));
    const worst = days.reduce((a, b) => (b.delta < a.delta ? b : a));
    billsLine = `\n\nLast time, your best bill was ${best.name} (${fmt(best.delta)}) and your weakest was ${worst.name} (${fmt(worst.delta)}).`;
  }
  const result = run.approvalRating >= WIN_THRESHOLD ? 're-elected' : 'voted out';
  return `Dear PM,\n\nLast time you were ${result} on ${run.approvalRating.toFixed(1)}%. The better of your two terms is the one that counts.\n\n${RETRY_TIPS[cycle]} Before you sign a bill, preview it and watch who moves, and where.${billsLine}`;
}
// So the click that finishes the text can't also put the memo aside
const PROCEED_DELAY_MS = 400;

const STAGE_W = 1440;
const STAGE_H = 900;
const subscribeResize = (cb: () => void) => {
  window.addEventListener('resize', cb);
  return () => window.removeEventListener('resize', cb);
};
const getViewW = () => window.innerWidth;
const getViewH = () => window.innerHeight;

export default function BriefingModal({ currentCycle, onAcknowledge }: BriefingModalProps) {
  const rule = FRAMEWORK_RULES[currentCycle];
  const profile = getPMProfile(currentCycle);
  const tone = PM_TONES[currentCycle];
  const judged = JUDGED[currentCycle];
  const term = PM_PROFILES.findIndex((p) => p.cycle === currentCycle) + 1;
  const name = profile.name.replace(/^PM\s+/, '');
  const { cycleAttempts, previousAttempt } = useGame();

  const [open, setOpen] = useState(false);
  const [showDefinition, setShowDefinition] = useState(false);
  const [canProceed, setCanProceed] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const isRetryingTerm = cycleAttempts > 1;
  const cycleKey = ElectionCycle[currentCycle];

  // The office name is on the letterhead now, so the typed text starts at "Dear PM"
  // On a retry the memo is about the first attempt instead of the full briefing
  const briefingText = isRetryingTerm && previousAttempt
    ? retryMemo(currentCycle, previousAttempt, rule.targetMetricAbbreviation)
    : `Dear PM,\n\n${rule.briefingText}`;
  const tw = useTypewriterTelemetry(briefingText);
  const dwell = useDwellTimer();
  const { displayedText, isTyping, isComplete, skip } = useTypewriter(briefingText, TYPE_SPEED, open);
  // Minimum reading time from when the memo opens (not for a retry's memo, which can be skipped)
  const wait = useMinDwell(isRetryingTerm ? 0 : readMs(briefingText.split(/\s+/).length, MIN_TIMES.memoMinMs, 30000), open);
  // Long briefings scroll inside the memo; keep the line being typed in view.
  const textRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { const el = textRef.current; if (el && isTyping) el.scrollTop = el.scrollHeight; }, [displayedText, isTyping]);

  const viewW = useSyncExternalStore(subscribeResize, getViewW, () => STAGE_W);
  const viewH = useSyncExternalStore(subscribeResize, getViewH, () => STAGE_H);
  const scale = Math.min(viewW / STAGE_W, viewH / STAGE_H);

  useEffect(() => {
    track('briefing_opened', {
      cycle: cycleKey,
      attempt_number: cycleAttempts,
      is_retry: isRetryingTerm,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // So a skip can say how much of the text had been shown
  useEffect(() => {
    tw.updateDisplayed(displayedText.length);
  }, [displayedText, tw.updateDisplayed]);

  useEffect(() => {
    if (!isComplete) return;
    const t = setTimeout(() => setCanProceed(true), PROCEED_DELAY_MS);
    return () => clearTimeout(t);
  }, [isComplete]);

  // The memo has landed: start typing, and start the reading/dwell clocks
  const memoLanded = () => {
    if (open) return;
    track('briefing_envelope_opened', { cycle: cycleKey, attempt_number: cycleAttempts });
    tw.reset();
    dwell.start();
    setOpen(true);
  };

  const handleMetricClick = (e: React.MouseEvent) => {
    // Don't let this click finish the text or put the memo aside
    e.stopPropagation();
    if (showDefinition) return;
    setShowDefinition(true);
    track('briefing_metric_definition_clicked', {
      cycle: cycleKey,
      metric_name: rule.targetMetricName,
    });
  };

  const handleProceed = (usedSkipButton = false) => {
    if (leaving) return;
    setLeaving(true);
    track('briefing_proceeded', {
      cycle: cycleKey,
      dwell_ms: dwell.stop(),
      used_skip_button: usedSkipButton,
    });
    onAcknowledge();
  };

  // One click target: finish the text, or (once finished) put the memo aside
  const tapMemo = () => {
    if (leaving || !open) return;
    if (isTyping) {
      skip();
      tw.onSkip();
      // Tracked at the moment of the skip, not deferred to Proceed
      const info = tw.getSkipInfo();
      track('briefing_text_skipped', { cycle: cycleKey, elapsed_ms: info.elapsed_ms, pct_seen: info.pct_seen });
      return;
    }
    if (!canProceed || wait > 0) return;
    handleProceed(false);
  };

  return (
    <motion.div className="fixed inset-0 pointer-events-none" exit={{ opacity: 1 }}>
      <div
        className="absolute left-1/2 top-1/2 pointer-events-auto"
        style={{ width: STAGE_W, height: STAGE_H, transform: `translate(-50%, -50%) scale(${scale})` }}
      >
          {/* ── The memo, passed across the desk ──
            (no AnimatePresence of its own: page.tsx's one plays its exit) */}
            <motion.div
              key="memo"
              role="button"
              tabIndex={0}
              onClick={tapMemo}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tapMemo(); } }}
              initial={{ x: 820, y: 70, rotate: 9 }}
              animate={{ x: 0, y: 0, rotate: 0.8 }}
              onAnimationComplete={memoLanded}
              exit={{ x: 760, y: 160, rotate: 14, opacity: 0, transition: { duration: 0.7, ease: [0.5, 0, 0.7, 0.4] } }}
              transition={{ duration: 0.75, ease: [0.2, 0.8, 0.25, 1] }}
              className="paper-page cursor-pointer"
              style={{ left: 470, top: 60, width: 500, height: 'auto', minHeight: 560, maxHeight: STAGE_H - 90, padding: '26px 34px 22px', gap: 12, boxShadow: '0 30px 60px rgba(0,0,0,.55)' }}
              aria-label={!open || isTyping ? 'Finish reading' : 'Put the briefing aside'}
            >
              {/* Letterhead: who it's from */}
              <div className="flex items-center gap-3 border-b-2 border-stone-900 pb-2">
                <div className="relative w-[56px] h-[56px] shrink-0 overflow-hidden rounded-sm" style={{ background: `linear-gradient(180deg, ${tone.color}, ${tone.dark})` }}>
                  <div className="absolute left-1/2 top-[6px]" style={{ marginLeft: -(90 * 0.42) / 2 }}>
                    <PMFigure cycle={currentCycle} scale={0.42} pose="standing" />
                  </div>
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="paper-cap text-stone-500">Memo · Term {term}{isRetryingTerm ? ` · attempt ${cycleAttempts}` : ''}</span>
                  <span className="font-display font-black text-[22px] leading-tight">Office of {name}</span>
                </div>
                <span className="ml-auto paper-cap text-[#b91c1c] border-2 border-[#b91c1c] px-2 py-0.5">Classified</span>
              </div>

              {/* What this term is judged on (the old metric chip) */}
              <div className="flex flex-col gap-1">
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-[14px] font-bold" style={{ color: tone.dark }}>Judged on: {judged.on}</span>
                  <button
                    type="button"
                    onClick={handleMetricClick}
                    className="paper-btn text-[12px] font-bold underline"
                    style={{ color: tone.dark }}
                  >
                    {rule.targetMetricAbbreviation} · what’s that?
                  </button>
                </div>
                <span className="text-[14px] leading-snug text-stone-700">{judged.approachLine}</span>
                {/* The scale first appears in Level 3 (supervisor, 8 Dec: Levels 1 and 2 don't need it). */}
                {(currentCycle === ElectionCycle.SocietalUtility || currentCycle === ElectionCycle.PersonalUtility) && (
                  <div className="mt-2"><MeasureScale current={currentCycle} /></div>
                )}
                {showDefinition && (
                  <div className="border-l-4 pl-2.5 py-1 text-[14px] leading-snug bg-white/40" style={{ borderColor: tone.dark }}>
                    <b>{rule.targetMetricName}.</b> {rule.targetMetricDescription}
                  </div>
                )}
              </div>

              <p ref={textRef} className="m-0 text-[18px] leading-relaxed whitespace-pre-wrap flex-1 min-h-[160px] overflow-y-auto pr-2">{displayedText}</p>

              <div className="mt-auto flex items-end justify-between gap-3">
                {isRetryingTerm ? (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); handleProceed(true); }}
                    className="paper-btn paper-cap text-stone-500 underline"
                  >
                    Skip briefing
                  </button>
                ) : <span />}
                <span className="paper-cap text-stone-500">{!open || isTyping ? 'Click to show it all ⏭' : waitLabel('Click to begin the term ▸', wait)}</span>
              </div>
            </motion.div>
      </div>
    </motion.div>
  );
}