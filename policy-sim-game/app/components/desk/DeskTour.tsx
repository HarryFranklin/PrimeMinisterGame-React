'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MEASURES } from '@study';
import { track } from '../../client/telemetry';

/**
 * The first-morning tour of the desk (Level 1, first attempt, turn 1, once per browser).
 * Everything is dimmed except the part being explained; a note beside it says what it is.
 * Steps point at real parts of the desk by selector (data-tour="…" or an existing
 * data-telemetry-id), so the tour follows the layout if it changes. Telemetry:
 * tour_step_viewed (each step) and tour_finished (completed or skipped, last step, time).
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
}

const T = (id: string) => `[data-tour="${id}"]`;

const STEPS: Step[] = [
  {
    id: 'desk', targets: [],
    title: 'Your desk, Prime Minister',
    body: 'Before your first turn, a quick look at what is on it. Seven stops, under a minute.',
  },
  {
    id: 'judged', targets: [T('nameplate'), T('objective'), T('judged')],
    title: 'Who you are, and what you are judged on',
    body: `This term you are judged on ${MEASURES.nals.name}: the national average. Your score now and the target to beat by election day are here. Objective reminds you of the goal.`,
  },
  {
    id: 'polls', targets: [T('polls'), T('countdown')],
    title: 'The polls and the clock',
    body: 'The polls show your chances of winning, as a range. You get four turns, one bill each, then the country votes.',
  },
  {
    id: 'country', targets: ['[data-telemetry-id="population_graph_current"]'],
    title: 'The country today',
    body: 'Each face is a group of citizens, stacked at their life satisfaction from 0 to 10. The solid line is your score now; the dashed line is the target.',
  },
  {
    id: 'tray', targets: [T('tray')],
    title: 'The in-tray',
    body: 'Your bills wait here. The strip on each shows who it lifts (blue) and who it pushes down (striped orange), from 0 on the left to 10 on the right.',
  },
  {
    id: 'reading', targets: [T('folder'), T('moves')],
    title: 'Reading a bill',
    body: 'Pull a bill out and it lands on the right to read. The chart previews what it would do, and the panel under the chart lines up who it moves.',
  },
  {
    id: 'sign', targets: [T('folder'), T('sign')],
    title: 'Signing',
    body: 'Chosen one? Press “Sign this bill” at the bottom of the paper. Signing ends the turn. Changed your mind? “Put it back” and pull out another.',
  },
  {
    id: 'go', targets: [T('tray')],
    title: 'Your move',
    body: 'Pull your first bill out of the in-tray.',
  },
];

type Rect = { x: number; y: number; w: number; h: number };
const PAD = 8;
const CARD_W = 360;

function rectsFor(step: Step): Rect[] {
  const out: Rect[] = [];
  for (const sel of step.targets) {
    const el = document.querySelector(sel);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    out.push({ x: r.left - PAD, y: r.top - PAD, w: r.width + PAD * 2, h: r.height + PAD * 2 });
  }
  return out;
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

export default function DeskTour({ active, delayMs = 1300 }: { active: boolean; delayMs?: number }) {
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const [rects, setRects] = useState<Rect[]>([]);
  const [cardH, setCardH] = useState(200);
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

  const step = STEPS[i];

  const measure = useCallback(() => {
    if (!open) return;
    setRects(rectsFor(STEPS[i]));
    if (cardRef.current) setCardH(cardRef.current.offsetHeight);
  }, [open, i]);

  // Measure on the next frame, once the step's layout has painted.
  useEffect(() => {
    const r = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(r);
  }, [measure]);
  useEffect(() => {
    if (!open) return;
    window.addEventListener('resize', measure);
    const t = setTimeout(measure, 450); // the in-tray deals its bills in: measure again once it has
    return () => { window.removeEventListener('resize', measure); clearTimeout(t); };
  }, [open, measure]);

  useEffect(() => {
    if (!open) return;
    track('tour_step_viewed', { step: i + 1, step_id: STEPS[i].id, steps: STEPS.length });
    nextRef.current?.focus();
  }, [open, i]);

  const finish = (completed: boolean) => {
    if (done.current) return;
    done.current = true;
    track('tour_finished', { completed, last_step: i + 1, steps: STEPS.length, total_ms: Date.now() - started.current });
    try { localStorage.setItem(TOUR_KEY, '1'); } catch { /* storage full or blocked: the tour may show again */ }
    setOpen(false);
  };

  const go = (d: number) => {
    if (i + d >= STEPS.length) finish(true);
    else setI(Math.max(0, i + d));
  };

  const pos = typeof window !== 'undefined' ? placeCard(rects, cardH) : { left: 0, top: 0 };
  const last = i === STEPS.length - 1;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="desk-tour"
          className="fixed inset-0 z-[80]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="desk-tour-title"
        >
          {/* The dimmed desk, with a hole over each lit part. Clicks on the desk are blocked. */}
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
            <rect x="0" y="0" width="100%" height="100%" fill="rgba(12,8,4,.68)" mask="url(#desk-tour-mask)" />
            {rects.map((r, k) => (
              <motion.rect key={k} rx={10} fill="none" stroke="#fbbf24" strokeWidth={3} initial={false}
                animate={{ x: r.x, y: r.y, width: r.w, height: r.h }} transition={{ duration: 0.4, ease: [0.2, 0.8, 0.25, 1] }} />
            ))}
          </svg>

          {/* The note */}
          <motion.div
            ref={cardRef}
            className="absolute desk-paper rounded-sm shadow-[0_24px_50px_rgba(0,0,0,.55)] text-[#2a1f0e] px-6 pt-5 pb-4 flex flex-col gap-2"
            style={{ width: CARD_W }}
            initial={false}
            animate={{ left: pos.left, top: pos.top }}
            transition={{ duration: 0.4, ease: [0.2, 0.8, 0.25, 1] }}
          >
            <span className="text-[10px] font-extrabold tracking-[.14em] uppercase text-[#b45309]">
              First morning · {i + 1} of {STEPS.length}
            </span>
            <span id="desk-tour-title" className="font-display font-black text-[22px] leading-tight">{step.title}</span>
            <p className="m-0 text-[15px] leading-snug">{step.body}</p>
            <div className="mt-2 flex items-center gap-2">
              {i > 0 && (
                <button type="button" onClick={() => go(-1)}
                  className="min-h-[40px] px-3 rounded-[3px] border-[1.5px] border-[#2a1f0e] text-[13px] font-extrabold cursor-pointer">
                  ◂ Back
                </button>
              )}
              <button ref={nextRef} type="button" onClick={() => go(1)}
                className="min-h-[40px] px-4 rounded-[3px] bg-[#2a1f0e] text-[#f5e9d6] text-[13px] font-extrabold cursor-pointer">
                {i === 0 ? 'Show me ▸' : last ? 'Start ▸' : 'Next ▸'}
              </button>
              {!last && (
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