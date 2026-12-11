import React from 'react';
import { MEASURES, MEASURE_ORDER, SCALE_COPY, WORTH_RATIO, inequalityWord, spreadOfCounts, SPREAD_EPS, plusOneWorth, worthLabels, WORTH_STRIP_COPY, type MeasureId } from '@study';
import { SOCIETAL_UTILITY_TABLE, PERSONAL_UTILITY_TABLE } from '@/lib/utility';
import examples from '@/content/data/examples.json';

// ============================================================================
// The case-study pieces of the wiki. Each mirrors a part of a game level, with
// the same words (MEASURES, from the shared study kit) and the same numbers
// (examples.json is computed with the game's own population and bills):
//   MeasureCard  → the level's briefing        StartCountry, BillCase → the desk + newspaper p2
//   TradeOff     → newspaper p3 (rewarded / missed, for / against)
//   OtherVerdicts→ the other candidates' verdicts on the same bills
//   FourSocieties→ the L1/L2 debriefs           FourVerdicts → the final debrief
// Everything here is static: the wiki's only interactions are its links and
// the "mark as read" button.
// ============================================================================

type Stats = { avg: number; min: number; max: number; q1: number; q3: number; bottom: number };
type Bill = {
  id: string; name: string; description: string; counts: number[]; stats: Stats;
  scores: Record<MeasureId, number>; better: number; worse: number;
  groups: { name: string; band: string; n: number; d: number }[];
};
/** MDX here passes string props only (JS expressions are blocked), so lists come as "a, b". */
const list = (v: string | string[]) => (Array.isArray(v) ? v : v.split(',').map((x) => x.trim()).filter(Boolean));
const START = examples.start as { counts: number[]; stats: Stats; scores: Record<MeasureId, number> };
const BILLS = examples.bills as Record<string, Bill>;
const SOCIETIES = examples.societies as { id: string; people: number[]; share: number[]; scores: Record<MeasureId, number> }[];

/** The game's measure colours (L1 pink, L2 blue, L3 green, L4 purple). */
export const TONE: Record<MeasureId, string> = { nals: '#db2777', mwb: '#2563eb', nfi: '#059669', nps: '#7c3aed' };
/** d3.interpolateRdYlGn(ls / 10): the game's block colours. */
const FILLS = ['#a50026', '#d4322c', '#f16e43', '#fcac63', '#fedd8d', '#f9f7ae', '#d7ee8e', '#a4d86e', '#64bc61', '#22964f', '#006837'];
const UP = '#60a5fa', DOWN = '#f59e0b';
const card = 'bg-zinc-900 border border-zinc-800 rounded-xl p-5 shadow-xl my-8 text-zinc-200';
const cap = 'text-[11px] font-black uppercase tracking-widest';
const fmt = (d: number, dp = 2) => `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(dp)}`;
const dpFor = (m: MeasureId) => (m === 'mwb' ? 1 : 2);
const delta = (b: Bill, m: MeasureId) => b.scores[m] - START.scores[m];

// ── Block chart (the game's style: square faces, two to a row) ──────────────
function Face({ ls, size }: { ls: number; size: number }) {
  const mouth = ls <= 3 ? 'M3.6 8.5 Q6 6.3 8.4 8.5' : ls <= 6 ? 'M3.6 7.7 L8.4 7.7' : 'M3.6 7.2 Q6 9.6 8.4 7.2';
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" className="block">
      <rect x=".5" y=".5" width="11" height="11" rx="2" fill={FILLS[ls]} stroke="rgba(0,0,0,.3)" />
      <circle cx="3.7" cy="4.3" r=".9" fill="#1c1917" /><circle cx="8.3" cy="4.3" r=".9" fill="#1c1917" />
      <path d={mouth} fill="none" stroke="#1c1917" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  );
}
const UNITS = [1, 2, 5, 10, 20];
const blocksFor = (c: number, u: number) => (c > 0 ? Math.max(1, Math.round(c / u)) : 0);
const unitFor = (max: number) => UNITS.find((u) => Math.ceil(blocksFor(max, u) / 2) <= 10) ?? 20;

// One scale for every chart in the wiki, so the same country always looks the same
const UNIT = unitFor(Math.max(...START.counts, ...Object.values(BILLS).flatMap((b) => b.counts)));
const ROWS = Math.ceil(blocksFor(Math.max(...START.counts, ...Object.values(BILLS).flatMap((b) => b.counts)), UNIT) / 2);

