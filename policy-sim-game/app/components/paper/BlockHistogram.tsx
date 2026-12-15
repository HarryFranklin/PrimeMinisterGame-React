import React from 'react';

/** d3.interpolateRdYlGn(ls / 10) for LS 0–10: the game's block colours. */
const FILLS = ['#a50026', '#d4322c', '#f16e43', '#fcac63', '#fedd8d', '#f9f7ae', '#d7ee8e', '#a4d86e', '#64bc61', '#22964f', '#006837'];
const INK = '#1c1917';
/** Citizens per block: the smallest that keeps the tallest column within MAX_ROWS rows of two. */
const UNITS = [1, 2, 5, 10, 20];
const MAX_ROWS = 10;
const S = 10; // block size (px)
const GAP = 1.5;
const blocksFor = (count: number, unit: number) => (count > 0 ? Math.max(1, Math.round(count / unit)) : 0);

/** One citizen in this many per block, for a set of charts drawn to the same scale.
 *  `perRow` blocks side by side in a column (default 2), at most `maxRows` rows tall. */
export function blockUnit(maxCount: number, perRow = 2, maxRows = MAX_ROWS) {
  return UNITS.find((u) => Math.ceil(blocksFor(maxCount, u) / perRow) <= maxRows) ?? UNITS[UNITS.length - 1];
}

/** Rows of two needed for the tallest of these columns (for `rows`, so charts drawn together share a height). */
export function blockRows(counts: number[], unit: number, perRow = 2) {
  return Math.max(1, ...counts.map((c) => Math.ceil(blocksFor(c, unit) / perRow)));
}

/** The game's block face: frown at 0–3, flat at 4–6, smile at 7–10. */
function Face({ ls, size = S }: { ls: number; size?: number }) {
  const mouth = ls <= 3 ? 'M3.6 8.5 Q6 6.3 8.4 8.5' : ls <= 6 ? 'M3.6 7.7 L8.4 7.7' : 'M3.6 7.2 Q6 9.6 8.4 7.2';
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" className="block" aria-hidden="true">
      <rect x=".5" y=".5" width="11" height="11" rx="2" fill={FILLS[ls]} stroke="rgba(0,0,0,.25)" />
      <circle cx="3.7" cy="4.3" r=".9" fill={INK} />
      <circle cx="8.3" cy="4.3" r=".9" fill={INK} />
      <path d={mouth} fill="none" stroke={INK} strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  );
}

export interface SpreadStats { avg: number; min: number; max: number; q1: number; q3: number }

/**
 * The newspaper's life satisfaction chart in the game's block style: square face blocks
 * stacked two to a row, `unit` citizens each. Marks the average (solid line), the worst-off
 * (dotted) and, in a strip above, the spread: lowest to highest, with the middle half thick.
 * `ghost` (the start of the term) is drawn as a dashed outline per column.
 */
