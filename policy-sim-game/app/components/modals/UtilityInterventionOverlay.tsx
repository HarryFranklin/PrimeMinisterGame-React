import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useGame } from '../../context/GameStateContext';
import { track } from '../../client/telemetry';
import UtilityCurveChart, { CurveStep, utilityAt } from '../UtilityCurveChart';
import { DeskStage, CabinetScreen, INK, PlaceLine, PostIt, SlideNav, SlideTitle } from '../desk/CabinetStage';
import { MIN_TIMES, useMinDwell, waitLabel, MEASURES } from '@study';

// ---------------------------------------------------------------------------
// Everything below mirrors the control group's wiki (UtilityCurveDiagram +
// UtilityInterventionWidget) so both conditions teach the same idea with the
// same chart, numbers, colours and wording.
// ---------------------------------------------------------------------------

const fmt = (n: number) => n.toFixed(2);
const pct = (n: number) => `${Math.round(n * 100)}%`;

/** The citizens to choose from on the +1 page. */
const CITIZEN_LS = [2, 4, 6, 8];
/** Names for the four citizens on the adviser's first slide. */
const CITIZEN_NAMES: Record<number, string> = { 2: 'Dee', 4: 'Sam', 6: 'Priya', 8: 'Tom' };
const LS_FILLS = ['#a50026', '#d4322c', '#f16e43', '#fcac63', '#fedd8d', '#f9f7ae', '#d7ee8e', '#a4d86e', '#64bc61', '#22964f', '#006837'];
/** What a +1 rise is worth from this score, on the 0–10 utility scale. */
const plusOneWorth = (ls: number) => (utilityAt(Math.min(ls + 1, 10)) - utilityAt(ls)) * 10;

const getContinuousDetails = (ls: number) => {
  if (ls <= 3) return { emoji: '😭', label: 'Massive Impact', desc: 'Heating their home, paying rent, or affording three meals a day.' };
  if (ls <= 4) return { emoji: '🙁', label: 'High Impact', desc: 'Paying off urgent debt or affording new clothes for their family.' };
  if (ls <= 6) return { emoji: '😐', label: 'Moderate Impact', desc: 'Going on a modest family holiday or eating out occasionally.' };
  if (ls <= 8) return { emoji: '🙂', label: 'Low Impact', desc: 'Upgrading to a slightly nicer car or adding to their savings.' };
  return { emoji: '😁', label: 'Minimal Impact', desc: 'Adding marginally to an already overflowing luxury savings account.' };
};

// --- Zone diagram (equal-width steps, very different rises) -----------------

interface Zone {
  id: 'steep' | 'slowing' | 'flat';
  name: string;
  from: number;
  to: number;
  color: string;
}

const ZONES: Zone[] = [
  { id: 'steep',   name: 'Steep climb',  from: 2, to: 4,  color: '#34d399' },
  { id: 'slowing', name: 'Slowing down', from: 4, to: 8,  color: '#fbbf24' },
  { id: 'flat',    name: 'Flat top',     from: 8, to: 10, color: '#f87171' },
];

type Mode = Zone['id'] | 'compare';

const rise = (z: Zone) => utilityAt(z.to) - utilityAt(z.from);

const stepFor = (z: Zone): CurveStep => ({
  from: z.from,
  to: z.to,
  color: z.color,
  runLabel: `${z.to - z.from} points`,
  riseLabel: `+${fmt(rise(z))}`,
});

