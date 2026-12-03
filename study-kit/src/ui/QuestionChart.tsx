'use client';
import React from 'react';

// ============================================================================
// Chart for the questionnaire's "society" questions, drawn in the game's block
// style (q-0.9): square face blocks stacked two to a row like building blocks,
// one block = PER_BLOCK people, colour from red (LS 0) to green (LS 10) and a
// frown / flat / smile face – the same look as the game's chart (D3Chart
// 'blocks') and the wiki's.
//
// Drawn here (not with the apps' game chart) so both groups see exactly the
// same picture with no hover tooltips. The number of people is written above
// each column, so the charts can be read exactly.
// charts.json counts are multiples of PER_BLOCK, so every block is whole.
// ============================================================================

export const PER_BLOCK = 5;
const PER_ROW = 2; // blocks side by side in each column, as in the game
const S = 12; // block size (SVG units)
const GAP = 1.5;
const M = { top: 18, right: 6, bottom: 36, left: 6 };

/** d3.interpolateRdYlGn(ls / 10) for LS 0–10 (matches the game's block colours). */
const FILLS = ['#a50026', '#d4322c', '#f16e43', '#fcac63', '#fedd8d', '#f9f7ae', '#d7ee8e', '#a4d86e', '#64bc61', '#22964f', '#006837'];
const INK = '#1c1917';

/** The game's block face: frown at 0–3, flat at 4–6, smile at 7–10. */
function mouth(ls: number) {
  const y = S * 0.64, x1 = S * 0.3, x2 = S * 0.7, bend = S * 0.12;
  if (ls <= 3) return `M ${x1} ${y + bend * 0.6} Q ${S / 2} ${y - bend} ${x2} ${y + bend * 0.6}`;
  if (ls <= 6) return `M ${x1} ${y} L ${x2} ${y}`;
  return `M ${x1} ${y - bend * 0.4} Q ${S / 2} ${y + bend * 1.2} ${x2} ${y - bend * 0.4}`;
}

export function QuestionChart({ id, counts, yMax }: { id: string; counts: number[]; yMax: number; perRow?: number }) {
  const COL_W = PER_ROW * S + GAP + 8; // column width incl. gap between columns
  const peoplePerRow = PER_ROW * PER_BLOCK;
  const rows = Math.ceil(yMax / peoplePerRow);
  const ROW_H = S + GAP;
  const plotW = counts.length * COL_W;
  const plotH = rows * ROW_H;
  const W = M.left + plotW + M.right;
  const H = M.top + plotH + M.bottom;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`Number of people at each life satisfaction score: ${counts.join(', ')}`}>
      <defs>
        {FILLS.map((fill, ls) => (
          <symbol key={ls} id={`qb-${id}-${ls}`} viewBox={`0 0 ${S} ${S}`}>
            <rect width={S} height={S} rx={Math.max(2, S * 0.16)} fill={fill} stroke="rgba(0,0,0,.22)" strokeWidth={1} />
            <circle cx={S * 0.31} cy={S * 0.36} r={S * 0.075} fill={INK} />
            <circle cx={S * 0.69} cy={S * 0.36} r={S * 0.075} fill={INK} />
            <path d={mouth(ls)} fill="none" stroke={INK} strokeWidth={S * 0.09} strokeLinecap="round" />
          </symbol>
        ))}
      </defs>

      {/* baseline only: with two blocks to a row (and an odd block centred on top) tower
          height isn't a linear people scale, so there is no y-axis – the count above
          each column gives the exact number */}
      <line x1={M.left} x2={M.left + plotW} y1={M.top + plotH} y2={M.top + plotH} stroke="#52525b" strokeWidth={1.2} />

      {/* towers of blocks, two to a row; an odd top block sits centred, as in the game */}
      {counts.map((n, ls) => {
        const blocks = n > 0 ? Math.max(1, Math.round(n / PER_BLOCK)) : 0;
        const x0 = M.left + ls * COL_W + (COL_W - (PER_ROW * S + GAP)) / 2;
        const towerRows = Math.ceil(blocks / PER_ROW);
        return (
          <g key={ls}>
            {Array.from({ length: blocks }, (_, k) => {
              const row = Math.floor(k / PER_ROW);
              const alone = k === blocks - 1 && blocks % PER_ROW === 1;
              const x = alone ? x0 + (S + GAP) / 2 : x0 + (k % PER_ROW) * (S + GAP);
              return <use key={k} href={`#qb-${id}-${ls}`} x={x} y={M.top + plotH - (row + 1) * ROW_H + GAP} width={S} height={S} />;
            })}
            {n > 0 && (
              <text x={M.left + ls * COL_W + COL_W / 2} y={M.top + plotH - towerRows * ROW_H - 3} fontSize={10.5} fontWeight={700} fill="#f4f4f5" textAnchor="middle">{n}</text>
            )}
            <text x={M.left + ls * COL_W + COL_W / 2} y={M.top + plotH + 14} fontSize={11} fontWeight={700} fill="#e4e4e7" textAnchor="middle">{ls}</text>
          </g>
        );
      })}
      <text x={M.left + plotW / 2} y={H - 4} fontSize={11.5} fontWeight={700} fill="#d4d4d8" textAnchor="middle">Life satisfaction (0–10)</text>
    </svg>
  );
}