function BlockChart({ counts, ghost, stats, label }: { counts: number[]; ghost?: number[]; stats?: Stats; label: string }) {
  const S = 14, G = 2, H = (ROWS + 2) * (S + G); // two spare rows for the marker labels
  const x = (v: number) => `${((v + 0.5) / 11) * 100}%`;
  return (
    <figure className="flex flex-col gap-1.5 min-w-0 m-0" aria-label={`${label}: number of citizens at each life satisfaction score, ${counts.join(', ')}`}>
      <figcaption className={`${cap} text-zinc-400`}>{label}</figcaption>
      {stats && (
        <div className="relative h-6">
          <span className={`${cap} absolute left-0 top-0.5 text-[10px] text-zinc-500`}>Spread</span>
          <div className="absolute top-[11px] border-t-2 border-zinc-300" style={{ left: x(stats.min), width: `${((stats.max - stats.min) / 11) * 100}%` }} />
          <div className="absolute top-[6px] h-3 border-l-2 border-zinc-300" style={{ left: x(stats.min) }} />
          <div className="absolute top-[6px] h-3 border-l-2 border-zinc-300" style={{ left: x(stats.max) }} />
          <div className="absolute top-[7px] h-2.5 bg-zinc-300" style={{ left: x(stats.q1), width: `max(${((stats.q3 - stats.q1) / 11) * 100}%, 3px)` }} />
        </div>
      )}
      <div className="relative grid grid-cols-11 gap-[3px] border-b-2 border-zinc-400">
        {counts.map((c, ls) => {
          const n = blocksFor(c, UNIT);
          const rows = Array.from({ length: Math.ceil(n / 2) }, (_, r) => (r * 2 + 2 <= n ? 2 : 1));
          const g = ghost ? Math.ceil(blocksFor(ghost[ls], UNIT) / 2) : 0;
          return (
            <div key={ls} className="relative flex flex-col-reverse items-center" style={{ height: H, gap: G }}>
              {rows.map((k, r) => <div key={r} className="flex" style={{ gap: G }}>{Array.from({ length: k }, (_, j) => <Face key={j} ls={ls} size={S} />)}</div>)}
              {g > 0 && <div className="absolute inset-x-0 bottom-0 border-2 border-b-0 border-dashed border-zinc-500" style={{ height: g * (S + G) }} />}
            </div>
          );
        })}
        {stats && <>
          <div className="absolute top-0 bottom-0 border-l-2 border-zinc-100" style={{ left: x(stats.avg) }} />
          <span className={`${cap} absolute top-0 text-[10px] text-zinc-100`} style={{ left: `calc(${x(stats.avg)} + 4px)` }}>average</span>
          <div className="absolute top-0 bottom-0 border-l-2 border-dotted" style={{ left: x(stats.min), borderColor: DOWN }} />
          <span className={`${cap} absolute top-4 text-[10px]`} style={{ left: `calc(${x(stats.min)} + 4px)`, color: DOWN }}>worst-off</span>
        </>}
      </div>
      <div className="grid grid-cols-11 gap-[3px] text-xs font-bold text-zinc-400 text-center">{counts.map((_, i) => <span key={i}>{i}</span>)}</div>
      <span className="text-center text-xs font-bold text-zinc-400">Life satisfaction (0–10)</span>
    </figure>
  );
}

/** Average and worst-off in a row, with the change from the start if given. */
function StatLine({ s, prev, counts, prevCounts }: { s: Stats; prev?: Stats; counts: number[]; prevCounts?: number[] }) {
  const sd = spreadOfCounts(counts), dSd = prevCounts ? sd - spreadOfCounts(prevCounts) : undefined;
  const item = (name: string, value: string, d?: number, eps = 0.005, f = (v: number) => v.toFixed(2)) => (
    <span className="flex items-baseline gap-1.5">
      <span className="text-sm text-zinc-400">{name}</span>
      <span className="text-lg font-black text-zinc-100 tabular-nums">{value}</span>
      {d !== undefined && (Math.abs(d) < eps
        ? <span className="text-sm font-bold text-zinc-500">–</span>
        : <span className="text-sm font-bold" style={{ color: d > 0 ? UP : DOWN }}>{d > 0 ? '▲' : '▼'} {f(Math.abs(d))}</span>)}
    </span>
  );
  return (
    <div className="flex flex-wrap gap-x-8 gap-y-2 mt-4">
      {item('Average', s.avg.toFixed(2), prev && s.avg - prev.avg)}
      {item('Worst-off', s.min.toFixed(1), prev && s.min - prev.min, 0.05, (v) => v.toFixed(1))}
      {/* Inequality as a word, as in the game's newspaper (▲ = more unequal) */}
      <span className="flex items-baseline gap-1.5">
        <span className="text-sm text-zinc-400">Inequality</span>
        <span className="text-lg font-black text-zinc-100">{inequalityWord(sd)}</span>
        {dSd !== undefined && (Math.abs(dSd) < SPREAD_EPS
          ? <span className="text-sm font-bold text-zinc-500">–</span>
          : <span className="text-sm font-bold" style={{ color: dSd > 0 ? DOWN : UP }}>{dSd > 0 ? '▲' : '▼'}</span>)}
      </span>
    </div>
  );
}

