import React from 'react';
import { MEASURES, SCALE_COPY } from '@study';
import { ElectionCycle } from '../../utils/types';
import { MEASURE_OF } from '../../utils/measureIds';
import { CYCLE_COLORS } from '../../utils/uiHelpers';

/** Left to right along the scale. */
const CYCLES = [ElectionCycle.Benthamite, ElectionCycle.PersonalUtility, ElectionCycle.SocietalUtility, ElectionCycle.Rawlsian];

/** Measures the player has met by each level (the scale first appears in Level 3, so the
 *  28% point only joins it in Level 4). */
const LEVEL_OF: Record<ElectionCycle, number> = {
  [ElectionCycle.Benthamite]: 1, [ElectionCycle.Rawlsian]: 2, [ElectionCycle.SocietalUtility]: 3, [ElectionCycle.PersonalUtility]: 4,
};

/** Where each label sits, so no two collide. Light (29%) and Intermediate (38%) are close, so they
 *  go on opposite sides of the line; Intermediate starts at its dot so it clears Maximise (also above),
 *  and Light is centred under its dot, between Maximise's and Full's labels. */
const PLACE: Record<ElectionCycle, { side: 'above' | 'below'; align: string }> = {
  [ElectionCycle.Benthamite]: { side: 'above', align: 'translate-x-0 text-left' },
  [ElectionCycle.SocietalUtility]: { side: 'above', align: '-translate-x-[6px] text-left' },
  [ElectionCycle.PersonalUtility]: { side: 'below', align: '-translate-x-1/2 text-center' },
  [ElectionCycle.Rawlsian]: { side: 'below', align: '-translate-x-full text-right' },
};

function Label({ c, current }: { c: ElectionCycle; current?: ElectionCycle }) {
  const m = MEASURES[MEASURE_OF[c]];
  const { side: place, align } = PLACE[c];
  return (
    <span
      className={`absolute ${place === 'above' ? 'bottom-0' : 'top-0'} whitespace-nowrap text-[13px] leading-tight ${align} ${current !== undefined && c === current ? 'font-black' : 'font-bold'}`}
      style={{ left: `${m.lean}%`, color: CYCLE_COLORS[c], opacity: current === undefined || c === current ? 1 : 0.55 }}
    >
      {m.abbr} <span className="font-bold text-stone-600">{m.lean}%</span>
    </span>
  );
}

/** The one scale every measure sits on: how strongly it leans towards worse-off people (0–100%).
 *  Every point is labelled with its name and percentage; the current measure is larger and the
 *  others are faded. Only measures already met are shown. The same scale, labels and words as
 *  the wiki's (study kit: SCALE_COPY, MEASURES[].lean). With no `current` (the final debrief),
 *  all four are shown at full strength. */
export default function MeasureScale({ current }: { current?: ElectionCycle }) {
  const shown = current === undefined ? CYCLES : CYCLES.filter((c) => LEVEL_OF[c] <= LEVEL_OF[current]);
  const fade = (c: ElectionCycle) => (current === undefined || c === current ? 1 : 0.55);

  return (
    <div
      className="flex flex-col"
      role="img"
      aria-label={`${SCALE_COPY.question} ${shown.map((c) => `${MEASURES[MEASURE_OF[c]].abbr}: ${MEASURES[MEASURE_OF[c]].lean}%`).join(', ')}`}
    >
      <span className="paper-cap text-stone-500 mb-1">{SCALE_COPY.question}</span>
      <div className="relative h-5 mx-2">
        {shown.filter((c) => PLACE[c].side === 'above').map((c) => <Label key={c} c={c} current={current} />)}
      </div>
      <div className="relative h-4 mx-2">
        <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 border-t-2 border-stone-800" />
        {/* End ticks, so 0% and 100% read as the ends of a scale */}
        <div className="absolute left-0 top-0 bottom-0 border-l-2 border-stone-800" />
        <div className="absolute right-0 top-0 bottom-0 border-r-2 border-stone-800" />
        {shown.map((c) => {
          const big = c === current;
          return (
            <div
              key={c}
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-stone-900"
              style={{ left: `${MEASURES[MEASURE_OF[c]].lean}%`, background: CYCLE_COLORS[c], width: big ? 16 : 11, height: big ? 16 : 11, opacity: fade(c) }}
            />
          );
        })}
      </div>
      <div className="relative h-5 mx-2 mt-0.5">
        {shown.filter((c) => PLACE[c].side === 'below').map((c) => <Label key={c} c={c} current={current} />)}
      </div>
    </div>
  );
}