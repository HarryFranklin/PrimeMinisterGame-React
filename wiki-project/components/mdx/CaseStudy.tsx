'use client';
import React, { useState } from 'react';
import { MEASURES, MEASURE_ORDER, MEASURE_CHECK_PROMPT, MEASURE_CHECK_WRONG, type MeasureId } from '@study';
import examples from '@/content/data/examples.json';

// ============================================================================
// The case-study pieces of the wiki. Each mirrors a part of a game level, with
// the same words (MEASURES, from the shared study kit) and the same numbers
// (examples.json is computed with the game's own population and bills):
//   MeasureCard  → the level's briefing        BillCase  → the desk + newspaper p2
//   TradeOff     → newspaper p3 (rewarded / missed, for / against)
//   OtherVerdicts→ the other candidates' verdicts on the same bills
//   QuickCheck   → the press conference         SocietyChooser → the L1/L2 debriefs
//   FourVerdicts → the final debrief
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

function BlockChart({ counts, ghost, unit, stats, label }: { counts: number[]; ghost?: number[]; unit: number; stats?: Stats; label: string }) {
  const S = 10, G = 1.5, H = 10 * (S + G);
  const x = (v: number) => `${((v + 0.5) / 11) * 100}%`;
  return (
    <figure className="flex flex-col gap-1 min-w-0" aria-label={`${label}: number of citizens at each life satisfaction score, ${counts.join(', ')}`}>
      <figcaption className={`${cap} text-zinc-400`}>{label}</figcaption>
      {stats && (
        <div className="relative h-5">
          <span className={`${cap} absolute left-0 top-0.5 text-[9.5px] text-zinc-500`}>Spread</span>
          <div className="absolute top-[9px] border-t-2 border-zinc-300" style={{ left: x(stats.min), width: `${((stats.max - stats.min) / 11) * 100}%` }} />
          <div className="absolute top-[5px] h-2.5 border-l-2 border-zinc-300" style={{ left: x(stats.min) }} />
          <div className="absolute top-[5px] h-2.5 border-l-2 border-zinc-300" style={{ left: x(stats.max) }} />
          <div className="absolute top-[6px] h-2 bg-zinc-300" style={{ left: x(stats.q1), width: `max(${((stats.q3 - stats.q1) / 11) * 100}%, 3px)` }} />
        </div>
      )}
      <div className="relative grid grid-cols-11 gap-[2px] border-b-[1.5px] border-zinc-400">
        {counts.map((c, ls) => {
          const n = blocksFor(c, unit);
          const rows = Array.from({ length: Math.ceil(n / 2) }, (_, r) => (r * 2 + 2 <= n ? 2 : 1));
          const g = ghost ? Math.ceil(blocksFor(ghost[ls], unit) / 2) : 0;
          return (
            <div key={ls} className="relative flex flex-col-reverse items-center" style={{ height: H, gap: G }}>
              {rows.map((k, r) => <div key={r} className="flex" style={{ gap: G }}>{Array.from({ length: k }, (_, j) => <Face key={j} ls={ls} size={S} />)}</div>)}
              {g > 0 && <div className="absolute inset-x-0 bottom-0 border-[1.5px] border-b-0 border-dashed border-zinc-500" style={{ height: g * (S + G) }} />}
            </div>
          );
        })}
        {stats && <>
          <div className="absolute top-0 bottom-0 border-l-2 border-zinc-100" style={{ left: x(stats.avg) }} />
          <span className={`${cap} absolute top-0 text-[9.5px] text-zinc-100`} style={{ left: `calc(${x(stats.avg)} + 4px)` }}>average</span>
          <div className="absolute top-0 bottom-0 border-l-2 border-dotted" style={{ left: x(stats.min), borderColor: DOWN }} />
          <span className={`${cap} absolute top-3 text-[9.5px]`} style={{ left: `calc(${x(stats.min)} + 4px)`, color: DOWN }}>worst-off</span>
        </>}
      </div>
      <div className="grid grid-cols-11 gap-[2px] text-[10.5px] font-bold text-zinc-400 text-center">{counts.map((_, i) => <span key={i}>{i}</span>)}</div>
      <span className="text-center text-[11px] font-bold text-zinc-400">Life satisfaction (0–10)</span>
    </figure>
  );
}

