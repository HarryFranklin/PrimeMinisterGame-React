import React from 'react';

/**
 * A small newspaper-style bar chart: citizens at each LS score, the start of term as a faint
 * outline. Fills the height it is given (Dec 2026: was a fixed-ratio SVG that came out squat
 * on the back page), with every score labelled underneath.
 */
export default function MiniHistogram({ counts, ghost = null, max, colour }: { counts: number[]; ghost?: number[] | null; max: number; colour: string }) {
  const pct = (c: number) => `${Math.min(100, (c / max) * 100)}%`;
  return (
    <div className="flex flex-col h-full min-h-0" role="img" aria-label="Citizens at each life satisfaction score">
      <div className="flex-1 min-h-0 flex items-end gap-[3px] border-b border-stone-900">
        {counts.map((c, i) => (
          <div key={i} className="relative flex-1 h-full flex items-end">
            <div className="w-full" style={{ height: pct(c), background: colour, opacity: 0.85 }} />
            {ghost && <div className="absolute inset-x-0 bottom-0 border border-dashed border-stone-900/45" style={{ height: pct(ghost[i]) }} />}
          </div>
        ))}
      </div>
      <div className="flex gap-[3px] text-[10px] font-bold text-stone-600 leading-tight mt-0.5" style={{ fontFamily: 'var(--font-geist-sans), Arial, sans-serif' }}>
        {counts.map((_, i) => <span key={i} className="flex-1 text-center">{i}</span>)}
      </div>
    </div>
  );
}