const unitNote = `One block = ${UNIT} ${UNIT === 1 ? 'citizen' : 'citizens'} (of ${examples.population}).`;

// ── The scale every measure sits on: how strongly it leans towards worse-off people ──
/** Measures met by each point in the guide (the scale first appears with the first middle
 *  measure, as in the game's Level 3; the 28% point joins with the second). */
const MET: Record<MeasureId, MeasureId[]> = {
  nals: ['nals', 'mwb', 'nfi', 'nps'],
  mwb: ['nals', 'mwb', 'nfi', 'nps'],
  nfi: ['nals', 'mwb', 'nfi'],
  nps: ['nals', 'mwb', 'nfi', 'nps'],
};

function ScaleBar({ highlight, upTo }: { highlight?: MeasureId; upTo?: MeasureId }) {
  // Same layout as the game: Maximise and Intermediate above the line (Intermediate starting at its
  // dot), Light centred and Full right-aligned below, so no two labels collide.
  const PLACE: Record<MeasureId, ['above' | 'below', string]> = {
    nals: ['above', 'translate-x-0 text-left'], nfi: ['above', '-translate-x-[6px] text-left'],
    nps: ['below', '-translate-x-1/2 text-center'], mwb: ['below', '-translate-x-full text-right'],
  };
  const shown = MEASURE_ORDER.filter((k) => (upTo ? MET[upTo].includes(k) : true));
  const fade = (k: MeasureId) => (!highlight || highlight === k ? 1 : 0.5);
  const label = (k: MeasureId) => {
  const l = MEASURES[k].lean;
  const [place, pos] = PLACE[k];
  return (
      <span key={k} className={`absolute ${place === 'above' ? 'bottom-1' : 'top-1'} whitespace-nowrap text-xs font-bold ${pos}`} style={{ left: `${l}%`, color: TONE[k], opacity: fade(k) }}>
        {MEASURES[k].abbr} <span className="font-normal text-zinc-400">{l}%</span>
      </span>
    );
  };
  return (
    <div className="my-5" role="img" aria-label={`${SCALE_COPY.question} ${shown.map((k) => `${MEASURES[k].abbr}: ${MEASURES[k].lean}%`).join(', ')}`}>
      <div className="relative h-6 mx-3">{shown.filter((k) => PLACE[k][0] === 'above').map(label)}</div>
      <div className="relative h-4 mx-3">
        <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-1.5 rounded-full" style={{ background: `linear-gradient(90deg, ${TONE.nals}, ${TONE.mwb})`, opacity: 0.35 }} />
        <div className="absolute left-0 top-0 bottom-0 border-l-2 border-zinc-500" />
        <div className="absolute right-0 top-0 bottom-0 border-r-2 border-zinc-500" />
        {shown.map((k) => (
          <div key={k} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-zinc-900" style={{ left: `${MEASURES[k].lean}%`, background: TONE[k], width: highlight === k ? 18 : 12, height: highlight === k ? 18 : 12, opacity: fade(k) }} />
        ))}
      </div>
      <div className="relative h-6 mx-3">{shown.filter((k) => PLACE[k][0] === 'below').map(label)}</div>
      <p className="text-xs text-zinc-400 mt-1 mb-0"><b className="text-zinc-300">{SCALE_COPY.question}</b> {SCALE_COPY.ends}</p>
    </div>
  );
}

/** The scale on its own, with all four measures marked (for the overview page at the end). */
export function MeasureScale() {
  return <div className={card}><span className={`${cap} text-zinc-400`}>One scale, four measures</span><ScaleBar /></div>;
}

