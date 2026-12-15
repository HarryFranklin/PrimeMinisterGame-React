/**
 * All on-screen wording for the utility elicitation blocks, in one place.
 *
 * Gamble wording follows Cooper et al. (2026)'s supplementary material,
 * adapted to chained gambles between adjacent levels: a sure LS X vs a
 * lottery between X+2 and X-2 (no death).
 *
 * Dec 2026 (diegetic redesign): the social gamble is a slide the Chief
 * Wellbeing Adviser presents in the Cabinet Room; the personal gamble is the
 * last card of the National Wellbeing Survey, which the PM answers as
 * themselves. Turning option B down brings the same slide or card back with
 * only the odds changed. Design: the "Diegetic Gambles" canvas.
 */
import { GambleBlock, LADDER, LADDER_LABELS, lossOutcome, winOutcome } from '../../utils/ElicitationEngine';

/** Wording shared by both blocks. */
export const GAMBLE_UI = {
  back: 'Back',
  certain: 'Certain',
  unchanged: 'Unchanged',
  squaresNote: (n: string) => `Each square is ${n} people.`,
  ladderLabel: 'Risk in option B',
};

interface BlockText {
  /** Line above the scene. */
  place: string;
  /** Header of the slide or card. */
  unit: string;
  aside: string;
  title: string;
  /** The situation, shown on every step (it never changes). */
  background: (x: number) => string;
  /** Extra line under the background (the social block's veil). */
  veil?: string;
  optionA: { name: string; tag: string; detail: (x: number) => string };
  optionB: { name: string; tag: string; detail: (x: number) => string };
  /** How the risk is described under the odds grid. */
  oddsLine: (label: string, x: number) => string;
  successLegend: (x: number) => string;
  failureLegend: (x: number) => string;
  question: string;
  /** Under the question: the options themselves are the buttons. */
  pickHint: string;
  /** Personal only: who should answer, shown prominently at the top. */
  asYou?: string;
  choose: { A: (x: number) => string; B: string; equal: string };
  /** The official's note: first showing, then after each turn-down. */
  noteFrom: string;
  noteFirst: string;
  noteRevised: (x: number, prev: string, now: string) => string;
  /** Stamp on a revised slide or card. */
  revisedStamp: string;
}

export const BLOCK_TEXT: Record<GambleBlock, BlockText> = {
  social: {
    place: 'Cabinet Room · before Term 3',
    unit: 'Wellbeing Unit · Chief Wellbeing Adviser',
    aside: 'For decision by the Prime Minister',
    title: 'Which policy do we fund for this group?',
    background: (x) =>
      `A large group of citizens all rate their life satisfaction as ${x} out of 10. The government can fund one of two policies for them.`,
    veil: 'You belong to this group too, but you don’t know whether you would be one of those who benefit or one of those who fall. Philosophers call this choosing behind a “veil of ignorance”.',
    optionA: {
      name: 'Policy A',
      tag: 'the sure thing',
      detail: (x) => `Guaranteed outcome. Everyone’s life satisfaction stays at ${x}.`,
    },
    optionB: {
      name: 'Policy B',
      tag: 'the gamble',
      detail: (x) =>
        `Outcomes vary between people. Some rise to ${winOutcome(x)}, but others fall to ${lossOutcome(x)}. No one can tell beforehand who will benefit.`,
    },
    oddsLine: (label, x) => `${label} people fall to ${lossOutcome(x)}.`,
    successLegend: (x) => `Benefit: LS ${winOutcome(x)}`,
    failureLegend: (x) => `Worse off: LS ${lossOutcome(x)}`,
    question: 'Your decision, Prime Minister',
    pickHint: 'Click the policy you would fund, or choose “Both seem equally good”.',
    choose: {
      A: (x) => `Fund Policy A: everyone stays at ${x}`,
      B: 'Fund Policy B: take the gamble',
      equal: 'Both seem equally good',
    },
    noteFrom: 'Chief Wellbeing Adviser',
    noteFirst:
      'Prime Minister, before your next term I need one decision from you.\n\nThis is a judgement for you. There is no right or wrong answer: choose what you think is best for them.',
    noteRevised: (x, prev, now) =>
      `The Treasury has revised Policy B. The outcomes are exactly the same as before: ${winOutcome(x)} or ${lossOutcome(x)}.\n\nOnly the odds have changed: now ${now} people fall, down from ${prev}.`,
    revisedStamp: 'Revised by the Treasury',
  },
  personal: {
    place: 'After hours · before Term 4',
    unit: 'National Wellbeing Survey',
    aside: 'Final question · anonymous',
    title: 'A choice about your own life',
    background: (x) =>
      `Imagine your life satisfaction is ${x} out of 10. All your life, you have had a health condition you were born with, which restricts your life somewhat. Your doctor says you must choose between two treatments.`,
    optionA: {
      name: 'Treatment A',
      tag: 'the sure thing',
      detail: (x) => `Guaranteed outcome. Your life satisfaction stays at ${x}.`,
    },
    optionB: {
      name: 'Treatment B',
      tag: 'the gamble',
      detail: (x) =>
        `Potentially better, but carries risk. If it works, your life satisfaction rises to ${winOutcome(x)}. If it fails, it falls to ${lossOutcome(x)}.`,
    },
    oddsLine: (label) => `It fails for ${label} people.`,
    successLegend: (x) => `Works: LS ${winOutcome(x)}`,
    failureLegend: (x) => `Fails: LS ${lossOutcome(x)}`,
    question: 'Which treatment would you choose?',
    pickHint: 'Click the treatment you would choose, or choose “Both seem equally good”.',
    asYou: 'Answer as yourself, not as Prime Minister. This is about your own life.',
    choose: {
      A: () => 'Treatment A',
      B: 'Treatment B',
      equal: 'Both seem equally good',
    },
    noteFrom: 'Chief Wellbeing Adviser',
    noteFirst:
      'PM, off the record: every citizen filled this in. It’s where their values come from.\n\nYour turn. Answer as you, not as Prime Minister. There are no right or wrong answers.',
    noteRevised: (x, prev, now) =>
      `Treatment B is now safer: it fails for ${now} people, down from ${prev}. It still works (${winOutcome(x)}) or fails (${lossOutcome(x)}): only the odds have changed.`,
    revisedStamp: 'Revised card',
  },
};