function StatsPanel({ s, prev }: { s: Stats; prev?: Stats }) {
  const row = (name: string, value: string, d?: number, goodUp = true, f = (v: number) => v.toFixed(2), eps = 0.005) => (
    <div className="flex justify-between items-baseline gap-2 border-b border-zinc-800 py-1">
      <span className="text-[13px] text-zinc-400">{name}</span>
      <span className="flex gap-1.5 items-baseline">
        <span className="font-bold text-zinc-100 tabular-nums">{value}</span>
        {d !== undefined && (Math.abs(d) < eps
          ? <span className="text-xs font-bold text-zinc-500">–</span>
          : <span className="text-xs font-bold" style={{ color: d > 0 === goodUp ? UP : DOWN }}>{d > 0 ? '▲' : '▼'} {f(Math.abs(d))}</span>)}
      </span>
    </div>
  );
  return (
    <div className="flex flex-col justify-center min-w-0">
      {row('Average', `LS ${s.avg.toFixed(2)}`, prev && s.avg - prev.avg)}
      {row('Worst-off', `LS ${s.min.toFixed(1)}`, prev && s.min - prev.min, true, (v) => v.toFixed(1), 0.05)}
      {row('Spread', `LS ${s.min.toFixed(1)}–${s.max.toFixed(1)}`)}
      {row('Middle half', `LS ${s.q1.toFixed(1)}–${s.q3.toFixed(1)}`)}
      {row('At LS 0–2', `${Math.round(s.bottom * 100)}%`, prev && s.bottom - prev.bottom, false, (v) => `${Math.round(v * 100)}%`)}
    </div>
  );
}

// ── MeasureCard: what the measure is (the briefing) ─────────────────────────
export function MeasureCard({ id }: { id: MeasureId }) {
  const m = MEASURES[id];
  return (
    <div className={card} style={{ borderTop: `4px solid ${TONE[id]}` }}>
      <span className={cap} style={{ color: TONE[id] }}>Case study · the measure</span>
      <h4 className="text-2xl font-black text-white mt-1 mb-1">{m.name} ({m.abbr})</h4>
      <p className="text-zinc-300 mb-4">A measure that {m.oneLine}.</p>
      <div className="grid sm:grid-cols-2 gap-4 text-sm">
        <div><span className={`${cap} text-zinc-500`}>How it is calculated</span><p className="mt-1 text-zinc-200 leading-snug">{m.calculation}</p></div>
        <div><span className={`${cap} text-zinc-500`}>How it counts a 1-point rise</span><p className="mt-1 text-zinc-200 leading-snug">{m.rule}</p></div>
      </div>
    </div>
  );
}

