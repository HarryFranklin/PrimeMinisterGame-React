import React, { useSyncExternalStore } from 'react';

// ============================================================================
// Shared pieces for the in-world (diegetic) teaching screens: the life
// satisfaction intro, the utility intro, both gambles and both reveals.
//   DeskStage     → the wood desk, with a fixed 1440×900 stage scaled to fit
//   CabinetScreen → the Cabinet Room screen with one paper slide on it
//   PostIt        → a yellow note from a named official
//   SlideNav      → Back / Next under a slide deck
// Design: the "Diegetic Gambles" canvas (Dec 2026).
// ============================================================================

export const STAGE_W = 1440;
export const STAGE_H = 900;

const subscribeResize = (cb: () => void) => {
  window.addEventListener('resize', cb);
  return () => window.removeEventListener('resize', cb);
};
const getViewW = () => window.innerWidth;
const getViewH = () => window.innerHeight;

export function useStageScale() {
  const w = useSyncExternalStore(subscribeResize, getViewW, () => STAGE_W);
  const h = useSyncExternalStore(subscribeResize, getViewH, () => STAGE_H);
  return Math.min(w / STAGE_W, h / STAGE_H);
}

/** Full-screen wood desk with the stage centred and scaled to fit the window. */
export function DeskStage({ children, dim = false, className = 'fixed inset-0 z-[9999]' }: {
  children: React.ReactNode; dim?: boolean; className?: string;
}) {
  const scale = useStageScale();
  return (
    <div className={`${className} overflow-hidden desk-wood`}>
      {dim && <div className="absolute inset-0 bg-black/45 pointer-events-none" />}
      <div
        className="absolute left-1/2 top-1/2"
        style={{ width: STAGE_W, height: STAGE_H, transform: `translate(-50%, -50%) scale(${scale})` }}
      >
        {children}
      </div>
    </div>
  );
}

/** Small capitals line above a scene ("Cabinet Room · before Term 3"). */
export function PlaceLine({ children }: { children: React.ReactNode }) {
  return <div className="paper-cap text-[12px]" style={{ color: '#e7d9b8' }}>{children}</div>;
}

/** The Cabinet Room screen: a dark bezel around one paper slide. */
export function CabinetScreen({ unit, aside, accent, height, children }: {
  /** Left of the slide's header, e.g. "Wellbeing Unit · slide 2". */
  unit: React.ReactNode;
  /** Right of the slide's header. */
  aside?: React.ReactNode;
  /** Colour of the unit line (the level's colour, darkened for text). */
  accent: string;
  height: number;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-[10px] p-[14px]" style={{ background: '#111', boxShadow: '0 24px 50px rgba(0,0,0,.55)' }}>
      <div
        className="rounded-[3px] flex flex-col gap-4 overflow-y-auto"
        style={{ background: '#faf6ec', color: '#1c1917', height, padding: '26px 34px', fontFamily: 'var(--font-text)' }}
      >
        <div className="flex justify-between items-baseline gap-4 pb-2 shrink-0" style={{ borderBottom: '2px solid #1c1917' }}>
          <span className="paper-cap text-[12px]" style={{ color: accent }}>{unit}</span>
          {aside && <span className="text-[13px] font-bold" style={{ fontFamily: 'var(--font-geist-sans)', color: '#57534e' }}>{aside}</span>}
        </div>
        {children}
      </div>
    </div>
  );
}

/** A yellow sticky note from a named official. */
export function PostIt({ from, fromColor = '#9d174d', children, rotate = -2, style }: {
  from: string; fromColor?: string; children: React.ReactNode; rotate?: number; style?: React.CSSProperties;
}) {
  return (
    <div
      style={{
        background: '#fde68a', color: '#1c1917', padding: '14px 18px', boxShadow: '0 14px 30px rgba(0,0,0,.45)',
        transform: `rotate(${rotate}deg)`, fontFamily: 'var(--font-text)', ...style,
      }}
    >
      <div className="paper-cap" style={{ color: fromColor }}>{from}</div>
      <div className="mt-1.5 text-[17px] leading-[1.45] whitespace-pre-line">{children}</div>
    </div>
  );
}

/** Slide headline. */
export function SlideTitle({ children }: { children: React.ReactNode }) {
  return (
    <h1 className="m-0 font-black text-[36px] leading-[1.1]" style={{ fontFamily: 'var(--font-display)' }}>{children}</h1>
  );
}

/** Back / Next under a slide deck, on the desk. */
export function SlideNav({ onBack, onNext, nextLabel, nextDisabled = false, backLabel = 'Back' }: {
  onBack?: () => void; onNext: () => void; nextLabel: string; nextDisabled?: boolean; backLabel?: string;
}) {
  const base = 'rounded-md px-5 py-3 text-[16px] font-bold cursor-pointer transition-opacity disabled:cursor-default focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2';
  return (
    <div className="flex justify-between items-center" style={{ fontFamily: 'var(--font-geist-sans)' }}>
      {onBack ? (
        <button type="button" onClick={onBack} className={base} style={{ border: '2px solid #e7d9b8', color: '#e7d9b8', background: 'transparent' }}>
          ← {backLabel}
        </button>
      ) : <span />}
      <button
        type="button"
        onClick={onNext}
        disabled={nextDisabled}
        className={`${base} disabled:opacity-45`}
        style={{ border: '2px solid #e7d9b8', background: '#e7d9b8', color: '#2a1a0c' }}
      >
        {nextLabel}
      </button>
    </div>
  );
}

/** Darker versions of the level colours, for text on cream paper. */
export const INK = {
  others: '#047857', // social utility (Term 3)
  self: '#6d28d9',   // personal utility (Term 4)
  ls: '#be185d',     // life satisfaction intro
};
