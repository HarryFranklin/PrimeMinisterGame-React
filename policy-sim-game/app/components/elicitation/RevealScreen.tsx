import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { track } from '../../client/telemetry';
import { WelfareMetrics } from '../../utils/WelfareMetrics';
import { FRAMEWORK_RULES } from '../../utils/frameworkRules';
import { ElectionCycle } from '../../utils/types';
import {
  GambleBlock, LADDER_LABELS, acceptedLabel, compareCaution, publicAcceptedIndex,
} from '../../utils/ElicitationEngine';
import { REVEAL_TEXT, answerLines, answerShort } from './elicitationText';
import { CabinetScreen, INK, PlaceLine, SlideNav, SlideTitle } from '../desk/CabinetStage';
import { MIN_TIMES, useMinDwell, waitLabel } from '@study';

/** Where the public would accept the gamble at LS 4, from their utility
 * curves (the ones that score Levels 3 and 4). */
const publicIndex = (type: 'societal' | 'personal') =>
  publicAcceptedIndex(WelfareMetrics.getUtility(2, type), WelfareMetrics.getUtility(4, type), WelfareMetrics.getUtility(6, type));
const PUBLIC_OTHERS = publicIndex('societal');
const PUBLIC_SELF = publicIndex('personal');

/** What a +1 rise is worth from each starting score 2–9 (utility is 0–10). */
const worth = (type: 'societal' | 'personal') =>
  [2, 3, 4, 5, 6, 7, 8, 9].map((ls) => WelfareMetrics.getUtility(ls + 1, type) - WelfareMetrics.getUtility(ls, type));
const WORTH_OTHERS = worth('societal');
const WORTH_SELF = worth('personal');
const WORTH_MAX = Math.max(...WORTH_OTHERS, ...WORTH_SELF);
/** How many times a 2→3 rise counts against an 8→9 rise, on one curve (to the nearest half). */
const ratio = (w: number[]) => { const r = Math.round((w[0] / w[6]) * 2) / 2; return `${Math.floor(r)}${r % 1 ? '½' : ''}×`; };
const FILLS = ['#d4322c', '#f16e43', '#fcac63', '#fedd8d', '#f9f7ae', '#d7ee8e', '#a4d86e', '#64bc61'];

const SANS = { fontFamily: 'var(--font-geist-sans)' } as const;
const P = ({ children, size = 19 }: { children: React.ReactNode; size?: number }) => (
  <p className="m-0 leading-[1.5]" style={{ fontSize: size }}>{children}</p>
);

type Marker = { label: string; index: number; color: string; solid: boolean };

/** The ladder as a row of steps, 1 in 2 … 1 in 1,000,000, Never, with a chip
 * under each step where an answer accepted the gamble. */