function describe(mode: Mode | null): string {
  const [steep, slowing, flat] = ZONES;
  switch (mode) {
    case 'steep':
      return `Steep climb: going from ${steep.from} to ${steep.to} adds ${fmt(rise(steep))} utility, about ${pct(rise(steep))} of all the utility there is, in just ${steep.to - steep.from} points.`;
    case 'slowing':
      return `Slowing down: going from ${slowing.from} to ${slowing.to} adds ${fmt(rise(slowing))} utility. That is ${slowing.to - slowing.from} points, but it adds less than the steep climb did in 2.`;
    case 'flat':
      return `Flat top: going from ${flat.from} to ${flat.to} adds only ${fmt(rise(flat))} utility, about ${pct(rise(flat))} of the total. It is the same ${flat.to - flat.from}-point step as the steep climb, but worth far less.`;
    case 'compare':
      return `Both steps are ${steep.to - steep.from} points wide. Going from ${steep.from} to ${steep.to} adds ${fmt(rise(steep))} utility. Going from ${flat.from} to ${flat.to} adds only ${fmt(rise(flat))}. The first step is worth about ${Math.round(rise(steep) / rise(flat))} times as much.`;
    default:
      return 'Utility climbs quickly at low Life Satisfaction scores and flattens out near the top. Each extra point is worth a little less than the one before it.';
  }
}

/** The curve, with one explanation shown at a time (Dec 2026: the four explanations
 * used to be stacked under the chart and ran off the slide). Pick a part of the curve,
 * on the chips or on the chart, to read about it and see it highlighted. */
function CurveZoneDiagram() {
  const [selected, setSelected] = useState<Mode | null>(null);
  const [hovered, setHovered] = useState<Mode | null>(null);
  const mode = hovered ?? selected;
  const toggle = (m: Mode) => setSelected((cur) => (cur === m ? null : m));
  const steps: CurveStep[] =
    mode === 'compare'
      ? [stepFor(ZONES[0]), stepFor(ZONES[2])]
      : mode
        ? [stepFor(ZONES.find((z) => z.id === mode) as Zone)]
        : [];
  const activeZoneIds = mode === 'compare' ? ['steep', 'flat'] : mode ? [mode] : [];
  const chips = [...ZONES.map((z) => ({ id: z.id as Mode, title: `${z.name} (${z.from}–${z.to})`, color: z.color })), { id: 'compare' as Mode, title: 'Compare equal steps', color: '#a78bfa' }];
  return (
    <div className="grid gap-6 items-start" style={{ gridTemplateColumns: '330px minmax(0, 1fr)' }}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          {chips.map((c) => {
            const active = mode === c.id;
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={selected === c.id}
                onClick={() => { toggle(c.id); track('utility_explanation_selected', { explanation: c.id }); }}
                onMouseEnter={() => setHovered(c.id)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(c.id)}
                onBlur={() => setHovered(null)}
                className="rounded-full px-3 py-1.5 text-[14px] font-bold cursor-pointer transition-colors text-stone-900"
                style={{ fontFamily: 'var(--font-geist-sans)', border: `2px solid ${c.color}`, background: active ? c.color : 'transparent' }}
              >
                {c.title}
              </button>
            );
          })}
        </div>
        <p className="m-0 text-[17px] leading-[1.5] min-h-[130px]">
          {mode ? describe(mode).replace(/^[^:]+: (.)/, (_m, ch: string) => ch.toUpperCase()) : describe(null)}
        </p>
        <p className="m-0 text-[13px] text-stone-600" style={{ fontFamily: 'var(--font-geist-sans)' }}>Pick a part of the curve to read about it.</p>
      </div>
      <div className="rounded-lg p-3" style={{ background: '#18181b' }}>
        <UtilityCurveChart
          steps={steps}
          zones={ZONES}
          activeZoneIds={activeZoneIds}
          onZoneEnter={(id) => setHovered(id as Mode)}
          onZoneLeave={() => setHovered(null)}
          onZoneClick={(id) => toggle(id as Mode)}
          ariaLabel="Utility curve. Utility rises steeply between Life Satisfaction 2 and 4, then flattens out."
        />
      </div>
    </div>
  );
}

const SANS = { fontFamily: 'var(--font-geist-sans)' } as const;