// ── WorthStrip: what a +1 is worth from each score (as the game's strip) ────
/** One bar per score, labelled as a multiple of a rise from 8 to 9 ("12½×" … "1×"): the same
 *  values and labels as the strip under the game's chart in Levels 3 and 4 (study kit). */
function WorthStrip({ id }: { id: 'nfi' | 'nps' }) {
  const curve = id === 'nfi' ? SOCIETAL_UTILITY_TABLE : PERSONAL_UTILITY_TABLE;
  const v = plusOneWorth(curve);
  const labels = worthLabels(curve, id === 'nfi' ? 'others' : 'own');
  const top = Math.max(...v);
  return (
    <div className="my-5" role="img" aria-label={`${WORTH_STRIP_COPY.title}, from each score: ${labels.slice(0, 10).map((l, ls) => `${ls} to ${ls + 1}: ${l}`).join(', ')}. ${WORTH_STRIP_COPY.base}.`}>
      <div className="flex flex-wrap items-baseline gap-x-2 mb-1">
        <span className={`${cap} text-zinc-400`}>{WORTH_STRIP_COPY.title}</span>
        <span className="text-xs text-zinc-500">{WORTH_STRIP_COPY.base}</span>
      </div>
      <div className="flex items-end h-14 border-b border-zinc-600 mx-3">
        {v.map((x, ls) => (
          <div key={ls} className="flex-1 h-full flex items-end justify-center px-[2px]">
            <div className="w-full rounded-t-sm" style={{ height: `${x > 0 ? Math.max(6, (x / top) * 100) : 0}%`, background: TONE[id] }} />
          </div>
        ))}
      </div>
      <div className="flex mx-3 mt-1">
        {labels.map((l, ls) => <span key={ls} className="flex-1 text-center text-[10px] font-black tabular-nums" style={{ color: TONE[id] }}>{l}</span>)}
      </div>
      <div className="flex mx-3 text-[10px] text-zinc-500">
        {v.map((_, ls) => <span key={ls} className="flex-1 text-center">{ls}</span>)}
      </div>
    </div>
  );
}

// ── MeasureCard: what the measure is (the briefing) ─────────────────────────
export function MeasureCard({ id }: { id: MeasureId }) {
  const m = MEASURES[id];
  return (
    <div className={card} style={{ borderTop: `4px solid ${TONE[id]}` }}>
      <span className={cap} style={{ color: TONE[id] }}>Case study · the measure</span>
      <h4 className="text-2xl font-black text-white mt-1 mb-1">{m.name}</h4>
      <p className="text-zinc-300 mb-4">A measure that {m.oneLine}.</p>
      {/* The scale only appears from the first middle measure on (as in the game). */}
      {(id === 'nfi' || id === 'nps') && <ScaleBar highlight={id} upTo={id} />}
      {(id === 'nfi' || id === 'nps') && <WorthStrip id={id} />}
      <div className="grid sm:grid-cols-2 gap-4 text-sm">
        <div><span className={`${cap} text-zinc-500`}>How it is calculated</span><p className="mt-1 text-zinc-200 leading-snug">{m.calculation}</p></div>
        <div><span className={`${cap} text-zinc-500`}>How it counts a 1-point rise</span><p className="mt-1 text-zinc-200 leading-snug">{m.rule}</p></div>
      </div>
    </div>
  );
}

// ── StartCountry: the country every case study starts from ─────────────────
export function StartCountry() {
  return (
    <div className={`${card} p-6`}>
      <BlockChart counts={START.counts} stats={START.stats} label="The starting country" />
      <StatLine s={START.stats} counts={START.counts} />
      <p className="mt-4 mb-0 text-xs text-zinc-500">{unitNote}</p>
    </div>
  );
}