export default function BlockHistogram({ counts, ghost = null, unit, stats, marker = null, block = S, spread = true, rows: rowsTall, lines = true, axisTitle = true, perRow = 2 }: {
  counts: number[]; ghost?: number[] | null; unit: number; stats: SpreadStats;
  /** An extra labelled line, e.g. the player's own score on the LS intro. */
  marker?: { value: number; label: string; color: string } | null;
  /** Block size in px (the newspaper uses 10) and whether to draw the spread strip. */
  block?: number;
  spread?: boolean;
  /** Rows of blocks the chart is tall enough for (default MAX_ROWS), plus 24px above for the labels. */
  rows?: number;
  /** Draw the average and worst-off lines (off to hide the answer to a question about them);
   *  'avg' or 'min' draws just that one (the final debrief's "Compare the countries"). */
  lines?: boolean | 'avg' | 'min';
  /** The "Life satisfaction (0–10)" title under the axis (off where the chart's heading says it). */
  axisTitle?: boolean;
  /** Blocks side by side in each column (default 2; the final report's big charts use 4). */
  perRow?: number;
}) {
  const pitch = block + GAP;
  const big = block >= 16;
  const lab = big ? 12 : 9.5;
  const H = rowsTall !== undefined ? rowsTall * pitch + 24 : MAX_ROWS * pitch;
  const x = (v: number) => `${((v + 0.5) / 11) * 100}%`;
  const w = (a: number, b: number) => `${((b - a) / 11) * 100}%`;
  return (
    <div className="flex flex-col gap-[3px] min-w-0">
      {/* Spread: lowest to highest, the middle half thick */}
      {spread && (
      <div className="relative h-[24px] mb-[2px]">
        {/* Label beside the strip, in the strip's own ink, on whichever side has more room */}
        <span
          className="paper-cap absolute top-[11px] text-stone-900 whitespace-nowrap"
          style={{ fontSize: lab, ...(stats.min >= 10 - stats.max ? { left: x(stats.min), transform: 'translateX(calc(-100% - 6px))' } : { left: `calc(${x(stats.max)} + 6px)` }) }}
        >Spread</span>
        <div className="absolute top-[17px] border-t-2 border-stone-900" style={{ left: x(stats.min), width: w(stats.min, stats.max) }} />
        <div className="absolute top-[13px] h-[10px] border-l-2 border-stone-900" style={{ left: x(stats.min) }} />
        <div className="absolute top-[13px] h-[10px] border-l-2 border-stone-900" style={{ left: x(stats.max) }} />
        <div className="absolute top-[14px] h-[8px] bg-stone-900" style={{ left: x(stats.q1), width: `max(${w(stats.q1, stats.q3)}, 3px)` }} />
      </div>
      )}
      <div className="relative grid grid-cols-11 gap-[2px] border-b-[1.5px] border-stone-900">
        {counts.map((c, ls) => {
          const n = blocksFor(c, unit);
          const rows = Array.from({ length: Math.ceil(n / perRow) }, (_, r) => Math.min(perRow, n - r * perRow));
          const g = ghost ? Math.ceil(blocksFor(ghost[ls], unit) / perRow) : 0;
          return (
            <div key={ls} className="relative flex flex-col-reverse items-center" style={{ height: H, gap: GAP }}>
              {rows.map((k, r) => (
                <div key={r} className="flex" style={{ gap: GAP }}>
                  {Array.from({ length: k }, (_, j) => <Face key={j} ls={ls} size={block} />)}
                </div>
              ))}
              {g > 0 && <div className="absolute inset-x-0 bottom-0 border-[1.5px] border-b-0 border-dashed border-stone-600" style={{ height: g * pitch }} />}
            </div>
          );
        })}
        {(lines === true || lines === 'avg') && <>
        <div className="absolute top-0 bottom-0 border-l-2 border-stone-900" style={{ left: x(stats.avg) }} />
        <span className="paper-cap absolute top-0" style={{ fontSize: lab, left: `calc(${x(stats.avg)} + 4px)` }}>average</span>
        </>}
        {(lines === true || lines === 'min') && <>
        <div className="absolute top-0 bottom-0 border-l-2 border-dotted border-[#b45309]" style={{ left: x(stats.min) }} />
        {/* Close to the average line: the label goes on the far side of its own line, so they can't overlap */}
        <span
          className="paper-cap absolute text-[#b45309] whitespace-nowrap"
          style={{
            fontSize: lab,
            top: lines === 'min' ? 0 : big ? 16 : 12,
            left: `calc(${x(stats.min)} + 4px)`,
            ...(lines === true && stats.avg - stats.min < 2.6 && stats.min >= 2 ? { left: x(stats.min), transform: 'translateX(calc(-100% - 4px))' } : {}),
          }}
        >worst-off</span>
        </>}
        {marker && <>
          <div className="absolute top-0 bottom-0 border-l-[3px]" style={{ left: x(marker.value), borderColor: marker.color }} />
          <span className="paper-cap absolute px-0.5" style={{ fontSize: big ? 13 : 11, top: big ? 34 : 24, left: x(marker.value), transform: marker.value < stats.avg ? 'translateX(calc(-100% - 5px))' : 'translateX(5px)', color: marker.color, background: 'rgba(239,231,211,.9)' }}>{marker.label}</span>
        </>}
      </div>
      <div className="grid grid-cols-11 gap-[2px] font-bold text-stone-700 text-center" style={{ fontSize: big ? 14 : 10.5, fontFamily: 'var(--font-geist-sans), Arial, sans-serif' }}>
        {counts.map((_, i) => <span key={i}>{i}</span>)}
      </div>
      {axisTitle && <span className="text-center font-bold text-stone-700" style={{ fontSize: big ? 13 : 11, fontFamily: 'var(--font-geist-sans), Arial, sans-serif' }}>Life satisfaction (0–10)</span>}
    </div>
  );
}