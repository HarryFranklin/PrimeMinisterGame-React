// ============================================================================
// The four measures: ONE source for the words both arms use (game + wiki), so
// the two conditions teach the same content in the same words (content
// matching). The names and one-line descriptions match the questionnaire
// (q-0.92). Philosophers' names (Bentham, Rawls) are deliberately not used.
//
// Names (Dec 2026, agreed with supervisor): every measure is a point on ONE
// scale, "how strongly does it lean towards worse-off people?", from 0%
// (Maximise: not at all) to 100% (Safety Net: only the lowest score counts).
// The middle two sit at their real λ′ = (1−λ)/(1+λ): 39% (social utility) and
// 28% (personal utility). From the game's reference curves (WelfareMetrics.ts)
// at LS 2, 4, 6, 8, 10: λ = (next 2-point gain) / (previous 2-point gain) for
// the runs 2→4→6, 4→6→8, 6→8→10; lean = mean λ′ of the three runs
// (social 64%, 37%, 16% → 38.9%; personal 42%, 27%, 16% → 28.3%). Recompute
// if the reference curves change (method: the "Worse-off Weight Slider" artifact). The ids (nals/mwb/nfi/nps) are unchanged, so the
// data, telemetry and database are unaffected.
//
// Rule for the post-test: these words may teach the CONCEPTS the post-test
// asks about, but must not copy a post-test item's wording or examples.
// ============================================================================

export type MeasureId = 'nals' | 'mwb' | 'nfi' | 'nps';

/** Game level order: L1 Maximise (nals), L2 Safety Net (mwb), L3 39% (nfi), L4 28% (nps). */
export const MEASURE_ORDER: MeasureId[] = ['nals', 'mwb', 'nfi', 'nps'];

export interface MeasureCopy {
  id: MeasureId;
  /** Short label for tight spaces (table headers, score lines). */
  abbr: string;
  /** Full name. The same as abbr for the two ends of the scale. */
  name: string;
  /** Where it sits on the scale: how strongly it leans towards worse-off people (0–100). */
  lean: number;
  /** Game level that judges by this measure (1–4). */
  level: number;
  /** One-line description, as in the questionnaire's views items. */
  oneLine: string;
  /** How the number is worked out. */
  calculation: string;
  /** How it judges a 1-point rise (the game's briefing tip). */
  rule: string;
  /** Plain description used as the right answer in the "what does it measure?" check
   *  (the game's press conference Q1). Deliberately not the name's own words. */
  rephrasing: string;
  /** What it rewards and what it misses (newspaper p3; wiki case studies). */
  rewards: string;
  misses: string;
  /** The approach's pros and cons (newspaper summary; wiki case studies). */
  pro: string;
  con: string;
}