// ── BillCase: one real bill from the game, judged by this measure ──────────
export function BillCase({ measure, bill }: { measure: MeasureId; bill: string }) {
  const b = BILLS[bill];
  const m = MEASURES[measure];
  const d = delta(b, measure);
  const scale = Math.max(1.5, ...b.groups.map((g) => Math.abs(g.d)));
  return (
    <div className={`${card} p-6`}>
      <div className="flex flex-wrap justify-between items-baseline gap-2 mb-1">
        <h5 className="text-xl font-black text-white m-0">{b.name}</h5>
        <span className="text-base font-black" style={{ color: d >= 0 ? UP : DOWN }}>{m.abbr} {d >= 0 ? '▲' : '▼'} {fmt(d, dpFor(measure))}</span>
      </div>
      <p className="text-sm text-zinc-400 mt-0 mb-5">{b.description}</p>
      <BlockChart counts={b.counts} ghost={START.counts} stats={b.stats} label="After the bill (dashed: before)" />
      <StatLine s={b.stats} prev={START.stats} counts={b.counts} prevCounts={START.counts} />
      <div className="mt-2 text-sm">
        <span className="font-bold" style={{ color: UP }}>{b.better}% better off</span>
        <span className="text-zinc-500"> · </span>
        <span className="font-bold" style={{ color: DOWN }}>{b.worse}% worse off</span>
      </div>
      <span className={`${cap} block mt-6 mb-2 text-zinc-400`}>Who gained and who lost</span>
      <div className="flex flex-col gap-1.5">
        {b.groups.map((g) => {
          const col = g.d > 0.05 ? UP : g.d < -0.05 ? DOWN : '#a1a1aa';
          return (
            <div key={g.name} className="grid grid-cols-[minmax(120px,170px)_minmax(0,1fr)_72px] gap-3 items-center text-sm">
              <span><b className="text-zinc-200">{g.name}</b> <span className="text-xs text-zinc-500">LS {g.band}</span></span>
              <div className="relative h-5">
                {Math.abs(g.d) > 0.05 && <div className="absolute top-0.5 bottom-0.5 rounded-sm" style={{ background: col, width: `${(Math.abs(g.d) / scale) * 50}%`, ...(g.d > 0 ? { left: '50%' } : { right: '50%' }) }} />}
                <div className="absolute left-1/2 top-0 bottom-0 border-l border-zinc-400" />
              </div>
              <span className="text-right font-bold" style={{ color: col }}>{fmt(g.d, 1)} LS</span>
            </div>
          );
        })}
      </div>
      <p className="mt-5 mb-0 text-xs text-zinc-500">{unitNote} Bars: each group’s average change, by where they started.</p>
    </div>
  );
}

// ── TradeOff: what it rewarded and missed, and its pros and cons ────────────
export function TradeOff({ id }: { id: MeasureId }) {
  const m = MEASURES[id];
  return (
    <div className={card}>
      <span className={`${cap} text-zinc-400`}>The trade-off</span>
      <div className="grid sm:grid-cols-2 gap-3 mt-3">
        <div className="rounded-lg p-3 border-t-4" style={{ borderColor: '#16a34a', background: 'rgba(22,163,74,.12)' }}>
          <span className={cap} style={{ color: '#4ade80' }}>{m.abbr} rewards</span>
          <p className="mt-1 text-sm leading-snug">{m.rewards}</p>
        </div>
        <div className="rounded-lg p-3 border-t-4" style={{ borderColor: '#dc2626', background: 'rgba(220,38,38,.12)' }}>
          <span className={cap} style={{ color: '#f87171' }}>{m.abbr} misses</span>
          <p className="mt-1 text-sm leading-snug">{m.misses}</p>
        </div>
      </div>
      <div className="mt-4 grid gap-2 text-sm">
        <p className="m-0"><span className={`${cap} px-1.5 py-0.5 rounded mr-2 text-white`} style={{ background: '#16a34a' }}>For</span>{m.pro}</p>
        <p className="m-0"><span className={`${cap} px-1.5 py-0.5 rounded mr-2 text-white`} style={{ background: '#dc2626' }}>Against</span>{m.con}</p>
      </div>
    </div>
  );
}