function Ladder({ markers }: { markers: Marker[] }) {
  const rows = [...LADDER_LABELS, REVEAL_TEXT.ladder.never];
  return (
    <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))`, ...SANS }}>
      {rows.map((label, i) => {
        const here = markers.filter((m) => m.index === i);
        return (
          <div key={label} className="flex flex-col gap-1.5">
            <div className="h-10 rounded flex items-center justify-center text-[13px] font-bold"
              style={{ border: '1.5px solid #a8a29e', background: here.length ? '#efe7d3' : '#f7f2e6' }}>
              {label}
            </div>
            {here.map((m) => (
              <motion.span
                key={m.label}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-full text-center text-[12px] font-extrabold py-1"
                style={m.solid
                  ? { border: `2px solid ${m.color}`, color: m.color, background: 'transparent' }
                  : { background: m.color, color: '#fff' }}
              >
                {m.label}
              </motion.span>
            ))}
          </div>
        );
      })}
    </div>
  );
}

/** Bars: what a +1 rise is worth from each starting score. One or two series. */
function WorthBars({ series }: { series: { values: number[]; color?: string }[] }) {
  const H = 170;
  return (
    <div className="flex flex-col gap-1" style={SANS}>
      <div className="grid gap-2.5 items-end px-1.5" style={{ gridTemplateColumns: 'repeat(8, minmax(0, 1fr))', height: H + 22, borderBottom: '2px solid #1c1917' }}>
        {series[0].values.map((_, k) => (
          <div key={k} className="flex gap-1 items-end h-full">
            {series.map((s, j) => (
              <div key={j} className="flex-1 flex flex-col items-center justify-end gap-1 h-full">
                <span className="text-[12px] font-extrabold">{s.values[k].toFixed(1)}</span>
                <div className="w-full rounded-t-[3px]" style={{ height: Math.max(3, (s.values[k] / WORTH_MAX) * H), background: s.color ?? FILLS[k], border: '1px solid rgba(0,0,0,.2)' }} />
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="grid gap-2.5 px-1.5 text-center text-[12px] font-bold" style={{ gridTemplateColumns: 'repeat(8, minmax(0, 1fr))' }}>
        {series[0].values.map((_, k) => <span key={k}>{k + 2}→{k + 3}</span>)}
      </div>
    </div>
  );
}

interface RevealScreenProps {
  /** 'social': after the Term 3 gamble. 'personal': after the Term 4 gamble. */
  block: GambleBlock;
  /** Ladder index where each gamble was accepted (LADDER.length = never), or null. */
  social: number | null;
  personal: number | null;
  /** True if that answer was "both seem equally good" rather than B. */
  socialEqual: boolean;
  personalEqual: boolean;
  onContinue: () => void;
}

/** The adviser's slides after a gamble, on the 1440×900 desk stage. */
export default function RevealScreen({ block, social, personal, socialEqual, personalEqual, onContinue }: RevealScreenProps) {
  const t = REVEAL_TEXT;
  const socialOnly = block === 'social';
  const openedAt = useRef(Date.now());
  const total = socialOnly ? 3 : 2;
  const [slide, setSlide] = useState(1);
  // Minimum time on each slide
  const wait = useMinDwell(MIN_TIMES.revealSlideMs, slide);

  const term3 = FRAMEWORK_RULES[ElectionCycle.SocietalUtility].targetMetricName;
  const term4 = FRAMEWORK_RULES[ElectionCycle.PersonalUtility].targetMetricName;

  // Social reveal: 'higher' = more cautious for others than the public is.
  const vsPublic = socialOnly && social !== null ? compareCaution(social, PUBLIC_OTHERS) : null;
  // Personal reveal: 'lower' = less cautious for yourself than for others (the usual pattern).
  const direction = !socialOnly && social !== null && personal !== null ? compareCaution(personal, social) : null;

  useEffect(() => {
    track('elicitation_reveal_opened', {
      block,
      social_accepted_at: social === null ? null : acceptedLabel(social),
      personal_accepted_at: personal === null ? null : acceptedLabel(personal),
      direction: socialOnly ? vsPublic : direction,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleContinue = () => {
    track('elicitation_reveal_closed', { block, dwell_ms: Date.now() - openedAt.current });
    onContinue();
  };

  const othersColor = INK.others;
  const selfColor = INK.self;
  const markers: Marker[] = socialOnly
    ? [
      ...(social !== null ? [{ label: t.ladder.you, index: social, color: othersColor, solid: false }] : []),
      { label: t.ladder.publicOthers, index: PUBLIC_OTHERS, color: othersColor, solid: true },
    ]
    : [
      ...(personal !== null ? [{ label: t.ladder.youSelf, index: personal, color: selfColor, solid: false }] : []),
      { label: t.ladder.publicSelf, index: PUBLIC_SELF, color: selfColor, solid: true },
      ...(social !== null ? [{ label: t.ladder.youOthers, index: social, color: othersColor, solid: false }] : []),
      { label: t.ladder.publicOthers, index: PUBLIC_OTHERS, color: othersColor, solid: true },
    ];

  const pub = (i: number) => acceptedLabel(i);
  const accent = socialOnly ? INK.others : INK.self;

  let body: React.ReactNode = null;
  if (socialOnly && slide === 1) {
    const lines = social !== null ? answerLines('social', social, socialEqual) : null;
    body = (
      <>
        <SlideTitle>{t.social.s1Title}</SlideTitle>
        <Ladder markers={markers} />
        {lines && <><P>{lines[0]}</P><P><b>{lines[1]}</b></P></>}
        {vsPublic && <P size={17}>{t.social.vsPublic[vsPublic](pub(PUBLIC_OTHERS))}</P>}
      </>
    );
  } else if (socialOnly && slide === 2) {
    body = (
      <>
        <SlideTitle>{t.social.s2Title}</SlideTitle>
        <P size={17}>{t.social.s2Body}</P>
        <span className="paper-cap" style={{ color: '#57534e' }}>{t.social.s2BarsLabel}</span>
        <WorthBars series={[{ values: WORTH_OTHERS }]} />
        <div className="rounded-md p-4 text-[17px] leading-[1.45]" style={{ border: `2px solid ${INK.others}` }}>
          <b>{t.social.source}</b>
          {/* Its own line, so "They" isn't left hanging at the end of the first (15 Dec) */}
          <span className="block mt-1">{t.social.sourceNot}</span>
        </div>
      </>
    );
  } else if (socialOnly) {
    body = (
      <>
        <SlideTitle>{t.social.s3Title}</SlideTitle>
        <div className="grid grid-cols-2 gap-4">
          {[2, 8].map((from) => (
            <div key={from} className="rounded-md p-4" style={{ background: '#f1ead8' }}>
              <div className="text-[14px] font-extrabold" style={{ ...SANS, color: INK.others }}>{t.social.worthOf(from)} {t.social.worthUnit}</div>
              <div className="text-[46px] font-black leading-tight" style={{ fontFamily: 'var(--font-display)' }}>{WORTH_OTHERS[from - 2].toFixed(1)}</div>
            </div>
          ))}
        </div>
        <P size={18}>{t.social.s3Body(term3)}</P>
        <P size={18}><b>{t.social.s3Remember}</b></P>
      </>
    );
  } else if (slide === 1) {
    body = (
      <>
        <SlideTitle>{t.personal.s1Title[direction ?? 'lower']}</SlideTitle>
        <Ladder markers={markers} />
        {social !== null && personal !== null && (
          <P>{t.personal.compare(answerShort('personal', personal), answerShort('social', social))}</P>
        )}
        {personal !== null && <P size={17}>{answerLines('personal', personal, personalEqual)[1]}</P>}
        <P><b>{t.personal.publicPattern(pub(PUBLIC_SELF), pub(PUBLIC_OTHERS))}</b></P>
      </>
    );
  } else {
    body = (
      <>
        <SlideTitle>{t.personal.s2Title}</SlideTitle>
        <P size={18}>
          {/* Term 3, then Term 4 on its own line */}
          <span className="block">{t.personal.src3(term3)}</span>
          <span className="block">{t.personal.src4(term4)}</span>
        </P>
        {/* The one thing to take away, as big as the slide allows */}
        <div className="rounded-md px-6 py-5 text-[26px] leading-[1.3] font-bold" style={{ border: `3px solid ${INK.self}`, background: '#f5f0ff', fontFamily: 'var(--font-display)' }}>
          {t.personal.why(term3, term4)}
        </div>
        <div className="grid grid-cols-2 gap-4">
          {[{ label: t.personal.worthOthers, v: ratio(WORTH_OTHERS), c: INK.others }, { label: t.personal.worthSelf, v: ratio(WORTH_SELF), c: INK.self }].map((w) => (
            <div key={w.label} className="rounded-md p-4 flex items-center justify-between gap-3" style={{ background: '#f1ead8' }}>
              <span className="text-[15px] font-extrabold leading-snug" style={{ ...SANS, color: w.c }}>
                {w.label}: {t.personal.worthHead}
                <span className="block font-bold text-stone-600">{t.personal.worthTail}</span>
              </span>
              <span className="text-[40px] font-black leading-none" style={{ fontFamily: 'var(--font-display)' }}>{w.v}</span>
            </div>
          ))}
        </div>
        <P size={17}>
          <span className="underline underline-offset-4 decoration-2 font-bold">{t.personal.tradeoffLead(term4)}</span>{' '}
          {t.personal.tradeoffRest}
        </P>
      </>
    );
  }

  return (
    <div className="absolute inset-0 flex flex-col gap-3.5" style={{ padding: '34px 120px' }}>
      <PlaceLine>{socialOnly ? t.place.social : t.place.personal} · {t.slide(slide, total)}</PlaceLine>
      <CabinetScreen unit={t.unit} aside="For the Prime Minister" accent={accent} height={700}>
        <AnimatePresence mode="wait">
          <motion.div
            key={slide}
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -30 }}
            transition={{ duration: 0.25 }}
            className="flex flex-col gap-4"
          >
            {body}
          </motion.div>
        </AnimatePresence>
      </CabinetScreen>
      <SlideNav
        onBack={slide > 1 ? () => setSlide(slide - 1) : undefined}
        onNext={() => (slide < total ? setSlide(slide + 1) : handleContinue())}
        nextDisabled={wait > 0}
        nextLabel={waitLabel(slide < total ? 'Next' : socialOnly ? t.social.button : t.personal.button, wait)}
      />
    </div>
  );
}