// ---------------------------------------------------------------------------
// What an answer means. At 1 in n, n−1 people rise for every one who falls.
// Turning B down at 1 in a and taking it at 1 in b means one fall outweighed
// a−1 rises but not b−1: a fall counted for between a−1 and b−1 times as
// much as an equal rise (expected utility, the standard gamble's assumption).
// ---------------------------------------------------------------------------

const RISES = LADDER.map((r) => Math.round(1 / r) - 1); // 1, 4, 9, 99, 999, …
const WORDS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const num = (k: number) => (k < WORDS.length ? WORDS[k] : k.toLocaleString('en-GB'));

/** Two lines explaining one answer: what was turned down and taken, then
 * what that says about a fall against a rise. `index` = where B (or "equally
 * good") was chosen, LADDER.length = never. */
export function answerLines(block: GambleBlock, index: number, equal: boolean, x = 4): [string, string] {
  const hi = winOutcome(x);
  const lo = lossOutcome(x);
  const never = index >= LADDER.length;
  const cur = never ? '' : LADDER_LABELS[index];
  const prev = index > 0 ? LADDER_LABELS[Math.min(index, LADDER.length) - 1] : '';
  const a = index > 0 ? num(RISES[Math.min(index, LADDER.length) - 1]) : '';
  const b = never ? '' : num(RISES[index]);

  if (block === 'social') {
    if (never) {
      return [
        `Even at ${prev}, with ${a} people rising for every one who falls, you said no.`,
        `So, in your eyes, one person falling from ${x} to ${lo} outweighed ${a} people rising from ${x} to ${hi}.`,
      ];
    }
    if (index === 0) {
      return [
        `At ${cur}, one person rises for every one who falls, and you ${equal ? 'found the two policies equally good' : 'took the gamble straight away'}.`,
        `So, in your eyes, a fall from ${x} to ${lo} counted for ${equal ? 'exactly as much as' : 'no more than'} an equal rise from ${x} to ${hi}.`,
      ];
    }
    const first = `At ${prev}, ${a} people would rise for every one who falls, and you still said no. At ${cur}, ${b} would rise for every one who falls, and you ${equal ? 'found the two policies equally good' : 'said yes'}.`;
    return equal
      ? [first, `So, in your eyes, one person falling from ${x} to ${lo} weighed the same as ${b} people rising from ${x} to ${hi}.`]
      : [first, `So, in your eyes, one person falling from ${x} to ${lo} outweighed ${a} people rising from ${x} to ${hi}, but not ${b}. A fall counted for between ${a} and ${b} times as much as an equal rise.`];
  }

  if (never) {
    return [
      `Even at ${prev}, when it would work ${a} times for every failure, you turned Treatment B down.`,
      `So, for your own life, a fall from ${x} to ${lo} counted for more than ${a} rises from ${x} to ${hi}.`,
    ];
  }
  if (index === 0) {
    return [
      `At ${cur}, the treatment works as often as it fails, and you ${equal ? 'found the two treatments equally good' : 'took it straight away'}.`,
      `So, for your own life, a fall from ${x} to ${lo} counted for ${equal ? 'exactly as much as' : 'no more than'} a rise from ${x} to ${hi}.`,
    ];
  }
  const first = `At ${prev}, Treatment B would work ${a} times for every failure, and you still said no. At ${cur}, it would work ${b} times for every failure, and you ${equal ? 'found the two treatments equally good' : 'said yes'}.`;
  return equal
    ? [first, `So, for your own life, a fall from ${x} to ${lo} weighed the same as ${b} rises from ${x} to ${hi}.`]
    : [first, `So, for your own life, a fall from ${x} to ${lo} counted for between ${a} and ${b} times as much as a rise from ${x} to ${hi}.`];
}

