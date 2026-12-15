'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MEASURES, getStudyState, isStudyTestMode } from '@study';
import { track } from '../../client/telemetry';

/**
 * The first-morning tour of the desk (Level 1, first attempt, turn 1, once per browser).
 * Everything is dimmed except the part being explained; a note beside it says what it is.
 *
 * Two parts:
 *   A · the desk before any bill is open, ending with "pull a bill out" (the desk is
 *       usable for that step only);
 *   B · once the player has pulled their first bill: what each part now shows, the
 *       "Compare with today" box (the player ticks it themselves to carry on), signing,
 *       and a reminder to compare bills first.
 * Skipping is offered in test and pilot mode only (never to live participants);
 * skipping in part A skips both. Steps point at real parts of the desk by selector
 * (data-tour="…" or an existing data-telemetry-id), so the tour follows the layout.
 * Telemetry: tour_step_viewed (each step) and tour_finished (completed or skipped,
 * last step, time).
 */

export const TOUR_KEY = 'pmg_desk_tour_v1';

/** True once this browser has finished or skipped the tour. Add ?tour to the URL to see it again. */
export function tourSeen(): boolean {
  try {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('tour')) return false;
    return localStorage.getItem(TOUR_KEY) === '1';
  } catch {
    return false;
  }
}

interface Step {
  id: string;
  /** CSS selectors of the parts to light up (none: the whole desk, note in the middle). */
  targets: string[];
  title: string;
  body: string;
  /** Shown instead of `body` once the player has done what the step asks. */
  doneBody?: string;
  /** The tour waits here until the player opens a bill, or ticks "Compare with today".
   *  The desk stays usable on these steps. */
  waitFor?: 'bill' | 'compare';
}

const T = (id: string) => `[data-tour="${id}"]`;
const CHART = '[data-telemetry-id="population_graph_current"]';

const PART_A: Step[] = [
  {
    id: 'desk', targets: [],
    title: 'Your desk, Prime Minister',
    body: 'Before your first turn, a quick look at what is on it. Then you will open your first bill.',
  },
  {
    id: 'judged', targets: [T('nameplate'), T('objective'), T('judged')],
    title: 'Who you are, and what you are judged on',
    body: `This term you are judged on ${MEASURES.nals.name}: the national average. Your score now, and the target to beat by election day, are here. Objective reminds you of the goal.`,
  },
  {
    id: 'polls', targets: [T('polls'), T('countdown')],
    title: 'The polls and the clock',
    body: 'The polls show your chances of winning, as a range. You get four turns, one bill each, then the country votes.',
  },
  {
    id: 'country', targets: [CHART],
    title: 'The country today',
    body: 'Each face is a group of citizens, stacked at their life satisfaction from 0 to 10. The solid line is your score now. The dashed line is the target.',
  },
  {
    id: 'tray', targets: [T('tray')],
    title: 'The in-tray',
    body: 'Your bills wait here. The strip on each shows who it helps (blue) and who it hurts (striped orange), from 0 on the left to 10 on the right.',
  },
  {
    id: 'pull', targets: [T('tray')], waitFor: 'bill',
    title: 'Open a bill',
    body: 'Click a bill, or drag it onto the desk, to open it. Nothing happens until you sign.',
  },
];

const PART_B: Step[] = [
  {
    id: 'bill', targets: [T('folder')],
    title: 'The bill',
    body: 'This is the bill you opened. It says what it does, and its strip shows who it helps and who it hurts.',
  },
  {
    id: 'preview', targets: [CHART],
    title: 'What it would do',
    body: 'The chart now plays out what would happen if you signed it: watch people move to their new scores.',
  },
  {
    id: 'compare', targets: [T('compare'), CHART], waitFor: 'compare',
    title: 'Compare with today',
    body: 'Tick “Compare with today” to hold the picture still and see it side by side with today.',
    doneBody: 'Dashed faces show where people would arrive. Faded faces show where they would leave from. Untick it to watch the bill play out again: use whichever helps.',
  },
  {
    id: 'moves', targets: [T('moves')],
    title: 'Who it moves',
    body: 'Each part of the bill gets its own strip here, lined up under the scores it touches, so you can see exactly who gains and who loses.',
  },
  {
    id: 'sign', targets: [T('sign-bill'), T('put-back')],
    title: 'Sign it, or put it back',
    body: '“Sign this bill” makes it law and ends the turn. “Put it back” returns it to the in-tray, with no harm done.',
  },
  {
    id: 'others', targets: [T('tray')],
    title: 'Compare before you sign',
    body: 'Read the other bills too. Put this one back, open another, and compare what each would do to the country before you sign.',
  },
];

type Rect = { x: number; y: number; w: number; h: number };
const PAD = 6;
const CARD_W = 360;