/** Wording of the adviser's three opening slides (Dec 2026, diegetic redesign). */
const TEXT = {
  place: 'Cabinet Room · after Term 2',
  unit: 'Wellbeing Unit · Chief Wellbeing Adviser',
  aside: 'For the Prime Minister',
  // Names the measure (supervisor, 15 Dec: introduce it with Eleanor Shepherd, before her memo)
  note: `Prime Minister, from your next term the country is judged on a new measure, the ${MEASURES.nfi.name}. Let me show you why.`,
  s1Title: 'One extra point, four citizens',
  // The measure (the government) does the valuing here, so comparing citizens is fair
  // (supervisor, 8 Dec: utilities can only be compared within one valuer).
  s1Body: 'Each of these citizens gets the same +1 in life satisfaction. Pick at least two to see how much the country’s new score counts it.',
  worth: '+1 counts as',
  pickPrompt: 'Pick a citizen',
  pickHint: 'The same +1 for each. Does it count the same?',
  seen: 'Seen',
  tap: 'Tap to see',
  s2Title: 'What a point is worth depends on where a person starts',
  s2Def: 'Utility is how much a 1-point rise in life satisfaction is worth, which depends on where the person starts.',
  s2Next: 'From now on, the country is judged by what its gains and losses are worth, not by raw points.',
  s3Title: 'Where do these values come from?',
  s3a: 'Nobody can look inside a citizen’s head. So we ask them to choose between a sure outcome and a gamble. The risks they will and won’t accept show how much each outcome matters to them.',
  s3b: 'Every citizen has made this choice. Now I need you to make it, for a group of them.',
  next: 'Next',
  needTwo: 'Look at two citizens to continue',
  go: 'Show me the choice',
};

