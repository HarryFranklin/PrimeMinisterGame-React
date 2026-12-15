import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { IMPACT_COLORS } from '../../utils/uiHelpers';
import {
  GambleBlock, GambleChoice, GambleRecord, LADDER, LADDER_LABELS, nextRiskIndex,
} from '../../utils/ElicitationEngine';
import { BLOCK_TEXT, GAMBLE_UI } from './elicitationText';
import { CabinetScreen, INK, PlaceLine, PostIt, SlideTitle } from '../desk/CabinetStage';
import { MIN_TIMES, isStudyTestMode } from '@study';

const SUCCESS = IMPACT_COLORS['Will improve'];
const FAILURE = IMPACT_COLORS['Will worsen'];

/** Slide in from the right for new odds or a new gamble, from the left
 * after going back. Pass the direction (1 or -1) as `custom`. */
export const SLIDE = {
  enter: (d: number) => ({ opacity: 0, x: 80 * d }),
  center: { opacity: 1, x: 0 },
  exit: (d: number) => ({ opacity: 0, x: -80 * d }),
};

/** Down to 1 in 100: 100 dots with the failures highlighted (Cooper used
 * pictograms too). Rarer risks: squares of 100 people each (10,000 each below
 * 1 in 10,000, so 1 in 1,000,000 is still 100 squares), with the one square
 * holding the single failure outlined. */
function OddsGrid({ risk }: { risk: number }) {
  if (risk >= 1 / 100) {
    const failures = Math.max(1, Math.round(risk * 100));
    return (
      <div className="grid gap-[3px]" style={{ gridTemplateColumns: 'repeat(20, minmax(0, 1fr))' }} aria-hidden>
        {Array.from({ length: 100 }, (_, i) => (
          <motion.span
            key={i}
            className="aspect-square rounded-full"
            animate={{ backgroundColor: i < failures ? FAILURE : SUCCESS, opacity: i < failures ? 1 : 0.55 }}
            transition={{ duration: 0.35, delay: (i % 20) * 0.005 }}
          />
        ))}
      </div>
    );
  }

  const perSquare = risk >= 1 / 10000 ? 100 : 10000;
  const squares = Math.round(1 / risk / perSquare);
  const cols = squares >= 100 ? 20 : 10;
  const failAt = Math.floor(squares / 2);
  return (
    <div className="flex flex-col gap-1.5" aria-hidden>
      <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {Array.from({ length: squares }, (_, i) => (
          <span
            key={i}
            className="relative aspect-square rounded-sm"
            style={i === failAt ? { outline: `2px solid ${FAILURE}`, outlineOffset: '1px' } : undefined}
          >
            <span
              className="absolute inset-0 rounded-sm"
              style={{
                backgroundImage: `radial-gradient(circle, ${SUCCESS} 40%, transparent 45%)`,
                backgroundSize: '10% 10%',
                opacity: 0.55,
              }}
            />
            {i === failAt && (
              <span className="absolute top-[45%] left-[45%] w-[10%] h-[10%] rounded-full" style={{ backgroundColor: FAILURE }} />
            )}
          </span>
        ))}
      </div>
      <span className="text-[12px] text-stone-600 text-center" style={{ fontFamily: 'var(--font-geist-sans)' }}>{GAMBLE_UI.squaresNote(perSquare.toLocaleString('en-GB'))}</span>
    </div>
  );
}

const SANS = { fontFamily: 'var(--font-geist-sans)' } as const;

/** Small "Unchanged" tag shown on everything that stays the same after a turn-down. */
const Unchanged = ({ show }: { show: boolean }) =>
  show ? <span className="paper-cap text-stone-500">{GAMBLE_UI.unchanged}</span> : null;

