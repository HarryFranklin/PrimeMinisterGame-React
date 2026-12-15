import { ElectionCycle } from './types';
import { MEASURES } from '@study';
import { MEASURE_OF } from './measureIds';
import { WelfareMetrics } from './WelfareMetrics';

export interface PressPerson {
  name: string;
  outlet: string;
  emoji: string;
}

/**
 * A pool of fictional journalists/outlets, one picked at random per press
 * conference so the same face isn't asking every time. Kept separate from
 * PM_PROFILES/dpm-style "recurring character" data on purpose — these are
 * meant to feel like an anonymous press pool, not named recurring cast.
 */
export const PRESS_PEOPLE: PressPerson[] = [
  { name: "Priya Nair", outlet: "The Daily Ledger", emoji: "👩🏽" },
  { name: "Tom Fitzgerald", outlet: "Channel 6 News", emoji: "👨🏻" },
  { name: "Wei Chen", outlet: "The National Post", emoji: "🧑🏻" },
  { name: "Amara Bello", outlet: "Capital Wire", emoji: "👩🏿" },
  { name: "Liam O'Sullivan", outlet: "The Morning Herald", emoji: "👨🏼" },
  { name: "Sofia Reyes", outlet: "Public Eye Weekly", emoji: "👩🏻" },
];

export const getRandomPressPerson = (): PressPerson =>
  PRESS_PEOPLE[Math.floor(Math.random() * PRESS_PEOPLE.length)];

/**
 * Two different journalists for the two questions: one asks from the left of
 * the scrum and the other from the right, and which side goes first is random.
 */
export interface PressPair {
  first: PressPerson;
  second: PressPerson;
  /** Asks question 3 (the two towns), from the same side as the first. */
  third: PressPerson;
  firstOnLeft: boolean;
}

export const getPressPair = (): PressPair => {
  const a = Math.floor(Math.random() * PRESS_PEOPLE.length);
  let b = Math.floor(Math.random() * (PRESS_PEOPLE.length - 1));
  if (b >= a) b += 1;
  const rest = PRESS_PEOPLE.filter((_, i) => i !== a && i !== b);
  const third = rest[Math.floor(Math.random() * rest.length)];
  return { first: PRESS_PEOPLE[a], second: PRESS_PEOPLE[b], third, firstOnLeft: Math.random() < 0.5 };
};

interface MetricQuestionOption {
  text: string;
  /** Which cycle this phrasing actually describes — the option is correct iff this matches the current cycle. */
  cycle: ElectionCycle;
}

/**
 * Each cycle's own metric, reworded away from its exact in-game phrasing —
 * this is deliberate: recognising the words verbatim isn't the same as
 * understanding the concept, so the correct option below never repeats
 * FRAMEWORK_RULES[cycle].targetMetricName or targetMetricDescription word
 * for word.
 */
// The wording lives in the shared study kit, so the wiki's quick checks use the same options.
const METRIC_REPHRASINGS = Object.fromEntries(
  Object.values(ElectionCycle).filter((c): c is ElectionCycle => typeof c === 'number').map((c) => [c, MEASURES[MEASURE_OF[c]].rephrasing])
) as Record<ElectionCycle, string>;

/**
 * Hand-picked wrong options per cycle, rather than derived automatically.
 * Each pair is chosen to be a plausible confusion for that specific
 * framework — e.g. Benthamite's wrong options are Rawlsian (easy to
 * conflate "the average" with "the worst-off") and Personal Utility (both
 * involve averaging), rather than a random pair of the remaining three.
 */
const WRONG_OPTION_CYCLES: Record<ElectionCycle, [ElectionCycle, ElectionCycle]> = {
  [ElectionCycle.Benthamite]: [ElectionCycle.Rawlsian, ElectionCycle.PersonalUtility],
  [ElectionCycle.Rawlsian]: [ElectionCycle.SocietalUtility, ElectionCycle.Benthamite],
  [ElectionCycle.SocietalUtility]: [ElectionCycle.Rawlsian, ElectionCycle.Benthamite],
  [ElectionCycle.PersonalUtility]: [ElectionCycle.Benthamite, ElectionCycle.SocietalUtility],
};

export interface MetricQuestion {
  prompt: string;
  options: MetricQuestionOption[];
  correctIndex: number;
}

/**
 * Builds "what did you actually govern by" as a 3-option question with the
 * options shuffled (so the correct answer isn't always in the same slot).
 */
export function buildMetricQuestion(cycle: ElectionCycle): MetricQuestion {
  const [wrongA, wrongB] = WRONG_OPTION_CYCLES[cycle];
  const options: MetricQuestionOption[] = [
    { text: METRIC_REPHRASINGS[cycle], cycle },
    { text: METRIC_REPHRASINGS[wrongA], cycle: wrongA },
    { text: METRIC_REPHRASINGS[wrongB], cycle: wrongB },
  ];

  // Deterministic-per-cycle shuffle (not re-randomised on every re-render,
  // just varied so the answer isn't always option A) — simple rotation
  // keyed off the cycle's own numeric value.
  const rotation = cycle % 3;
  const rotated = [...options.slice(rotation), ...options.slice(0, rotation)];
  const correctIndex = rotated.findIndex(o => o.cycle === cycle);

  return {
    prompt: "You've led your government according to a specific measure of success this term. Which of these best describes what you were actually optimising for?",
    options: rotated,
    correctIndex,
  };
}

