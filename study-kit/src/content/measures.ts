// ============================================================================
// The four measures: ONE source for the words both arms use (game + wiki), so
// the two conditions teach the same content in the same words (content
// matching). The names and one-line descriptions match the questionnaire
// (q-0.93). Philosophers' names (Bentham, Rawls) are deliberately not used.
//
// Names (8 Dec 2026, after the supervisor's play-through): Maximise, Light
// Safety Net, Intermediate Safety Net, Full Safety Net. The NAMES carry no
// percentages; the percentages live only on the scale ("how strongly does it
// lean towards worse-off people?"), which the game first shows in Level 3.
// To rename a measure, change NAMES below (the wiki's MDX prose and a few game
// strings also spell the names out: grep for the old name).
//
// Scale positions: 0% (Maximise: not at all) to 100% (Full Safety Net: only
// the lowest score counts). The middle two sit at their real λ′ = (1−λ)/(1+λ):
// 38% (Intermediate, deciding for others) and 29% (Light, own lives).
// Since 9 Dec 2026 (supervisor's recipe) these come from the SD-weighted average
// curves of the game's 261 respondents, which are also the game's reference
// curves (WelfareMetrics.ts): each respondent's curve (rescaled 0 at LS 2, 10 at
// LS 10; flat curves left out) is weighted by 1 / its standard deviation across
// LS 2–10, that SD weighted by the UK share at each LS (ONS Table 3, YE March
// 2023; LS 3, 5, 7, 9 split half to each neighbour, LS 0–1 counted as 2).
// Notebook: "utility_curve_weighting_step_by_step.ipynb". Lean: λ = (next 2-point
// gain) / (previous 2-point gain) for the runs 2→4→6, 4→6→8, 6→8→10; lean = mean
// λ′ of the three runs (social 38.3%, personal 29.1%). Before: 39% / 28%, from
// the earlier hard-coded curves of unrecorded origin. The ids
// (nals/mwb/nfi/nps) are unchanged, so the data, telemetry and database are
// unaffected.
//
// "Worth" (supervisor, 8 Dec): utilities can't be compared BETWEEN people.
// Only compare within one valuer: one person's own 2→3 against their own
// 8→9, or the measure's (the government's) value of one person's 2→3 against
// another's 8→9. WORTH_RATIO below gives the reference-curve ratios.
//
// Rule for the post-test: these words may teach the CONCEPTS the post-test
// asks about, but must not copy a post-test item's wording or examples.
// ============================================================================

/** The four names. Change a name here and it changes in the questionnaire and both apps' shared copy. */
export const NAMES = {
  nals: 'Maximise',
  mwb: 'Full Safety Net',
  nfi: 'Intermediate Safety Net',
  nps: 'Light Safety Net',
} as const;
const N = NAMES;

export type MeasureId = 'nals' | 'mwb' | 'nfi' | 'nps';

/** Game level order: L1 Maximise (nals), L2 Full Safety Net (mwb), L3 Intermediate (nfi, 38%), L4 Light (nps, 29%). */
export const MEASURE_ORDER: MeasureId[] = ['nals', 'mwb', 'nfi', 'nps'];

export interface MeasureCopy {
  id: MeasureId;
  /** Short label for tight spaces (table headers, score lines). */
  abbr: string;
  /** Full name (the same as abbr since Dec 2026: the names are short enough). */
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
    abbr: N.nals,
    name: N.nals,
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
    abbr: N.mwb,
    name: N.mwb,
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
    abbr: N.nfi,
    name: N.nfi,
    lean: 38,
    level: 3,
    oneLine: 'gains count more the lower people start, with a lot of extra weight on the worse-off, based on the choices people make when deciding for others',
    calculation: 'Each life satisfaction score is converted with the values people give when deciding for others; the score is the average.',
    rule: 'A point near the bottom counts far more than a point near the top.',
    rephrasing: 'How people would judge the whole country if they were choosing on behalf of everyone else, with extra weight on the worse-off.',
    rewards: 'Lifting people out of the low scores. Deciding for others, people weigh a gain at the bottom far more heavily than a gain at the top.',
    misses: 'Gains near the top, which count for little however many people get them.',
    pro: 'Puts most weight on lifting people out of the bottom, as people choose when deciding for others.',
    con: 'Big gains for the many count for little.',
  },
  nps: {
    id: 'nps',
    abbr: N.nps,
    name: N.nps,
    lean: 29,
    level: 4,
    oneLine: 'gains count more the lower people start, with some extra weight on the worse-off, based on the risks people would take in their own lives',
    calculation: 'Each life satisfaction score is converted with the values people give for risks in their own lives; the score is the average.',
    rule: `A point near the bottom still counts for more, but less so than under ${N.nfi}. A big lift for many people in the middle can be worth it.`,
    rephrasing: 'How much risk people think is worth taking for a gain in their own lives, applied to everyone.',
    rewards: 'Gains for many people. For their own lives, people value a point more the lower they start, but many gains further up still add up.',
    misses: 'A few people left at the bottom, who can be outweighed by enough gains elsewhere.',
    pro: 'Values gains for many people, while still giving extra weight to the worse-off.',
    con: 'It will accept a few people left at the bottom if enough others gain.',
  },
};

/** The scale every measure sits on: the lines both arms state in the same words. */
export const SCALE_COPY = {
  question: 'How strongly does it lean towards worse-off people?',
  ends: '0% means not at all: every point counts the same. 100% means it only cares about the lowest score.',
  notAMix: `The percentage is how strongly a measure leans towards worse-off people. It is not a mix of the other two scores: ${N.mwb} looks at one person, the very lowest, while the middle measures look at everyone and give people lower down more weight.`,
};

/** Utility and where it comes from: the lines both arms state in the same words. */
export const UTILITY_COPY = {
  definition: 'Utility is how much a 1-point rise in life satisfaction is worth, which depends on where the person starts.',
  diminishing: 'For most people, each extra point is worth a little less than the one before it.',
  source: 'The values come from the choices people make between a sure outcome and a gamble, not from how many people are at each score.',
  caution: 'Most people are more cautious when deciding for others than when deciding for themselves.',
  why: `People are more cautious when deciding for others, so ${N.nfi} puts more weight on avoiding very low life satisfaction than ${N.nps} does.`,
};

/**
 * How much a 2→3 rise counts against an 8→9 rise, WITHIN one valuer (reference
 * curves, WelfareMetrics.getUtility, the SD-weighted averages): deciding for
 * others 3.497 / 0.276 ≈ 12.7; own lives 2.769 / 0.449 ≈ 6.2 (to the nearest
 * half: 12½ and 6). Both arms quote these, never a between-person comparison.
 * Recompute if the reference curves change.
 */
export const WORTH_RATIO = {
  others: '12½',
  own: '6',
  othersLine: 'Deciding for others, people count a rise from 2 to 3 about 12½ times as much as a rise from 8 to 9.',
  ownLine: 'For their own lives, people count a rise from 2 to 3 about 6 times as much as a rise from 8 to 9.',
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