/** The odds line: on a revised slide the old odds are struck through and the new ones highlighted. */
function OddsLine({ text, prevText, revised }: { text: string; prevText: string | null; revised: boolean }) {
  return (
    <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1" style={SANS}>
      {revised && prevText && <span className="text-[16px] font-bold text-stone-500 line-through decoration-2" style={{ textDecorationColor: '#b91c1c' }}>{prevText}</span>}
      <span className="text-[19px] font-extrabold px-1.5 rounded" style={{ color: '#9a3412', background: revised ? '#fde68a' : 'transparent' }}>{text}</span>
    </span>
  );
}

/** Option B's odds: grid, line and legend. Re-mounts (and slides in) when the odds change. */
function OddsBlock({ t, x, riskIndex, direction }: {
  t: (typeof BLOCK_TEXT)['social']; x: number; riskIndex: number; direction: number;
}) {
  const revised = riskIndex > 0;
  return (
    <AnimatePresence mode="wait" initial={false} custom={direction}>
      <motion.div
        key={riskIndex}
        custom={direction}
        variants={SLIDE}
        initial="enter"
        animate="center"
        exit="exit"
        transition={{ duration: 0.25, ease: 'easeOut' }}
        className="flex flex-col gap-2.5"
      >
        <OddsGrid risk={LADDER[riskIndex]} />
        <OddsLine text={t.oddsLine(LADDER_LABELS[riskIndex], x)} prevText={revised ? t.oddsLine(LADDER_LABELS[riskIndex - 1], x) : null} revised={revised} />
        <span className="flex justify-between text-[13px] text-stone-600" style={SANS}>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: SUCCESS }} /> {t.successLegend(x)}</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: FAILURE }} /> {t.failureLegend(x)}</span>
        </span>
      </motion.div>
    </AnimatePresence>
  );
}

/** One option's description card (not clickable: the decision buttons are separate). */
/** One option on the screen. The whole panel is the button (15 Dec): click the option
 * itself, with its choice written along the bottom. */
function OptionPanel({ name, tag, detail, revised, children, choiceLabel, onPick, disabled, dark }: {
  name: string; tag: string; detail: string; revised: boolean; children?: React.ReactNode;
  choiceLabel: string; onPick: () => void; disabled: boolean; dark?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      disabled={disabled}
      className="group text-left rounded-md p-4 flex flex-col gap-2.5 cursor-pointer transition-[transform,box-shadow] enabled:hover:-translate-y-0.5 enabled:hover:shadow-[0_8px_18px_rgba(0,0,0,.18)] disabled:cursor-default focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2"
      style={{ border: '2px solid #1c1917', background: '#fffdf7', color: '#1c1917', fontFamily: 'var(--font-text)' }}
    >
      <span className="flex justify-between items-baseline gap-2 w-full">
        <span className="text-[19px] font-extrabold" style={SANS}>{name} · {tag}</span>
        <Unchanged show={revised} />
      </span>
      <span className="block text-[17px] leading-[1.45]">{detail}</span>
      {children}
      <span
        className="mt-auto block w-full rounded px-3 py-2.5 text-center text-[16px] font-bold group-disabled:opacity-70"
        style={{ ...SANS, ...(dark ? { background: '#1c1917', color: '#faf6ec' } : { border: '2px solid #1c1917' }) }}
      >
        {choiceLabel}
      </span>
    </button>
  );
}

/** The risk ladder as a row of chips: past steps struck through, the current one filled. */
function LadderChips({ riskIndex }: { riskIndex: number }) {
  return (
    <div className="flex items-center gap-2 flex-wrap text-[13px] font-bold" style={{ ...SANS, color: '#e7d9b8' }}>
      <span className="paper-cap mr-1" style={{ color: '#e7d9b8' }}>{GAMBLE_UI.ladderLabel}</span>
      {LADDER_LABELS.map((l, i) => (
        <span
          key={l}
          className="px-2.5 py-1 rounded-full"
          style={{
            border: '1.5px solid #e7d9b8',
            opacity: i > riskIndex ? 0.45 : 1,
            background: i === riskIndex ? '#e7d9b8' : 'transparent',
            color: i === riskIndex ? '#2a1a0c' : '#e7d9b8',
            textDecoration: i < riskIndex ? 'line-through' : 'none',
          }}
        >
          {l}
        </span>
      ))}
    </div>
  );
}