// ---------------------------------------------------------------------------
// Question 3 (Dec 2026): two towns, one chart each — "by the measure you were
// judged on, which town is doing better?". Replaces the Level 1 debrief's
// "same average, different towns" guess, in-world, for every term.
// The right answer is worked out from the measure itself (reference curves),
// not typed in, so it stays right if the curves change.
// ---------------------------------------------------------------------------

/** Each town: people at LS 0–10, one block per 1,000 residents. */
const TOWN_PAIRS: Record<ElectionCycle, [number[], number[]]> = {
  // 24 residents each (Dec 2026: was 12, same averages, too subtle and too squashed).
  // A: high average (7.5) but one resident at 2 and wide inequality. B: floor at 4, bunched
  // in the middle (4–8), lower average (5.8).
  [ElectionCycle.Benthamite]: [[0, 0, 1, 1, 1, 1, 2, 3, 6, 6, 3], [0, 0, 0, 0, 3, 6, 8, 6, 1, 0, 0]],
  // A: higher average, one resident at 1. B: lower average, nobody below 4.
  [ElectionCycle.Rawlsian]: [[0, 1, 0, 0, 0, 1, 2, 3, 3, 2, 0], [0, 0, 0, 0, 3, 4, 3, 2, 0, 0, 0]],
  // The same two towns in Terms 3 and 4, on purpose: the two utility measures pick differently.
  // A: everyone at 5–6. B: higher average, but two residents at 2.
  [ElectionCycle.SocietalUtility]: [[0, 0, 0, 0, 0, 6, 6, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 10, 0, 0]],
  [ElectionCycle.PersonalUtility]: [[0, 0, 0, 0, 0, 6, 6, 0, 0, 0, 0], [0, 0, 2, 0, 0, 0, 0, 0, 10, 0, 0]],
};

/** A town's score on this term's measure (LS for the first two; utility, 0–10, for the others). */
export function townScore(counts: number[], cycle: ElectionCycle): number {
  const people = counts.flatMap((n, ls) => Array<number>(n).fill(ls));
  if (cycle === ElectionCycle.Rawlsian) return Math.min(...people);
  const value = (ls: number) =>
    cycle === ElectionCycle.SocietalUtility ? WelfareMetrics.getUtility(ls, 'societal')
      : cycle === ElectionCycle.PersonalUtility ? WelfareMetrics.getUtility(ls, 'personal')
        : ls;
  return people.reduce((t, ls) => t + value(ls), 0) / people.length;
}

/** Why the right answer is right, shown once the answer is marked. */
const TOWN_WHY: Record<ElectionCycle, string> = {
  [ElectionCycle.Benthamite]: 'Town A. It averages 7.5 against Town B’s 5.8. Town A leaves someone at 2 and is far more unequal, while Town B keeps everyone at 4 or above, but your measure only looks at the average.',
  [ElectionCycle.Rawlsian]: 'Town B. Its worst-off resident is at 4. Town A has someone at 1, and that is all this measure looks at, however well everyone else is doing.',
  [ElectionCycle.SocietalUtility]: 'Town A. Your measure uses how people judge when choosing for others, and they are cautious then: leaving two people at 2 counts for more than lifting ten others to 8.',
  [ElectionCycle.PersonalUtility]: 'Town B. Your measure uses how people value their own lives, and they take more risks there: ten people at 8 outweigh the two left at 2. In Term 3, the same towns went the other way.',
};

/** What the journalist asks. Terms 3 and 4 spell the trade-off out, so the question is about how much the measure leans, not about reading the chart. */
const TOWN_ASK: Record<ElectionCycle, string> = {
  [ElectionCycle.Benthamite]: 'Two towns, A and B, the same size. By the measure you were judged on this term, which town is doing better?',
  [ElectionCycle.Rawlsian]: 'Two towns, A and B, the same size. By the measure you were judged on this term, which town is doing better?',
  [ElectionCycle.SocietalUtility]: 'Two towns, the same size. In Town B most people are doing very well, but two are left at 2. In Town A nobody is near the bottom, but nobody is doing very well either. By the measure you were judged on this term, which town is doing better?',
  [ElectionCycle.PersonalUtility]: 'Two towns, the same size. In Town B most people are doing very well, but two are left at 2. In Town A nobody is near the bottom, but nobody is doing very well either. By the measure you were judged on this term, which town is doing better?',
};

export interface TownQuestion {
  ask: string;
  towns: { label: string; counts: number[] }[];
  options: { text: string; correct: boolean; pick: 'A' | 'B' | 'same' }[];
  correctIndex: number;
  why: string;
}

export function buildTownQuestion(cycle: ElectionCycle): TownQuestion {
  const [a, b] = TOWN_PAIRS[cycle];
  const sa = townScore(a, cycle);
  const sb = townScore(b, cycle);
  const right: 'A' | 'B' | 'same' = Math.abs(sa - sb) < 0.005 ? 'same' : sa > sb ? 'A' : 'B';
  const options = [
    { text: 'Town A is doing better.', pick: 'A' as const },
    { text: 'Town B is doing better.', pick: 'B' as const },
    { text: 'They’re doing equally well.', pick: 'same' as const },
  ].map((o) => ({ ...o, correct: o.pick === right }));
  return {
    ask: TOWN_ASK[cycle],
    towns: [{ label: 'Town A', counts: a }, { label: 'Town B', counts: b }],
    options,
    correctIndex: options.findIndex((o) => o.correct),
    why: TOWN_WHY[cycle],
  };
}