/** Rectangles that touch or overlap become one, so outlines never cross. */
function mergeRects(rects: Rect[]): Rect[] {
  const out = rects.map((r) => ({ ...r }));
  let merged = true;
  while (merged) {
    merged = false;
    for (let a = 0; a < out.length && !merged; a++) {
      for (let b = a + 1; b < out.length && !merged; b++) {
        const A = out[a], B = out[b];
        if (A.x <= B.x + B.w && B.x <= A.x + A.w && A.y <= B.y + B.h && B.y <= A.y + A.h) {
          const x = Math.min(A.x, B.x), y = Math.min(A.y, B.y);
          out[a] = { x, y, w: Math.max(A.x + A.w, B.x + B.w) - x, h: Math.max(A.y + A.h, B.y + B.h) - y };
          out.splice(b, 1);
          merged = true;
        }
      }
    }
  }
  return out;
}

function rectsFor(step: Step): Rect[] {
  const out: Rect[] = [];
  for (const sel of step.targets) {
    const el = document.querySelector(sel);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    out.push({ x: r.left - PAD, y: r.top - PAD, w: r.width + PAD * 2, h: r.height + PAD * 2 });
  }
  return mergeRects(out);
}

/** Where the note goes: beside the lit parts on whichever side has room, else in the middle. */
function placeCard(rects: Rect[], cardH: number): { left: number; top: number } {
  const W = window.innerWidth, H = window.innerHeight, gap = 18, edge = 16;
  if (rects.length === 0) return { left: (W - CARD_W) / 2, top: (H - cardH) / 2 };
  const x0 = Math.min(...rects.map((r) => r.x)), y0 = Math.min(...rects.map((r) => r.y));
  const x1 = Math.max(...rects.map((r) => r.x + r.w)), y1 = Math.max(...rects.map((r) => r.y + r.h));
  const clampX = (x: number) => Math.max(edge, Math.min(W - CARD_W - edge, x));
  const clampY = (y: number) => Math.max(edge, Math.min(H - cardH - edge, y));
  const cx = (x0 + x1) / 2 - CARD_W / 2, cy = (y0 + y1) / 2 - cardH / 2;
  if (H - y1 >= cardH + gap + edge) return { left: clampX(cx), top: y1 + gap };       // below
  if (W - x1 >= CARD_W + gap + edge) return { left: x1 + gap, top: clampY(cy) };      // right
  if (x0 >= CARD_W + gap + edge) return { left: x0 - gap - CARD_W, top: clampY(cy) }; // left
  if (y0 >= cardH + gap + edge) return { left: clampX(cx), top: y0 - gap - cardH };   // above
  return { left: (W - CARD_W) / 2, top: (H - cardH) / 2 };
}

const ALL = [...PART_A, ...PART_B];

/** "Skip tour" only for testing and piloting: live participants always see the whole tour. */
function canSkipTour(): boolean {
  return isStudyTestMode() || getStudyState().session?.mode === 'pilot';
}