/** A decision button on paper. */
function ChoiceButton({ label, onClick, disabled, kind }: {
  label: string; onClick: () => void; disabled: boolean; kind: 'plain' | 'dark' | 'dashed';
}) {
  const style: React.CSSProperties =
    kind === 'dark' ? { background: '#1c1917', color: '#faf6ec', border: '2px solid #1c1917' }
      : kind === 'dashed' ? { background: 'transparent', color: '#57534e', border: '2px dashed #57534e' }
        : { background: '#faf6ec', color: '#1c1917', border: '2px solid #1c1917' };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="text-left rounded-md px-4 py-3 text-[16px] font-bold cursor-pointer transition-transform enabled:hover:-translate-y-0.5 disabled:cursor-default disabled:opacity-70 focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2"
      style={{ ...SANS, ...style }}
    >
      {label}
    </button>
  );
}

interface GambleScreenProps {
  block: GambleBlock;
  record: GambleRecord;
  onChoice: (choice: GambleChoice, ms: number) => void;
  /** Steps back one choice; undefined when there's nothing to undo. */
  onBack?: () => void;
}

/** One standard gamble, drawn on the 1440×900 desk stage (see DeskStage). */
export default function GambleScreen({ block, record, onChoice, onBack }: GambleScreenProps) {
  const t = BLOCK_TEXT[block];
  const x = record.point;
  const riskIndex = nextRiskIndex(record);
  const shownAt = useRef(Date.now());
  // Lock after new odds appear: stops a double-click answering twice, and gives each
  // step a minimum time (MIN_TIMES.gambleStepMs; half a second in test mode).
  const [locked, setLocked] = useState(true);

  // Going back within this gamble slides the odds in from the left.
  const prevSteps = useRef(record.steps.length);
  const direction = record.steps.length < prevSteps.current ? -1 : 1;
  useEffect(() => {
    prevSteps.current = record.steps.length;
  }, [record.steps.length]);

  // Restart the timer each time new odds are shown.
  useEffect(() => {
    shownAt.current = Date.now();
    setLocked(true);
    const id = setTimeout(() => setLocked(false), isStudyTestMode() ? 500 : MIN_TIMES.gambleStepMs);
    return () => clearTimeout(id);
  }, [riskIndex, record.point]);

  if (riskIndex === null) return null;
  const revised = riskIndex > 0;
  const note = revised ? t.noteRevised(x, LADDER_LABELS[riskIndex - 1], LADDER_LABELS[riskIndex]) : t.noteFirst;

  const choose = (c: GambleChoice) => {
    if (locked) return;
    setLocked(true);
    onChoice(c, Date.now() - shownAt.current);
  };

  const backLink = onBack && (
    <button type="button" onClick={onBack} className="self-start text-[14px] font-bold underline underline-offset-2 cursor-pointer text-stone-600 hover:text-stone-900" style={SANS}>
      ← {GAMBLE_UI.back}
    </button>
  );

  const stamp = (pos: React.CSSProperties) => revised && (
    <div className="absolute px-3 py-1.5 rounded text-[15px] font-extrabold tracking-[.08em] uppercase pointer-events-none"
      style={{ ...pos, ...SANS, border: '3px solid #b91c1c', color: '#b91c1c', background: 'rgba(250,246,236,.92)', transform: 'rotate(-4deg)' }}>
      {t.revisedStamp}
    </div>
  );

  // The two options are the buttons; "both equal" sits centred underneath (15 Dec)
  const options = (
    <>
      <div className="grid grid-cols-2 gap-5">
        <OptionPanel name={t.optionA.name} tag={t.optionA.tag} detail={t.optionA.detail(x)} revised={revised}
          choiceLabel={t.choose.A(x)} onPick={() => choose('A')} disabled={locked}>
          {block === 'social' && (
            <span className="rounded py-5 text-center block mt-auto" style={{ background: '#f1ead8' }}>
              <span className="text-[12px] text-stone-600 block mb-1" style={SANS}>{GAMBLE_UI.certain}</span>
              <span className="text-[34px] font-black tabular-nums" style={SANS}>LS {x}</span>
            </span>
          )}
        </OptionPanel>
        <OptionPanel name={t.optionB.name} tag={t.optionB.tag} detail={t.optionB.detail(x)} revised={revised}
          choiceLabel={t.choose.B} onPick={() => choose('B')} disabled={locked} dark>
          <OddsBlock t={t} x={x} riskIndex={riskIndex} direction={direction} />
        </OptionPanel>
      </div>
      <div className="flex flex-col items-center gap-2">
        <ChoiceButton label={t.choose.equal} onClick={() => choose('equal')} disabled={locked} kind="dashed" />
        {backLink}
      </div>
    </>
  );
  const question = (
    <div className="flex flex-col gap-0.5">
      <span className="text-[22px] font-black leading-tight" style={{ fontFamily: 'var(--font-display)' }}>{t.question}</span>
      <span className="text-[14px] text-stone-600" style={SANS}>{t.pickHint}</span>
    </div>
  );

  // ── Social: the adviser's slide on the Cabinet Room screen ─────────────────
  if (block === 'social') {
    return (
      <div className="absolute inset-0 flex gap-10" style={{ padding: '36px 44px' }}>
        <div className="flex flex-col gap-3.5" style={{ width: 1040 }}>
          <PlaceLine>{t.place}</PlaceLine>
          <div className="relative">
            <CabinetScreen unit={t.unit} aside={t.aside} accent={INK.others} height={760}>
              <SlideTitle>{t.title}</SlideTitle>
              <div className="flex gap-4 items-baseline rounded p-3.5 text-[16px] leading-[1.45]" style={{ background: '#f1ead8' }}>
                <span className="paper-cap shrink-0" style={{ color: INK.others }}>Background</span>
                <span>{t.background(x)} {t.veil}</span>
              </div>
              {question}
              {options}
            </CabinetScreen>
            {/* Higher up than before, clear of the bottom of the screen */}
            {stamp({ right: 34, top: 64 })}
          </div>
          <LadderChips riskIndex={riskIndex} />
        </div>

        <div className="flex flex-col gap-5 pt-9" style={{ width: 300 }}>
          <PostIt from={t.noteFrom} fromColor={INK.others} rotate={-1}>{note}</PostIt>
        </div>
      </div>
    );
  }

  // ── Personal: the National Wellbeing Survey, on a tablet like the social slide ──
  return (
    <div className="absolute inset-0 flex gap-10" style={{ padding: '36px 44px' }}>
      <div className="flex flex-col gap-3.5" style={{ width: 1040 }}>
        <PlaceLine>{t.place}</PlaceLine>
        <div className="relative">
          <CabinetScreen unit={t.unit} aside={t.aside} accent={INK.self} height={760}>
            {/* Who answers, as prominent as the title: this one is about the player's own life */}
            {t.asYou && (
              <div className="rounded-md px-4 py-3 text-[19px] font-extrabold leading-snug" style={{ ...SANS, background: INK.self, color: '#ffffff' }}>
                {t.asYou}
              </div>
            )}
            <SlideTitle>{t.title}</SlideTitle>
            <p className="m-0 text-[17px] leading-[1.5]">{t.background(x)}</p>
            {question}
            {options}
          </CabinetScreen>
          {stamp({ right: 34, top: 64 })}
        </div>
        <LadderChips riskIndex={riskIndex} />
      </div>
      <div className="flex flex-col gap-5 pt-9" style={{ width: 300 }}>
        <PostIt from={t.noteFrom} fromColor={INK.self} rotate={2}>{note}</PostIt>
      </div>
    </div>
  );
}
