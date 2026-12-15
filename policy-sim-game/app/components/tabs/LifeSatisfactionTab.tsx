import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import BlockHistogram, { blockUnit } from '../paper/BlockHistogram';
import { loadPopulation } from '../../utils/dataLoader';
import { track } from '../../client/telemetry';
import { getBaselineLS } from '@study';
import { DeskStage, INK, PlaceLine, PostIt } from '../desk/CabinetStage';

// ---------------------------------------------------------------------------
// On-screen text. The question wording is the ONS / previous-study wording;
// the UK context follows Layard & Oparina's preamble (softened so a player
// with a low score isn't told they are "in misery").
//
// The LS question is asked in the baseline questions (shared study screens),
// so this screen only introduces it (the "known" texts). If they chose
// "Prefer not to say", it shows without their number. If there's no baseline
// answer at all (dev/testing) the question is asked here instead. The wiki
// shows the same screen, apart from the `game` line.
// ---------------------------------------------------------------------------
const TEXT = {
  titleKnown: 'Before you take office',
  introKnown: 'Life satisfaction (LS) is how a person rates their life as a whole, on a scale from 0 to 10.',
  knownTitle: (ls: number) => `Earlier, you told us your life satisfaction is ${ls} out of 10.`,
  title: 'One question before you take office',
  intro:
    'Life satisfaction (LS) is how a person rates their life as a whole, on a scale from 0 to 10. Let’s start with yours.',
  question: 'Overall, how satisfied are you with your life nowadays?',
  scaleHint: "0 means 'not at all' and 10 means 'completely'.",
  lowLabel: 'Not at all',
  highLabel: 'Completely',
  explainTitle: (ls: number) => `You answered ${ls}. That is your life satisfaction.`,
  policy:
    'Governments, including the UK’s, use this same question to judge whether their policies work.',
  game:
    'In this game, every citizen has an LS score. Each policy you enact moves those scores up or down, and as Prime Minister you will be judged on what happens to them.',
  // 15 Dec (supervisor): "in this game" here and "In the UK" below, so the chart isn't read
  // as the UK itself (in the game nobody starts at 0 or 1)
  chartTitle: 'Where you would sit among your citizens in this game',
  context:
    'In the UK, over half of people score 7 or 8. Scores of 4 or below are less common, about 1 in 20 people, and around a quarter score 9 or 10. In this game, the few people who score 0 or 1 start at 2.',
  continue: 'Continue',
  // Dec 2026, diegetic redesign: the survey card and the Cabinet Secretary's note.
  place: '10 Downing Street · your first morning',
  survey: 'National Wellbeing Survey',
  surveyQ: 'Question 1',
  noteFrom: 'From the Cabinet Secretary',
  noteTitle: 'Welcome, Prime Minister. This is how you will be judged.',
  postItFrom: 'Cabinet Secretary',
  postItKnown: 'You filled this in before you took office. So did every one of your citizens.',
  postItAsk: 'Every one of your citizens has filled this in. Before you take office, so should you.',
  preferNot: 'You chose not to say. That’s fine.',
};

const SCALE = Array.from({ length: 11 }, (_, i) => i);
/** How long the papers take to leave the desk before the first briefing arrives. */
const LEAVE_MS = 750;
const SWEEP = { x: -1100, y: 60, rotate: -14, opacity: 0, transition: { duration: 0.7, ease: [0.5, 0, 0.7, 0.4] as const } };

interface LifeSatisfactionTabProps {
  onSubmit: (ls: number) => void;
}