// ── BillCase: two real bills from the game, judged by this measure ──────────
export function BillCase({ measure, bills }: { measure: MeasureId; bills: string | string[] }) {
  const bs = list(bills).map((b) => BILLS[b]);
  const unit = unitFor(Math.max(...START.counts, ...bs.flatMap((b) => b.counts)));
  const m = MEASURES[measure];
  const scale = Math.max(1.5, ...bs.flatMap((b) => b.groups.map((g) => Math.abs(g.d))));
  return (
    <div className={card}>
      <span className={`${cap} text-zinc-400`}>The starting country</span>
      <div className="grid md:grid-cols-[minmax(0,1fr)_200px] gap-5 mt-2 mb-6">
        <BlockChart counts={START.counts} unit={unit} stats={START.stats} label="Before any bill" />
        <StatsPanel s={START.stats} />
      </div>
      {bs.map((b) => {
        const d = delta(b, measure);
        return (
          <div key={b.id} className="border-t-2 border-zinc-700 pt-4 mt-4">
            <div className="flex flex-wrap justify-between items-baseline gap-2">
              <h5 className="text-lg font-black text-white">{b.name}</h5>
              <span className="text-sm font-bold" style={{ color: d >= 0 ? UP : DOWN }}>{m.abbr} {d >= 0 ? '▲' : '▼'} {fmt(d, dpFor(measure))}</span>
            </div>
            <p className="text-sm text-zinc-400 mb-3">{b.description}</p>
            <div className="grid md:grid-cols-[minmax(0,1fr)_200px] gap-5">
              <BlockChart counts={b.counts} ghost={START.counts} unit={unit} stats={b.stats} label="After the bill (dashed: before)" />
              <StatsPanel s={b.stats} prev={START.stats} />
            </div>
            <div className="mt-3 text-sm">
              <span className="font-bold" style={{ color: UP }}>{b.better}% better off</span>
              <span className="text-zinc-500"> · </span>
              <span className="font-bold" style={{ color: DOWN }}>{b.worse}% worse off</span>
            </div>
            <div className="mt-2 flex flex-col">
              {b.groups.map((g) => {
                const col = g.d > 0.05 ? UP : g.d < -0.05 ? DOWN : '#a1a1aa';
                return (
                  <div key={g.name} className="grid grid-cols-[150px_minmax(0,1fr)_64px] gap-2 items-center border-b border-zinc-800 py-0.5 text-sm">
                    <span><b className="text-zinc-200">{g.name}</b> <span className="text-xs text-zinc-500">LS {g.band}</span></span>
                    <div className="relative h-4">
                      {Math.abs(g.d) > 0.05 && <div className="absolute top-0.5 bottom-0.5" style={{ background: col, width: `${(Math.abs(g.d) / scale) * 50}%`, ...(g.d > 0 ? { left: '50%' } : { right: '50%' }) }} />}
                      <div className="absolute left-1/2 top-0 bottom-0 border-l border-zinc-400" />
                    </div>
                    <span className="text-right font-bold" style={{ color: col }}>{fmt(g.d, 1)} LS</span>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      <p className="mt-4 text-xs text-zinc-500">One block = {unit} {unit === 1 ? 'citizen' : 'citizens'} (of {examples.population}). Bars: each group’s average change, by where they started. The same country and bills appear in every case study.</p>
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

// ── QuickCheck: the press conference's two questions ─────────────────────────
function Question({ prompt, options, correct, explain }: { prompt: string; options: string[]; correct: number; explain: string }) {
  const [pick, setPick] = useState<number | null>(null);
  return (
    <div className="mt-4">
      <p className="font-semibold text-zinc-100 mb-2">{prompt}</p>
      <div className="flex flex-col gap-2">
        {options.map((o, i) => {
          const chosen = pick === i, right = i === correct;
          const style = pick === null ? 'border-zinc-700 hover:border-zinc-500' : right ? 'border-green-500 bg-green-500/10' : chosen ? 'border-red-500 bg-red-500/10' : 'border-zinc-800 opacity-60';
          return (
            <button key={i} type="button" disabled={pick !== null} onClick={() => setPick(i)} className={`text-left rounded-lg border-2 px-3 py-2 text-sm transition-colors ${style} ${pick === null ? 'cursor-pointer' : 'cursor-default'}`}>
              {o}
            </button>
          );
        })}
      </div>
      {pick !== null && <p className={`mt-2 text-sm ${pick === correct ? 'text-green-400' : 'text-red-400'}`}><b>{pick === correct ? 'Right.' : 'Not quite.'}</b> <span className="text-zinc-300">{explain}</span></p>}
    </div>
  );
}

export function QuickCheck({ id, bills }: { id: MeasureId; bills: string | string[] }) {
  const m = MEASURES[id];
  const opts = [id, ...MEASURE_CHECK_WRONG[id]];
  const rot = (m.level - 1) % 3; // vary the right answer's position, as in the game
  const order = [...opts.slice(rot), ...opts.slice(0, rot)];
  const bs = list(bills).map((b) => BILLS[b]);
  const better = delta(bs[0], id) >= delta(bs[1], id) ? 0 : 1;
  return (
    <div className={card} style={{ borderTop: `4px solid ${TONE[id]}` }}>
      <span className={cap} style={{ color: TONE[id] }}>Quick check</span>
      <Question prompt={`${MEASURE_CHECK_PROMPT} (${m.abbr})`} options={order.map((k) => MEASURES[k].rephrasing)} correct={order.indexOf(id)}
        explain={`${m.abbr} ${m.oneLine}.`} />
      <Question prompt={`Which of these two bills would raise ${m.abbr} more?`} options={bs.map((b) => b.name)} correct={better}
        explain={`${bs[better].name} changes ${m.abbr} by ${fmt(delta(bs[better], id), dpFor(id))}; ${bs[1 - better].name} by ${fmt(delta(bs[1 - better], id), dpFor(id))}. ${m.rule}`} />
    </div>
  );
}

// ── SocietyChooser: which society would each measure rate best? (debriefs) ──
export function SocietyChooser({ measures }: { measures: string | MeasureId[] }) {
  const [picks, setPicks] = useState<Partial<Record<MeasureId, string>>>({});
  const best = (k: MeasureId) => [...SOCIETIES].sort((a, b) => b.scores[k] - a.scores[k])[0].id;
  const why: Record<MeasureId, (s: (typeof SOCIETIES)[number]) => string> = {
    nals: (s) => `it has the highest average (LS ${s.scores.nals.toFixed(2)}).`,
    mwb: (s) => `its worst-off person is highest (LS ${s.scores.mwb}).`,
    nfi: (s) => `nobody is left at the bottom (NFI ${s.scores.nfi.toFixed(2)}).`,
    nps: (s) => `most people are high, even with one person left low (NPS ${s.scores.nps.toFixed(2)}).`,
  };
  return (
    <div className={card}>
      <span className={`${cap} text-zinc-400`}>Four societies: which would each measure rate best?</span>
      <div className="grid sm:grid-cols-2 gap-4 mt-3">
        {SOCIETIES.map((s) => (
          <div key={s.id} className="rounded-lg border border-zinc-800 p-3">
            <span className="font-black text-white">Society {s.id}</span>
            <div className="mt-1 grid grid-cols-11 gap-[2px] items-end h-20 border-b border-zinc-500">
              {s.share.map((v, ls) => <div key={ls} style={{ height: `${v}%`, background: FILLS[ls] }} className="rounded-t-sm" title={`${v}% at LS ${ls}`} />)}
            </div>
            <div className="grid grid-cols-11 gap-[2px] text-[10px] text-zinc-500 text-center">{s.share.map((_, i) => <span key={i}>{i}</span>)}</div>
          </div>
        ))}
      </div>
      <p className="text-xs text-zinc-500 mt-2">Bars: the share of people at each life satisfaction score.</p>
      {(list(measures) as MeasureId[]).map((k) => {
        const b = best(k), p = picks[k];
        return (
          <div key={k} className="mt-4">
            <p className="font-semibold text-zinc-100 mb-2">Which society would <span style={{ color: TONE[k] }}>{MEASURES[k].abbr}</span> rate best?</p>
            <div className="flex gap-2 flex-wrap">
              {SOCIETIES.map((s) => (
                <button key={s.id} type="button" disabled={!!p} onClick={() => setPicks({ ...picks, [k]: s.id })}
                  className={`rounded-lg border-2 px-4 py-1.5 text-sm font-bold ${!p ? 'border-zinc-700 hover:border-zinc-500 cursor-pointer' : s.id === b ? 'border-green-500 bg-green-500/10' : s.id === p ? 'border-red-500 bg-red-500/10' : 'border-zinc-800 opacity-60'}`}>
                  {s.id}
                </button>
              ))}
            </div>
            {p && <p className={`mt-2 text-sm ${p === b ? 'text-green-400' : 'text-red-400'}`}><b>{p === b ? 'Right.' : 'Not quite.'}</b> <span className="text-zinc-300">{MEASURES[k].abbr} rates Society {b} best: {why[k](SOCIETIES.find((s) => s.id === b)!)}</span></p>}
          </div>
        );
      })}
    </div>
  );
}

// ── FourVerdicts: the final debrief ─────────────────────────────────────────
export function FourVerdicts() {
  // Hidden until asked for, so the table doesn't give away the choices above it
  const [show, setShow] = useState(false);
  if (!show) {
    return (
      <div className={card}>
        <span className={`${cap} text-zinc-400`}>Four societies, four verdicts</span>
        <button type="button" onClick={() => setShow(true)} className="mt-3 block rounded-lg border-2 border-zinc-600 hover:border-zinc-400 px-4 py-2 text-sm font-bold cursor-pointer">Show how every measure scores the four societies</button>
      </div>
    );
  }
  return (
    <div className={card}>
      <span className={`${cap} text-zinc-400`}>Four societies, four verdicts</span>
      <div className="overflow-x-auto mt-3">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr>
              <th className="text-left border-b-2 border-zinc-700 px-2 py-1.5">Society</th>
              {MEASURE_ORDER.map((k) => <th key={k} className="border-b-2 border-zinc-700 px-2 py-1.5 text-center" style={{ color: TONE[k] }}>{MEASURES[k].abbr}</th>)}
            </tr>
          </thead>
          <tbody>
            {SOCIETIES.map((s) => (
              <tr key={s.id}>
                <td className="border-b border-zinc-800 px-2 py-1.5 font-semibold">Society {s.id}</td>
                {MEASURE_ORDER.map((k) => {
                  const top = Math.max(...SOCIETIES.map((x) => x.scores[k])) === s.scores[k];
                  return <td key={k} className="border-b border-zinc-800 px-2 py-1.5 text-center tabular-nums" style={top ? { color: TONE[k], fontWeight: 900 } : undefined}>{k === 'mwb' ? `LS ${s.scores[k]}` : s.scores[k].toFixed(2)}{top ? ' ★' : ''}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-zinc-500">★ = the society that measure rates best. Every measure picks a different society.</p>
    </div>
  );
}