export const MEASURES: Record<MeasureId, MeasureCopy> = {
  nals: {
    id: 'nals',
    abbr: 'Maximise',
    name: 'Maximise',
    lean: 0,
    level: 1,
    oneLine: 'values everyone’s wellbeing equally, regardless of how it is distributed',
    calculation: 'Add up everyone’s life satisfaction and divide by the number of people.',
    rule: 'Every point counts the same, whoever gets it.',
    rephrasing: 'The average happiness score across the whole population, with every citizen’s situation considered equally.',
    rewards: 'Gains for anyone. A rise from 8 to 9 counts exactly as much as a rise from 2 to 3.',
    misses: 'Who pays. A point lost by someone struggling counts no more than a point gained by someone thriving.',
    pro: 'Every gain counts, so it aims for the most good for the most people.',
    con: 'It will trade the worst-off for gains to people already doing well.',
  },
  mwb: {
    id: 'mwb',
    abbr: 'Safety Net',
    name: 'Safety Net',
    lean: 100,
    level: 2,
    oneLine: 'only values the wellbeing of the least well-off',
    calculation: 'Find the lowest life satisfaction score anyone in the country has.',
    rule: 'Only the lowest score counts. Lift the person at the very bottom, or nothing changes.',
    rephrasing: 'The wellbeing of whichever single citizen is currently faring the worst in the country.',
    rewards: 'Lifting the single worst-off person.',
    misses: 'Everyone else. Gains above the very bottom count for nothing, however large, and however many people get them.',
    pro: 'Nobody is left behind.',
    con: 'Gains for everyone else count for nothing, however large.',
  },
  nfi: {
    id: 'nfi',
    abbr: '39% Safety Net',
    name: '61% Maximise / 39% Safety Net',
    lean: 39,
    level: 3,
    oneLine: 'gains count more the lower people start, with even more weight on the worse-off, based on the choices people make when deciding for others',
    calculation: 'Each citizen judges the whole country’s spread of life satisfaction with the values they gave when deciding for others; the score is the average of those judgements.',
    rule: 'A point near the bottom counts far more than a point near the top.',
    rephrasing: 'How citizens would judge the whole country if they were choosing on behalf of everyone else, with extra weight on the worst-off.',
    rewards: 'Lifting people out of the low scores. Deciding for others, people weigh a gain at the bottom far more heavily than a gain at the top.',
    misses: 'Gains near the top, which count for little however many people get them.',
    pro: 'Puts most weight on lifting people out of the bottom, as people choose when deciding for others.',
    con: 'Big gains for the many count for little.',
  },
  nps: {
    id: 'nps',
    abbr: '28% Safety Net',
    name: '72% Maximise / 28% Safety Net',
    lean: 28,
    level: 4,
    oneLine: 'gains count more the lower people start, with some extra weight on the worse-off, based on the risks people would take in their own lives',
    calculation: 'Each citizen’s life satisfaction is converted with the values they gave for risks in their own life; the score is the average.',
    rule: 'A point near the bottom still counts for more, but less so than under 39% Safety Net. A big lift for many people in the middle can be worth it.',
    rephrasing: 'How each citizen values changes to their own life, based on the risks they would be willing to take for themselves.',
    rewards: 'Gains for many people. Each person values a point more the lower they start, but many gains further up still add up.',
    misses: 'A few people left at the bottom, who can be outweighed by enough gains elsewhere.',
    pro: 'Values gains for many people, while still giving extra weight to the worse-off.',
    con: 'It will accept a few people left at the bottom if enough others gain.',
  },
};

/** The scale every measure sits on: the lines both arms state in the same words. */
export const SCALE_COPY = {
  question: 'How strongly does it lean towards worse-off people?',
  ends: '0% means not at all: every point counts the same. 100% means it only cares about the lowest score.',
  notAMix: 'The percentage is how strongly a measure leans towards worse-off people. It is not a mix of the other two scores: Safety Net looks at one person, the very lowest, while the middle measures look at everyone and give people lower down more weight.',
};

/** Utility and where it comes from: the lines both arms state in the same words. */
export const UTILITY_COPY = {
  definition: 'Utility is how much a 1-point rise in life satisfaction is worth, which depends on where the person starts.',
  diminishing: 'For most people, each extra point is worth a little less than the one before it.',
  source: 'The values come from the choices people make between a sure outcome and a gamble, not from how many people are at each score.',
  caution: 'Most people are more cautious when deciding for others than when deciding for themselves.',
  why: 'Because people are more cautious when deciding for others, 39% Safety Net puts more weight on avoiding very low life satisfaction than 28% Safety Net does.',
};

/** The "what does it measure?" check (game press conference Q1; wiki quick check). */
export const MEASURE_CHECK_PROMPT = 'Which of these best describes what this measure tracks?';

/** Plausible wrong options for each measure's check (the game's hand-picked confusions). */
export const MEASURE_CHECK_WRONG: Record<MeasureId, [MeasureId, MeasureId]> = {
  nals: ['mwb', 'nps'],
  mwb: ['nfi', 'nals'],
  nfi: ['mwb', 'nals'],
  nps: ['nals', 'nfi'],
};