export default function LifeSatisfactionTab({ onSubmit }: LifeSatisfactionTabProps) {
  // LS from the baseline questions.
  const [baseline] = useState(() => getBaselineLS());
  const known = baseline.status === 'answered';
  const preferNot = baseline.status === 'prefer_not';
  const [ls, setLs] = useState<number | null>(baseline.status === 'answered' ? baseline.ls : null);
  const changes = useRef(0);
  const openedAt = useRef(Date.now());

  useEffect(() => {
    openedAt.current = Date.now();
    track('life_satisfaction_opened', { source: known ? 'baseline' : preferNot ? 'prefer_not' : 'asked' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The citizens' scores, drawn in the newspaper's block style.
  const chart = useMemo(() => {
    const v = loadPopulation().map((r) => r.currentLS).sort((p, q) => p - q);
    const counts = SCALE.map((i) => v.filter((x) => Math.round(x) === i).length);
    const q = (f: number) => v[Math.min(v.length - 1, Math.floor(f * v.length))] ?? 0;
    const avg = v.length ? v.reduce((a, x) => a + x, 0) / v.length : 0;
    return { counts, unit: blockUnit(Math.max(...counts)), stats: { avg, min: v[0] ?? 0, max: v[v.length - 1] ?? 0, q1: q(0.25), q3: q(0.75) } };
  }, []);

  /** Continue pressed: the papers are swept off the desk, then the game moves on. */
  const [leaving, setLeaving] = useState(false);

  const handleSelect = (value: number) => {
    if (ls !== null && ls !== value) changes.current += 1;
    setLs(value);
  };

  const handleContinue = () => {
    if (leaving || (ls === null && !preferNot)) return;
    track('life_satisfaction_submitted', {
      ls: ls ?? -1, // -1 = prefer not to say
      source: known ? 'baseline' : preferNot ? 'prefer_not' : 'asked',
      changed_answer_count: changes.current,
      dwell_ms: Date.now() - openedAt.current,
    });
    setLeaving(true);
    setTimeout(() => onSubmit(ls ?? -1), LEAVE_MS);
  };

  const SANS = { fontFamily: 'var(--font-geist-sans)' } as const;
  const showNote = ls !== null || preferNot;

  return (
    <DeskStage className="fixed inset-0 z-[40]">
      <div className="absolute" style={{ left: 50, top: 34 }}><PlaceLine>{TEXT.place}</PlaceLine></div>

      {/* The survey card every citizen fills in */}
      <motion.div
        initial={{ opacity: 0, y: 30, rotate: -4 }}
        animate={leaving ? SWEEP : { opacity: 1, y: 0, rotate: -1.2 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
        className="absolute flex flex-col gap-3.5"
        style={{ left: 60, top: 90, width: 600, background: '#fbfaf7', color: '#1c1917', padding: '24px 30px', borderTop: `10px solid ${INK.ls}`, boxShadow: '0 24px 50px rgba(0,0,0,.55)', fontFamily: 'var(--font-text)' }}
      >
        <div className="flex justify-between items-baseline">
          <span className="paper-cap text-[12px]" style={{ color: INK.ls }}>{TEXT.survey}</span>
          <span className="text-[13px] text-stone-600" style={SANS}>{TEXT.surveyQ}</span>
        </div>
        <div className="text-[23px] font-bold leading-[1.3]">{TEXT.question}</div>
        <div className="grid grid-cols-11 gap-1.5" role="radiogroup" aria-label={TEXT.question}>
          {SCALE.map((v) => {
            const selected = ls === v;
            const fixed = known || preferNot;
            return (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={fixed}
                onClick={() => handleSelect(v)}
                className="relative h-11 rounded text-[16px] font-bold tabular-nums cursor-pointer disabled:cursor-default enabled:hover:bg-stone-100 focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2"
                style={{ ...SANS, border: '1.5px solid #a8a29e', background: '#fff', color: '#1c1917' }}
              >
                {v}
                {selected && (
                  <motion.span
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="absolute -inset-1.5 rounded-full pointer-events-none"
                    style={{ border: '3px solid #1d4ed8', transform: 'rotate(-8deg)' }}
                  />
                )}
              </button>
            );
          })}
        </div>
        <div className="flex justify-between text-[13px] text-stone-600" style={SANS}>
          <span>0 = {TEXT.lowLabel.toLowerCase()}</span>
          <span>10 = {TEXT.highLabel.toLowerCase()}</span>
        </div>
        {preferNot && <div className="text-[15px] italic text-stone-600">{TEXT.preferNot}</div>}
      </motion.div>

      <motion.div className="absolute" style={{ left: 330, top: 400, width: 290 }} animate={leaving ? { ...SWEEP, x: -900 } : { opacity: 1 }}>
        <PostIt from={TEXT.postItFrom} rotate={-2}>{known || preferNot ? TEXT.postItKnown : TEXT.postItAsk}</PostIt>
      </motion.div>

      {/* The Cabinet Secretary's welcome note, once there's an answer */}
      <AnimatePresence>
        {showNote && (
          <motion.div
            key="note"
            initial={{ opacity: 0, x: 80, rotate: 4 }}
            animate={leaving ? { ...SWEEP, x: -1500 } : { opacity: 1, x: 0, rotate: 0.6 }}
            transition={{ duration: 0.6, ease: [0.2, 0.8, 0.25, 1] }}
            className="absolute flex flex-col gap-3"
            style={{ left: 640, top: 28, width: 770, maxHeight: 850, overflowY: 'auto', background: '#efe7d3', color: '#1c1917', padding: '24px 32px', boxShadow: '0 30px 60px rgba(0,0,0,.55)', fontFamily: 'var(--font-text)' }}
          >
            <span className="paper-cap text-stone-600">{TEXT.noteFrom}</span>
            <h1 className="m-0 text-[29px] font-black leading-[1.15] pb-2" style={{ fontFamily: 'var(--font-display)', borderBottom: '2px solid #1c1917' }}>{TEXT.noteTitle}</h1>
            <p className="m-0 text-[16px] leading-[1.5]">
              {ls !== null && <b>{known ? TEXT.knownTitle(ls) : TEXT.explainTitle(ls)} </b>}
              {TEXT.introKnown}
            </p>
            <div className="flex flex-col gap-1">
              <span className="text-[13px] font-extrabold" style={SANS}>{TEXT.chartTitle}</span>
              <BlockHistogram
                counts={chart.counts}
                unit={chart.unit}
                stats={chart.stats}
                block={20}
                spread={false}
                marker={ls !== null ? { value: ls, label: 'You', color: '#1d4ed8' } : null}
              />
              <span className="text-[12px] text-stone-600" style={SANS}>One block = {chart.unit} {chart.unit === 1 ? 'citizen' : 'citizens'}.</span>
            </div>
            <p className="m-0 text-[16px] leading-[1.5]">{TEXT.context}</p>
            <p className="m-0 text-[16px] leading-[1.5]">{TEXT.policy}</p>
            <p className="m-0 text-[16px] leading-[1.5]"><b>{TEXT.game}</b></p>
            <button
              type="button"
              onClick={handleContinue}
              className="self-end mt-1 rounded-md px-6 py-3 text-[16px] font-bold cursor-pointer focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2"
              style={{ ...SANS, background: '#1c1917', color: '#faf6ec' }}
            >
              {TEXT.continue} ▸
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </DeskStage>
  );
}