export default function DeskTour({ active, billOpen, compareToggles, delayMs = 1300, onFinish }: {
  active: boolean;
  /** Called once the tour is finished or skipped (the desk's sign nudge waits for it). */
  onFinish?: () => void;
  billOpen: boolean;
  /** How many times "Compare with today" has been toggled (counted by the desk). */
  compareToggles: number;
  delayMs?: number;
}) {
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0); // index into ALL
  const [rects, setRects] = useState<Rect[]>([]);
  const [cardH, setCardH] = useState(200);
  const [togglesAtStep, setTogglesAtStep] = useState(0);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const started = useRef(0);
  const done = useRef(false);

  // Start once the desk has settled (after the briefing's overlay has faded).
  useEffect(() => {
    if (!active || done.current) return;
    const t = setTimeout(() => {
      started.current = Date.now();
      setOpen(true);
    }, delayMs);
    return () => clearTimeout(t);
  }, [active, delayMs]);

  const step = ALL[i];
  const inB = i >= PART_A.length;
  const waiting = step.waitFor === 'bill';
  const compareStep = step.waitFor === 'compare';
  const compareDone = compareStep && compareToggles > togglesAtStep;
  const passThrough = waiting || compareStep; // the desk stays usable on these steps

  // Part B starts once the first bill has been pulled out and has landed.
  useEffect(() => {
    if (!open || !waiting || !billOpen) return;
    const t = setTimeout(() => setI(PART_A.length), 700);
    return () => clearTimeout(t);
  }, [open, waiting, billOpen]);

  const measure = useCallback(() => {
    if (!open) return;
    setRects(rectsFor(ALL[i]));
    if (cardRef.current) setCardH(cardRef.current.offsetHeight);
  }, [open, i]);

  // Measure on the next frame, once the step's layout has painted (and again when the
  // note's text changes, as it does once the box has been ticked).
  useEffect(() => {
    const r = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(r);
  }, [measure, compareDone]);
  useEffect(() => {
    if (!open) return;
    window.addEventListener('resize', measure);
    const t = setTimeout(measure, 450); // bills deal in and glide: measure again once they have
    return () => { window.removeEventListener('resize', measure); clearTimeout(t); };
  }, [open, measure]);

  useEffect(() => {
    if (!open) return;
    track('tour_step_viewed', { step: i + 1, step_id: ALL[i].id, steps: ALL.length });
    nextRef.current?.focus();
  }, [open, i]);

  const finish = (completed: boolean) => {
    if (done.current) return;
    done.current = true;
    track('tour_finished', { completed, last_step: i + 1, steps: ALL.length, total_ms: Date.now() - started.current });
    try { localStorage.setItem(TOUR_KEY, '1'); } catch { /* storage full or blocked: the tour may show again */ }
    setOpen(false);
    onFinish?.();
  };

  const go = (d: number) => {
    if (i + d >= ALL.length) { finish(true); return; }
    setTogglesAtStep(compareToggles); // a step that waits for the box counts from here
    setI(Math.max(inB ? PART_A.length : 0, i + d)); // Back never leaves part B
  };

  const pos = typeof window !== 'undefined' ? placeCard(rects, cardH) : { left: 0, top: 0 };
  const last = i === ALL.length - 1;
  const n = inB ? i - PART_A.length + 1 : i + 1;
  const of = inB ? PART_B.length : PART_A.length;
  const firstOfPart = i === 0 || i === PART_A.length;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="desk-tour"
          className={`fixed inset-0 z-[80] ${passThrough ? 'pointer-events-none' : ''}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
          role="dialog"
          aria-modal={!passThrough}
          aria-labelledby="desk-tour-title"
        >
          {/* The dimmed desk, with a hole over each lit part. Clicks on the desk are blocked,
              except on the steps that ask the player to do something. */}
          <svg className="absolute inset-0 w-full h-full" aria-hidden="true">
            <defs>
              <mask id="desk-tour-mask">
                <rect x="0" y="0" width="100%" height="100%" fill="white" />
                {rects.map((r, k) => (
                  <motion.rect key={k} rx={10} fill="black" initial={false}
                    animate={{ x: r.x, y: r.y, width: r.w, height: r.h }} transition={{ duration: 0.4, ease: [0.2, 0.8, 0.25, 1] }} />
                ))}
              </mask>
            </defs>
            <rect x="0" y="0" width="100%" height="100%" fill={passThrough ? 'rgba(12,8,4,.45)' : 'rgba(12,8,4,.68)'} mask="url(#desk-tour-mask)" />
            {rects.map((r, k) => (
              <motion.rect key={k} rx={10} fill="none" stroke="#fbbf24" strokeWidth={3} initial={false}
                animate={{ x: r.x, y: r.y, width: r.w, height: r.h }} transition={{ duration: 0.4, ease: [0.2, 0.8, 0.25, 1] }} />
            ))}
          </svg>

          {/* The note */}
          <motion.div
            ref={cardRef}
            className="absolute pointer-events-auto rounded-md bg-[#faf6ec] shadow-[0_24px_50px_rgba(0,0,0,.55)] text-[#2a1f0e] px-6 pt-5 pb-4 flex flex-col gap-2"
            style={{ width: CARD_W }}
            initial={false}
            animate={{ left: pos.left, top: pos.top }}
            transition={{ duration: 0.4, ease: [0.2, 0.8, 0.25, 1] }}
          >
            <span className="text-[10px] font-extrabold tracking-[.14em] uppercase text-[#b45309]">
              {inB ? 'Your first bill' : 'First morning'} · {n} of {of}
            </span>
            <span id="desk-tour-title" className="font-display font-black text-[22px] leading-tight">{step.title}</span>
            <p className="m-0 text-[15px] leading-snug">{compareDone && step.doneBody ? step.doneBody : step.body}</p>
            <div className="mt-2 flex items-center gap-2 min-h-[40px]">
              {!firstOfPart && !waiting && (
                <button type="button" onClick={() => go(-1)}
                  className="min-h-[40px] px-3 rounded-[3px] border-[1.5px] border-[#2a1f0e] text-[13px] font-extrabold cursor-pointer">
                  ◂ Back
                </button>
              )}
              {!waiting && (!compareStep || compareDone) && (
                <button ref={nextRef} type="button" onClick={() => go(1)}
                  className="min-h-[40px] px-4 rounded-[3px] bg-[#2a1f0e] text-[#f5e9d6] text-[13px] font-extrabold cursor-pointer">
                  {i === 0 ? 'Show me ▸' : last ? 'Got it ▸' : 'Next ▸'}
                </button>
              )}
              {waiting && <span className="text-[13px] font-bold text-[#b45309]">Waiting for you to open a bill…</span>}
              {compareStep && !compareDone && <span className="text-[13px] font-bold text-[#b45309]">Tick the box to carry on…</span>}
              {!last && canSkipTour() && (
                <button type="button" onClick={() => finish(false)}
                  className="ml-auto text-[12px] font-bold underline text-stone-600 cursor-pointer">
                  Skip tour
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