export default function UtilityInterventionOverlay() {
  const { completeUtilityIntro } = useGame();

  const [slide, setSlide] = useState(1);
  // Minimum time on each slide
  const wait = useMinDwell(MIN_TIMES.slideMs, slide);
  const [picked, setPicked] = useState<number | null>(null);
  /** Citizens looked at so far (by LS). Two are needed to continue. */
  const [visited, setVisited] = useState<number[]>([]);
  const hasInteracted = visited.length >= 2;

  const openedAt = useRef(0);
  const hasClosedRef = useRef(false);
  const askedSource = useRef(false);

  useEffect(() => {
    openedAt.current = Date.now();
    track('utility_intervention_opened', { after_cycle: 'Rawlsian' });
  }, []);

  const selectCitizen = (ls: number) => {
    setPicked(ls);
    setVisited((v) => (v.includes(ls) ? v : [...v, ls]));
    track('utility_citizen_selected', { ls });
  };

  const handleComplete = () => {
    if (!hasClosedRef.current) {
      hasClosedRef.current = true;
      track('utility_intervention_completed', {
        // Different citizens looked at on slide 1 (was a fixed 1 until 15 Dec)
        total_scenarios: visited.length,
        dwell_ms: Date.now() - openedAt.current,
      });
      track('utility_resume_clicked', { ts: Date.now() });
    }
    completeUtilityIntro();
  };

  const goTo = (n: number) => {
    // Slide 3 answers "where do these come from?" (was a button on the old screen).
    if (n === 3 && !askedSource.current) {
      askedSource.current = true;
      track('utility_source_question_clicked', { ms_since_open: Date.now() - openedAt.current });
    }
    setSlide(n);
  };

  const details = picked !== null ? getContinuousDetails(picked) : null;

  let content: React.ReactNode;
  if (slide === 1) {
    content = (
      <>
        <SlideTitle>{TEXT.s1Title}</SlideTitle>
        <p className="m-0 text-[18px] leading-[1.5]">{TEXT.s1Body}</p>
        <div className="grid grid-cols-4 gap-3.5">
          {CITIZEN_LS.map((ls) => {
            const on = picked === ls;
            return (
              <button
                key={ls}
                type="button"
                onClick={() => selectCitizen(ls)}
                aria-pressed={on}
                className="text-left rounded-lg p-3.5 flex flex-col gap-1.5 cursor-pointer transition-colors focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2"
                style={{ border: `2px solid ${on ? INK.others : '#d6cdb8'}`, background: on ? '#ecfdf5' : '#fff', ...SANS }}
              >
                <span className="flex items-center gap-2.5">
                  <span className="w-11 h-11 rounded-full flex items-center justify-center text-[16px] font-extrabold" style={{ background: LS_FILLS[ls], border: '2px solid #1c1917' }}>{ls}</span>
                  <span className="text-[17px] font-extrabold">{CITIZEN_NAMES[ls]}</span>
                </span>
                <span className="text-[14px] font-bold text-stone-600">LS {ls} → {ls + 1}</span>
                <span className="text-[13px] font-bold" style={{ color: INK.others }}>{visited.includes(ls) ? TEXT.seen : TEXT.tap}</span>
              </button>
            );
          })}
        </div>
        <div className="rounded-md p-4 flex gap-6 items-center min-h-[110px]" style={{ background: '#f1ead8' }}>
          <div className="shrink-0 w-[140px]">
            <div className="text-[13px] font-extrabold" style={{ ...SANS, color: INK.others }}>{TEXT.worth}</div>
            <div className="text-[44px] font-black leading-tight" style={{ fontFamily: 'var(--font-display)' }}>{picked !== null ? plusOneWorth(picked).toFixed(1) : '–'}</div>
          </div>
          <div className="text-[18px] leading-[1.45]">
            <b>{picked !== null ? `${CITIZEN_NAMES[picked]}: ${picked} → ${picked + 1} · ${details?.label}` : TEXT.pickPrompt}</b>
            <br />
            {details ? details.desc : TEXT.pickHint}
          </div>
        </div>
      </>
    );
  } else if (slide === 2) {
    content = (
      <>
        <SlideTitle>{TEXT.s2Title}</SlideTitle>
        <p className="m-0 text-[18px] leading-[1.5]"><b>{TEXT.s2Def}</b></p>
        <CurveZoneDiagram />
        <p className="m-0 text-[17px] leading-[1.5]">{TEXT.s2Next}</p>
      </>
    );
  } else {
    content = (
      <>
        <SlideTitle>{TEXT.s3Title}</SlideTitle>
        <p className="m-0 text-[20px] leading-[1.5]">{TEXT.s3a}</p>
        <p className="m-0 text-[20px] leading-[1.5]"><b>{TEXT.s3b}</b></p>
      </>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 1 }}
      className="fixed inset-0 z-[9999]"
    >
      <DeskStage className="absolute inset-0">
        <div className="absolute inset-0 flex gap-8" style={{ padding: '34px 44px' }}>
          <div className="flex flex-col gap-3.5" style={{ width: 1040 }}>
            <PlaceLine>{TEXT.place} · slide {slide} of 3</PlaceLine>
            <CabinetScreen unit={TEXT.unit} aside={TEXT.aside} accent={INK.others} height={720}>
              <AnimatePresence mode="wait">
                <motion.div
                  key={slide}
                  initial={{ opacity: 0, x: 30 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -30 }}
                  transition={{ duration: 0.25 }}
                  className="flex flex-col gap-4"
                >
                  {content}
                </motion.div>
              </AnimatePresence>
            </CabinetScreen>
            <SlideNav
              onBack={slide > 1 ? () => goTo(slide - 1) : undefined}
              onNext={() => (slide < 3 ? goTo(slide + 1) : handleComplete())}
              nextDisabled={(slide === 1 && !hasInteracted) || wait > 0}
              nextLabel={slide === 1 && !hasInteracted ? TEXT.needTwo : waitLabel(slide < 3 ? TEXT.next : TEXT.go, wait)}
            />
          </div>
          <div className="pt-10" style={{ width: 280 }}>
            <PostIt from="Chief Wellbeing Adviser" fromColor={INK.others} rotate={-1.5}>{TEXT.note}</PostIt>
          </div>
        </div>
      </DeskStage>
    </motion.div>
  );
}