// ── OtherVerdicts: the same bills, judged by every measure ──────────────────
export function OtherVerdicts({ measure, bills }: { measure: MeasureId; bills: string | string[] }) {
  return (
    <div className={card}>
      <span className={`${cap} text-zinc-400`}>The same bills, judged by every measure</span>
      <div className="overflow-x-auto mt-3">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr>
              <th className="text-left border-b-2 border-zinc-700 px-2 py-1.5">Bill</th>
              {MEASURE_ORDER.map((k) => (
                <th key={k} className="border-b-2 border-zinc-700 px-2 py-1.5 text-center" style={{ color: TONE[k], background: k === measure ? 'rgba(255,255,255,.06)' : undefined }}>{MEASURES[k].abbr}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list(bills).map((id) => {
              const b = BILLS[id];
              return (
                <tr key={id}>
                  <td className="border-b border-zinc-800 px-2 py-1.5 font-semibold">{b.name}</td>
                  {MEASURE_ORDER.map((k) => {
                    const d = delta(b, k);
                    const same = Math.abs(d) < (k === 'mwb' ? 0.05 : 0.005);
                    return (
                      <td key={k} className="border-b border-zinc-800 px-2 py-1.5 text-center font-bold tabular-nums" style={{ color: same ? '#a1a1aa' : d > 0 ? UP : DOWN, background: k === measure ? 'rgba(255,255,255,.06)' : undefined }}>
                        {same ? 'no change' : `${d > 0 ? '▲' : '▼'} ${fmt(d, dpFor(k))}`}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-zinc-500">The change in each measure if the bill were passed. Each measure has its own scale, so compare the direction and order, not the size of the numbers across columns.</p>
    </div>
  );
}

// ── FourSocieties: four small societies to compare (the debriefs) ─────────
const LEVELS = [2, 4, 6, 8, 10]; // examples.json "people" counts are at these scores
export function FourSocieties() {
  return (
    <div className={card}>
      <span className={`${cap} text-zinc-400`}>Four societies</span>
      <div className="grid sm:grid-cols-2 gap-4 mt-3">
        {SOCIETIES.map((s) => {
          const total = s.people.reduce((a, b) => a + b, 0);
          const who = s.people.map((n, i) => (n ? `${n} at ${LEVELS[i]}` : '')).filter(Boolean).join(', ');
          return (
            <div key={s.id} className="rounded-lg border border-zinc-800 p-3">
              <span className="font-black text-white">Society {s.id}</span>
              <div className="mt-1 grid grid-cols-11 gap-[2px] items-end h-20 border-b border-zinc-500">
                {s.share.map((v, ls) => <div key={ls} style={{ height: `${v}%`, background: FILLS[ls] }} className="rounded-t-sm" />)}
              </div>
              <div className="grid grid-cols-11 gap-[2px] text-[10px] text-zinc-500 text-center">{s.share.map((_, i) => <span key={i}>{i}</span>)}</div>
              <p className="mt-2 mb-0 text-xs text-zinc-400">{total} people: {who}.</p>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-zinc-500 mt-2">Bars: the share of people at each life satisfaction score (0–10).</p>
    </div>
  );
}

// ── FourVerdicts: how each measure scores the four societies ────────────────
export function FourVerdicts({ measures }: { measures?: string }) {
  const ks = measures ? (list(measures) as MeasureId[]) : MEASURE_ORDER;
  return (
    <div className={card}>
      <span className={`${cap} text-zinc-400`}>{ks.length === 4 ? 'Four societies, four verdicts' : `The four societies, judged by ${ks.map((k) => MEASURES[k].abbr).join(' and ')}`}</span>
      <div className="overflow-x-auto mt-3">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr>
              <th className="text-left border-b-2 border-zinc-700 px-2 py-1.5">Society</th>
              {ks.map((k) => <th key={k} className="border-b-2 border-zinc-700 px-2 py-1.5 text-center" style={{ color: TONE[k] }}>{MEASURES[k].abbr}</th>)}
            </tr>
          </thead>
          <tbody>
            {SOCIETIES.map((s) => (
              <tr key={s.id}>
                <td className="border-b border-zinc-800 px-2 py-1.5 font-semibold">Society {s.id}</td>
                {ks.map((k) => {
                  const top = Math.max(...SOCIETIES.map((x) => x.scores[k])) === s.scores[k];
                  return <td key={k} className="border-b border-zinc-800 px-2 py-1.5 text-center tabular-nums" style={top ? { color: TONE[k], fontWeight: 900 } : undefined}>{k === 'mwb' ? `LS ${s.scores[k]}` : s.scores[k].toFixed(2)}{top ? ' ★' : ''}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-zinc-500">★ = the society that measure rates best.{ks.length === 4 ? ' Every measure picks a different society.' : ''}</p>
    </div>
  );
}

/** A measure's place on the scale, e.g. "39%", from the study kit (so the wiki can't drift from the game). */
export function Lean({ id }: { id: MeasureId }) {
  return <>{MEASURES[id].lean}%</>;
}

/** The within-one-valuer worth ratio, e.g. "13½", from the study kit (WORTH_RATIO). */
export function Worth({ of }: { of: 'others' | 'own' }) {
  return <>{WORTH_RATIO[of]}</>;
}
