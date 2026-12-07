import React from 'react';
import { MEASURES, SCALE_COPY } from '@study';
import { ElectionCycle } from '../../utils/types';
import { MEASURE_OF } from '../../utils/measureIds';
import { CYCLE_COLORS } from '../../utils/uiHelpers';

const CYCLES = [ElectionCycle.Benthamite, ElectionCycle.PersonalUtility, ElectionCycle.SocietalUtility, ElectionCycle.Rawlsian];

/** The one scale every measure sits on: how strongly it leans towards worse-off people (0–100%).
 *  The same scale, labels and words as the wiki's (study kit: SCALE_COPY, MEASURES[].lean). */
export default function MeasureScale({ current }: { current?: ElectionCycle }) {
  const above = ElectionCycle.SocietalUtility; // 28% and 39% are close: one label above the line
  const dim = (c: ElectionCycle) => (current === undefined || current === c ? 1 : 0.4);
  const label = (c: ElectionCycle) => {
    const m = MEASURES[MEASURE_OF[c]];
    const pos = m.lean === 0 ? 'translate-x-0 text-left' : m.lean === 100 ? '-translate-x-full text-right' : '-translate-x-1/2 text-center';
    return { m, pos };
  };
  return (
    <div className="flex flex-col" role="img" aria-label={`${SCALE_COPY.question} ${CYCLES.map((c) => `${MEASURES[MEASURE_OF[c]].abbr}: ${MEASURES[MEASURE_OF[c]].lean}%`).join(', ')}`}>
      <span className="paper-cap text-stone-500">{SCALE_COPY.question}</span>
      <div className="relative h-5 mx-2">
        {(() => { const { m, pos } = label(above); return <span className={`absolute bottom-0.5 whitespace-nowrap text-[12px] font-bold ${pos}`} style={{ left: `${m.lean}%`, color: CYCLE_COLORS[above], opacity: dim(above) }}>{m.abbr}</span>; })()}
      </div>
      <div className="relative h-3 mx-2">
        <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 border-t-2 border-stone-800" />
        {CYCLES.map((c) => {
          const big = current === c;
          return <div key={c} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-stone-900" style={{ left: `${MEASURES[MEASURE_OF[c]].lean}%`, background: CYCLE_COLORS[c], width: big ? 16 : 11, height: big ? 16 : 11, opacity: dim(c) }} />;
        })}
      </div>
      <div className="relative h-9 mx-2">
        {CYCLES.filter((c) => c !== above).map((c) => {
          const { m, pos } = label(c);
          return (
            <span key={c} className={`absolute top-1 whitespace-nowrap text-[12px] font-bold leading-tight ${pos}`} style={{ left: `${m.lean}%`, color: CYCLE_COLORS[c], opacity: dim(c) }}>
              {m.abbr}<span className="block font-normal text-stone-500">{m.lean}%</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