/** Short form of one answer, for the personal reveal's comparison line. */
export const answerShort = (block: GambleBlock, index: number) => {
  const what = block === 'social' ? 'backed Policy B' : 'chose Treatment B';
  if (index >= LADDER.length) return `never ${what}`;
  return `${what} at ${LADDER_LABELS[index]}`;
};

/** The two reveals: slides in the Cabinet Room. `term3` and `term4` are the
 * measure names (from FRAMEWORK_RULES), so a rename flows through. */
export const REVEAL_TEXT = {
  place: {
    social: 'Cabinet Room · after your decision',
    personal: 'Cabinet Room · the next morning',
  },
  unit: 'Wellbeing Unit',
  slide: (n: number, total: number) => `slide ${n} of ${total}`,
  social: {
    s1Title: 'What your answer shows',
    vsPublic: {
      higher: (pub: string) => `You were more cautious than most people, who back Policy B at ${pub}.`,
      lower: (pub: string) => `You were more willing to take a chance than most people, who wait until ${pub}.`,
      none: (pub: string) => `Most people answered the same way: they also back Policy B at ${pub}. When people choose for others, they want the risk of a fall to be small before they will gamble.`,
    },
    s2Title: 'Every citizen answered the same question',
    s2Body:
      'We asked them from different starting points. Their answers show what a 1-point rise in life satisfaction is worth when deciding for others, depending on where a person starts.',
    s2BarsLabel: 'What a +1 rise is worth when deciding for others, from each starting score',
    source: 'These values come from the choices your citizens made between a sure outcome and a gamble, like the one you just made.',
    sourceNot: 'They do not come from how many people are at each score.',
    s3Title: 'Term 3: your country is judged with these values',
    worthOf: (from: number) => `A rise from ${from} to ${from + 1}`,
    worthUnit: 'is worth',
    s3Body: (term3: string) =>
      `In Term 3, ${term3} counts every bill’s gains and losses with your citizens’ values. Lifting someone near the bottom counts for far more than adding a point to someone already doing well. Helping people who are doing well still counts, just for less.`,
    s3Remember: 'Remember where these values came from: choices made for other people.',
    button: 'Begin Term 3',
  },
  personal: {
    s1Title: {
      lower: 'You took a bigger risk with your own life than with your citizens’',
      higher: 'You were more cautious with your own life than with your citizens’',
      none: 'You were just as cautious for yourself as for your citizens',
    },
    compare: (self: string, others: string) => `For yourself, you ${self}. For your citizens, you ${others}.`,
    publicPattern: (self: string, others: string) =>
      `Most people would take a ${self} risk for themselves, but want it down to ${others} before taking it for others. People are more cautious when deciding for others than when deciding for themselves: in a UK study of about 300 adults, almost three quarters were.`,
    s2Title: 'The same question gives two sets of values',
    /** The key sentence (lo4_why): shown large. */
    why: (term3: string, term4: string) =>
      `People are more cautious when deciding for others, so ${term3} puts more weight on avoiding very low life satisfaction than ${term4} does.`,
    // Within one valuer only (supervisor, 8 Dec): each card compares a 2→3 rise with an
    // 8→9 rise on the same curve, never one curve's value against the other's.
    worthHead: 'a rise from 2 to 3 counts',
    worthTail: 'as much as a rise from 8 to 9',
    worthOthers: 'Choosing for others (Term 3)',
    worthSelf: 'Choosing for yourself (Term 4)',
    legendOthers: (term3: string) => `For others: Term 3 (${term3})`,
    legendSelf: (term4: string) => `For yourself: Term 4 (${term4})`,
    src3: (term3: string) => `Term 3 (${term3}) used the values people give when choosing for others.`,
    src4: (term4: string) => `Term 4 (${term4}) uses the values they give for risks in their own lives.`,
    /** Underlined on the slide (15 Dec). */
    tradeoffLead: (term4: string) => `${term4} is more willing to leave one person low if many others gain.`,
    tradeoffRest: 'It goes by the risks people would take for themselves: should other people’s caution hold you back from a gain you would take a chance on?',
    button: 'Begin Term 4',
  },
  ladder: {
    never: 'Never',
    you: 'You',
    youSelf: 'You (self)',
    youOthers: 'You (citizens)',
    publicSelf: 'Most, self',
    publicOthers: 'Most, others',
  },
};
