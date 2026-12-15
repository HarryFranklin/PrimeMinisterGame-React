// ============================================================================
// Baseline (pre-test) and post-test questions – SINGLE SOURCE OF TRUTH.
// From "5. Learning Objectives and Questionnaire" (19 Oct 2026), plus
// demographics adapted from the supervisor's earlier survey (surveyForms.js).
//
// Both apps render these with the same component, so a change here reaches
// both arms. Bump QUESTIONNAIRE_VERSION when wording changes – it's saved
// with every participant's answers.
//
// Answers are stored by item id (and row id for grids), e.g.
//   pretest.answers.ls = 7, posttest.answers['lo3_2'] = { benthamite: 'X', … }
//
// Chart data: charts.json. Correct answers: /study-kit/answer-key.json (not
// shipped to participants' browsers; used by the export's scoring).
// ============================================================================

import charts from './charts.json';
import { NAMES } from './measures';

// Measure names come from measures.ts, so a rename reaches the questionnaire too.
const N = NAMES;

// Every change between versions is listed in /study-kit/QUESTIONNAIRE-CHANGES.md.
export const QUESTIONNAIRE_VERSION = 'q-0.95 (15 Dec 2026, main study draft)';

export type Condition = 'game' | 'wiki';
export type Phase = 'pre' | 'post';
/** Text that differs between arms: { game: '…', wiki: '…' }. */
export type ArmText = string | Record<Condition, string>;

export interface Option {
  value: string;
  label: string;
}

/** A statement in a grid; its wording can differ between arms. */
export interface GridRow {
  value: string;
  label: ArmText;
}

interface ItemBase {
  id: string;
  prompt: ArmText;
  help?: string;
  /** Default true. Optional items can be left blank. */
  required?: boolean;
  /** Only shown to this arm. Keep arm-only items LAST (in the phase or on
   * their page) so every shared question has the same number in both arms. */
  onlyFor?: Condition;
  /** Shown without a question number (e.g. optional final comments). */
  unnumbered?: boolean;
  /** Only shown when another item on the same page has this answer (e.g. a follow-up
   * after "Yes"). Give follow-ups `unnumbered`, so numbers don't jump. A hidden
   * item's answer is dropped when the page is saved. */
  showIf?: { id: string; value: string };
}

export type Item =
  | (ItemBase & { type: 'single'; options: Option[] })
  | (ItemBase & { type: 'multi'; options: Option[] }) // "select all that apply"; none ticked is a valid answer
  | (ItemBase & {
      type: 'number';
      min?: number;
      max?: number;
      integer?: boolean;
      prefix?: string;
      suffix?: string;
      /** Extra button(s) that count as an answer instead of a number. */
      alternatives?: Option[];
    })
  | (ItemBase & { type: 'scale'; min: number; max: number; lowLabel: string; highLabel: string; alternatives?: Option[] })
  | (ItemBase & {
      type: 'grid'; // one answer per row
      rows: GridRow[];
      options: Option[];
      /** 'matrix': statements down the side, the answer scale across the top
       * once (for agree/disagree batteries). Default 'cards': each row in its
       * own box with its own buttons (for rows whose answers are long). */
      layout?: 'cards' | 'matrix';
      /** Show the rows in a random order, fixed per participant. The order
       * shown is saved with the answers (`row_orders`). */
      shuffleRows?: boolean;
    })
  | (ItemBase & { type: 'text'; multiline?: boolean; /** Default 200 (one line) / 1500 (multiline). */ maxLength?: number });

/** Non-question content (info, charts, tables). Shown inside the box of the
 * question that FOLLOWS it, under that question's number. */
export type Block =
  | { type: 'info'; text: ArmText }
  | { type: 'charts'; charts: string[] } // ids in DISTRIBUTIONS
  | { type: 'table'; columns: string[]; rows: string[][] };

export interface Page {
  id: string;
  title: string;
  intro?: string;
  onlyFor?: Condition;
  content: (Item | Block)[];
}

// ---------------------------------------------------------------------------
// Shared option sets
// ---------------------------------------------------------------------------
const PREFER_NOT: Option = { value: 'prefer_not', label: 'Prefer not to say' };
const DONT_KNOW: Option = { value: 'dont_know', label: 'I don’t know' };

const opts = (...labels: string[]): Option[] =>
  labels.map((label, i) => ({ value: String.fromCharCode(97 + i), label })); // a, b, c…

// ---------------------------------------------------------------------------
// Charts used in questions live in charts.json (shared with the scoring script,
// which works out the LO1 / LO2.3 answers from the same numbers).
// ---------------------------------------------------------------------------
export const DISTRIBUTIONS: Record<string, { label: string; counts: number[] | null }> = Object.fromEntries(
  Object.entries(charts).filter(([k]) => !k.startsWith('_')) as [string, { label: string; counts: number[] }][]
);

const SOCIETIES_AB: Option[] = [
  { value: 'A', label: 'Society A' },
  { value: 'B', label: 'Society B' },
];
const SOCIETIES_ABC: Option[] = [...SOCIETIES_AB, { value: 'C', label: 'Society C' }];
// Post-test chart questions: two societies, like the baseline, so guessing has
// the same 50% chance before and after.
const SOCIETIES_12: Option[] = [
  { value: '1', label: 'Society 1' },
  { value: '2', label: 'Society 2' },
];

// ---------------------------------------------------------------------------
// Experience questionnaire (validated scales; see the "Experience
// questionnaire" doc). Row ids name the subscale so the export can score them
// (study-kit/scales.mjs). Keep each scale's own response format.
// ---------------------------------------------------------------------------
const nums = (labels: string[], first = 1): Option[] => labels.map((label, i) => ({ value: String(first + i), label }));
/** UES-SF: 1–5 agreement. */
const AGREE5_UES = nums(['Strongly disagree', 'Disagree', 'Neither agree nor disagree', 'Agree', 'Strongly agree']);
/** IMI: 1–7, not at all true – very true. */
const TRUE7 = nums(['1 – Not at all true', '2', '3', '4 – Somewhat true', '5', '6', '7 – Very true']);
/** miniPXI: −3 to +3 (stored as -3…3), with the PXI's own labels. */
const PXI7 = nums(['Strongly disagree', 'Disagree', 'Slightly disagree', 'Neither agree nor disagree', 'Slightly agree', 'Agree', 'Strongly agree'], -3);
/** Self-rated understanding and views: 1–7 agreement (q-0.9; was 1–5 "how well"). */
const AGREE7 = nums(['1 – Strongly disagree', '2', '3', '4 – Neither agree nor disagree', '5', '6', '7 – Strongly agree']);

/** Text that names the activity: "the game" / "the guide". */
const arm = (game: string, wiki: string) => ({ game, wiki });

/** Part D: one item per learning objective, asked BEFORE the questions it refers to, in both the
 * pre-test and the post-test (same id in both), so felt and actual understanding can be compared
 * per LO. q-0.9: new id `conf7` (7-point agreement; q-0.5–0.8 used `conf`, 1–5). */
const CONFIDENCE_PAGE: Page = {
  id: 'confidence',
  title: 'How well could you explain this?',
  content: [
    {
      id: 'conf7',
      type: 'grid',
      layout: 'matrix',
      prompt: 'How much do you agree with each statement right now?',
      help: 'There are no right or wrong answers.',
      options: AGREE7,
      rows: [
        { value: 'lo1', label: 'I could read a chart of a society’s life satisfaction and say which society has the higher average, the higher floor, or more inequality.' },
        { value: 'lo2', label: 'I could explain the difference between prioritising everyone’s average life satisfaction and prioritising the life satisfaction of the worst-off person.' },
        { value: 'lo3', label: 'I could explain what a utility value for life satisfaction is and where it comes from.' },
        { value: 'lo4', label: 'I could explain why people value a change in life satisfaction differently when deciding for themselves than when deciding for others.' },
      ],
    },
  ],
};

/** Parts A–C: asked AFTER the knowledge and views questions (q-0.9), so
 * tiredness or annoyance with the test can't affect the learning scores. */
const EXPERIENCE_PAGES: Page[] = [
  {
    // Part A – User Engagement Scale short form (O'Brien, Cairns & Hall 2018). fa = focused
    // attention, pu = perceived usability (reverse-scored), ae = aesthetic appeal, rw = reward.
    id: 'engagement',
    title: 'Your experience',
    content: [
      {
        id: 'ues',
        type: 'grid',
        layout: 'matrix',
        shuffleRows: true,
        prompt: arm('Thinking about the game you just played, how much do you agree with each statement?', 'Thinking about the guide you just read, how much do you agree with each statement?'),
        options: AGREE5_UES,
        rows: [
          { value: 'fa1', label: 'I lost myself in this experience.' },
          { value: 'fa2', label: arm('The time I spent using the game just slipped away.', 'The time I spent using the guide just slipped away.') },
          { value: 'fa3', label: 'I was absorbed in this experience.' },
          { value: 'pu1', label: arm('I felt frustrated while using the game.', 'I felt frustrated while using the guide.') },
          { value: 'pu2', label: arm('I found the game confusing to use.', 'I found the guide confusing to use.') },
          { value: 'pu3', label: arm('Using the game was taxing.', 'Using the guide was taxing.') },
          { value: 'ae1', label: arm('The game was attractive.', 'The guide was attractive.') },
          { value: 'ae2', label: arm('The game was aesthetically appealing.', 'The guide was aesthetically appealing.') },
          { value: 'ae3', label: arm('The game appealed to my visual senses.', 'The guide appealed to my visual senses.') },
          { value: 'rw1', label: arm('Using the game was worthwhile.', 'Using the guide was worthwhile.') },
          { value: 'rw2', label: 'My experience was rewarding.' },
          { value: 'rw3', label: 'I felt interested in this experience.' },
        ],
      },
    ],
  },
  {
    // Part B – Intrinsic Motivation Inventory (q-0.91): interest/enjoyment (ie) plus the two
    // self-determination-theory needs, perceived competence (pc) and perceived choice (ch), so the
    // chain game → need satisfaction → interest → learning can be tested (RQ2b). Both arms.
    // pc: the q-0.8 items (competence with the IDEAS, not at winning, so both arms mean the same).
    // ch: adapted to autonomy WITHIN the activity – the IMI's own items ("I had some choice about
    // doing this activity") would measure choosing to take part, and every participant was assigned.
    // ie3, pc3, ch3 reversed. value/usefulness (vu) stays dropped.
    // (miniPXI, game arm only, dropped in q-0.91: it can't compare the arms.)
    // Part C – Paas (1992) mental effort.
    id: 'motivation',
    title: 'Your experience',
    content: [
      {
        id: 'imi',
        type: 'grid',
        layout: 'matrix',
        shuffleRows: true,
        prompt: arm('How true is each statement for you, thinking about the game?', 'How true is each statement for you, thinking about the guide?'),
        options: TRUE7,
        rows: [
          { value: 'ie1', label: arm('I enjoyed playing the game very much.', 'I enjoyed reading the guide very much.') },
          { value: 'ie2', label: arm('Playing the game was fun to do.', 'Reading the guide was fun to do.') },
          { value: 'ie3', label: arm('I thought the game was boring.', 'I thought the guide was boring.') },
          { value: 'ie4', label: arm('I would describe the game as very interesting.', 'I would describe the guide as very interesting.') },
          { value: 'pc1', label: arm('After working through the game for a while, I felt pretty competent with its ideas.', 'After working through the guide for a while, I felt pretty competent with its ideas.') },
          { value: 'pc2', label: arm('I am satisfied with how well I understood the ideas in the game.', 'I am satisfied with how well I understood the ideas in the guide.') },
          { value: 'pc3', label: arm('I couldn’t follow the ideas in the game very well.', 'I couldn’t follow the ideas in the guide very well.') },
          { value: 'ch1', label: arm('I felt free to play the game in my own way.', 'I felt free to read the guide in my own way.') },
          { value: 'ch2', label: arm('I felt like I was doing what I wanted to do while I was playing the game.', 'I felt like I was doing what I wanted to do while I was reading the guide.') },
          { value: 'ch3', label: arm('I felt I had to do things the way the game wanted.', 'I felt I had to do things the way the guide wanted.') },
        ],
      },
      {
        id: 'effort',
        type: 'scale',
        min: 1,
        max: 9,
        lowLabel: 'Very, very low mental effort',
        highLabel: 'Very, very high mental effort',
        prompt: arm('How much mental effort did you invest in the game?', 'How much mental effort did you invest in the guide?'),
      },
    ],
  },
];

// ============================================================================
// BASELINE (pre-test)
// ============================================================================
export const PRETEST: Page[] = [
  {
    id: 'about_you',
    title: 'About you',
    intro:
      'We collect anonymous background information to help us understand our participants. Every question on this page is optional – choose “Prefer not to say” for any you would rather not answer.',
    content: [
      { id: 'age', type: 'number', prompt: 'What is your age?', min: 18, max: 120, integer: true, suffix: 'years', alternatives: [PREFER_NOT] },
      {
        id: 'gender',
        type: 'single',
        prompt: 'You identify as…',
        options: [
          { value: 'female', label: 'Female' },
          { value: 'male', label: 'Male' },
          { value: 'other', label: 'Other' },
          PREFER_NOT,
        ],
      },
      {
        id: 'employment',
        type: 'single',
        prompt: 'What is your employment status?',
        options: [
          { value: 'employed_full', label: 'Employed full time' },
          { value: 'employed_part', label: 'Employed part time' },
          { value: 'self_employed', label: 'Self employed' },
          { value: 'unemployed', label: 'Unemployed, looking for work' },
          { value: 'not_working_health', label: 'Not working because of poor health' },
          { value: 'house_person', label: 'Full-time house-person' },
          { value: 'student', label: 'Full time student' },
          { value: 'retired', label: 'Retired' },
          { value: 'other', label: 'Other' },
          PREFER_NOT,
        ],
      },
      {
        // PROPOSED bands – check with supervisor.
        id: 'income',
        type: 'single',
        prompt: 'What is your total household income per year, before tax?',
        options: [
          { value: 'lt20', label: 'Under £20,000' },
          { value: '20_40', label: '£20,000 – £39,999' },
          { value: '40_60', label: '£40,000 – £59,999' },
          { value: '60_80', label: '£60,000 – £79,999' },
          { value: '80_100', label: '£80,000 – £99,999' },
          { value: 'ge100', label: '£100,000 or more' },
          PREFER_NOT,
        ],
      },
      {
        id: 'politics',
        type: 'single',
        prompt: 'Regarding politics, do you consider yourself more left leaning or right leaning?',
        options: [
          { value: 'left', label: 'Left leaning' },
          { value: 'neither', label: 'Neither left nor right' },
          { value: 'right', label: 'Right leaning' },
          PREFER_NOT,
        ],
      },
    ],
  },
  {
    id: 'life_satisfaction',
    title: 'Your life satisfaction',
    content: [
      {
        id: 'ls',
        type: 'scale',
        prompt: 'Overall, how satisfied are you with your life nowadays?',
        min: 0,
        max: 10,
        lowLabel: 'Not at all satisfied',
        highLabel: 'Completely satisfied',
        // Required from q-0.93 (supervisor, 8 Dec): the game places the player on its
        // chart with this answer. The information sheet says so.
      },
    ],
  },
  {
    id: 'background',
    title: 'Your background',
    content: [
      {
        id: 'prior_study',
        type: 'single',
        prompt: 'Have you studied economics, philosophy or politics, formally or informally?',
        help: 'Choose the highest level.',
        options: [
          { value: 'no', label: 'No' },
          { value: 'informal', label: 'Informally (e.g. books, podcasts, online courses)' },
          { value: 'school', label: 'Yes – school or equivalent level (e.g. GCSE, A level)' },
          { value: 'ug', label: 'Yes – undergraduate or equivalent level' },
          { value: 'pg', label: 'Yes – postgraduate or equivalent level' },
        ],
      },
      {
        id: 'interest',
        type: 'scale',
        prompt: 'How interested are you in economics, politics or public policy?',
        min: 1,
        max: 5,
        lowLabel: 'Not at all',
        highLabel: 'Very',
      },
    ],
  },
  CONFIDENCE_PAGE,
  {
    id: 'numeracy',
    title: 'Numbers',
    intro:
      // q-0.95: "in your head" added with the Berlin Numeracy Test items below
      'The following questions are intended to test your mathematical knowledge. They are not an attention check and there is no penalty for giving the wrong answer or clicking “I don’t know.” Please work them out in your head, based on the knowledge you have – do not use a calculator, pen and paper, or look up answers online or elsewhere.',
    content: [
      {
        id: 'n1',
        type: 'single',
        prompt: 'Which of these is the most likely to happen?',
        options: [...opts('A 1 in 100 chance', 'A 1 in 1,000 chance', 'A 1 in 10 chance'), DONT_KNOW],
      },
      {
        id: 'n2',
        type: 'number',
        prompt: 'If something has a 1 in 1,000 chance of happening, how many times would you expect it to happen in 10,000 tries?',
        min: 0,
        suffix: 'times',
        alternatives: [DONT_KNOW],
      },
      {
        id: 'n3',
        type: 'number',
        prompt:
          'A game costs £1 to play. Each time, there is a 10% chance of winning £5 and a 90% chance of winning nothing. If you played 100 times, how much would you expect to win in total? (Ignore the £100 it cost to play.)',
        min: 0,
        prefix: '£',
        alternatives: [DONT_KNOW],
      },
      // q-0.95: the four-item Berlin Numeracy Test (Cokely et al., 2012, Judgment and Decision
      // Making 7(1), 25–47; open access, CC BY), word for word and in its paper order. The three
      // items above hit the ceiling in the pilot (4 of 5 scored 3/3); these spread out stronger
      // participants. Scored as their own section (pre_bnt, 0–4) beside pre_numeracy (0–3).
      {
        id: 'bnt1',
        type: 'number',
        prompt:
          'Out of 1,000 people in a small town 500 are members of a choir. Out of these 500 members in the choir 100 are men. Out of the 500 inhabitants that are not in the choir 300 are men. What is the probability that a randomly drawn man is a member of the choir? Please indicate the probability in percent.',
        min: 0,
        max: 100,
        suffix: '%',
        alternatives: [DONT_KNOW],
      },
      {
        id: 'bnt2a',
        type: 'number',
        prompt: 'Imagine we are throwing a five-sided die 50 times. On average, out of these 50 throws how many times would this five-sided die show an odd number (1, 3 or 5)?',
        min: 0,
        max: 50,
        suffix: 'out of 50 throws',
        alternatives: [DONT_KNOW],
      },
      {
        id: 'bnt2b',
        type: 'number',
        prompt:
          'Imagine we are throwing a loaded die (6 sides). The probability that the die shows a 6 is twice as high as the probability of each of the other numbers. On average, out of these 70 throws how many times would the die show the number 6?',
        min: 0,
        max: 70,
        suffix: 'out of 70 throws',
        alternatives: [DONT_KNOW],
      },
      {
        id: 'bnt3',
        type: 'number',
        prompt:
          'In a forest 20% of mushrooms are red, 50% brown and 30% white. A red mushroom is poisonous with a probability of 20%. A mushroom that is not red is poisonous with a probability of 5%. What is the probability that a poisonous mushroom in the forest is red?',
        min: 0,
        max: 100,
        suffix: '%',
        alternatives: [DONT_KNOW],
      },
    ],
  },
  {
    id: 'charts_pre',
    title: 'Reading charts',
    // q-0.94: repeats the numeracy page's reminder (supervisor, 15 Dec)
    intro: 'Each chart shows how many people in a society have each life satisfaction score, from 0 to 10. As before, there is no penalty for a wrong answer or for choosing “I don’t know”.',
    content: [
      { type: 'charts', charts: ['pre_A', 'pre_B'] },
      { id: 'lo1_1', type: 'single', prompt: 'Which society has the higher average (mean) life satisfaction?', help: 'There’s no need to calculate it: a good estimate from the charts is enough.', options: SOCIETIES_AB },
      { id: 'lo1_2', type: 'single', prompt: 'Which society has the higher floor? (The floor is the lowest score that anyone in the society has.)', options: SOCIETIES_AB },
      { id: 'lo1_3', type: 'single', prompt: 'In which society are people’s life satisfaction scores more spread out, from lowest to highest (more inequality)?', options: SOCIETIES_AB },
    ],
  },
  {
    id: 'intuitions',
    title: 'Your intuitions',
    intro: 'There are no right or wrong answers here – we are interested in what you think.',
    content: [
      {
        id: 'bi1',
        type: 'single',
        prompt: 'Two people each gain 1 point of life satisfaction. Person A goes from 2 to 3; Person B goes from 8 to 9. Which gain should a government count for more?',
        // Values kept from q-0.8: a = the low starter's gain counts more, b = the same, c = less, d = not sure.
        options: [
          { value: 'a', label: 'Person A’s (starting at 2)' },
          { value: 'c', label: 'Person B’s (starting at 8)' },
          { value: 'b', label: 'Both the same' },
          { value: 'd', label: 'Not sure' },
        ],
      },
      {
        id: 'bi2_self',
        type: 'single',
        prompt: 'If you’d be placed at random in one of these societies, which would you choose to live in?',
        options: [
          // q-0.94: says the scores are life satisfaction
          { value: 'X', label: 'Society X: all 10 people have a life satisfaction of 6/10' },
          { value: 'Y', label: 'Society Y: 9 people have a life satisfaction of 8/10 and 1 person has 2/10' },
        ],
      },
      {
        id: 'bi2_others',
        type: 'single',
        prompt: 'If you were in charge and wouldn’t live there yourself, which society would you create for everyone else?',
        options: [
          { value: 'X', label: 'Society X: all 10 people have a life satisfaction of 6/10' },
          { value: 'Y', label: 'Society Y: 9 people have a life satisfaction of 8/10 and 1 person has 2/10' },
        ],
      },
    ],
  },
  {
    // Both groups (q-0.9), so gaming habits can be used as a covariate / moderator.
    id: 'gaming',
    title: 'Video games',
    content: [
      {
        id: 'gaming_frequency',
        type: 'single',
        prompt: 'How often do you play video games (including games on a phone or tablet)?',
        options: [
          { value: 'never', label: 'Never' },
          { value: 'rarely', label: 'Rarely' },
          { value: 'monthly', label: 'Monthly' },
          { value: 'weekly', label: 'Weekly' },
          { value: 'daily', label: 'Daily' },
        ],
      },
      {
        id: 'gaming_types',
        type: 'multi',
        prompt: 'What types of games do you play?',
        options: [
          { value: 'puzzle', label: 'Puzzle' },
          { value: 'strategy', label: 'Strategy' },
          { value: 'simulation', label: 'Simulation / management' },
          { value: 'rpg', label: 'Role-playing' },
          { value: 'action', label: 'Action / adventure' },
          { value: 'shooter', label: 'Shooter' },
          { value: 'sports', label: 'Sports / racing' },
          { value: 'casual', label: 'Casual / mobile' },
          { value: 'party', label: 'Party / social' },
          { value: 'other', label: 'Other (please say below)' },
          { value: 'none', label: 'I don’t play video games' },
        ],
      },
      {
        id: 'gaming_types_other',
        type: 'text',
        required: false,
        unnumbered: true,
        maxLength: 100,
        prompt: 'Other types of game (if any):',
      },
    ],
  },
];

// ============================================================================
// POST-TEST
// ============================================================================
export const POSTTEST: Page[] = [
  // q-0.9 order: confidence → learning → views → experience → comments.
  CONFIDENCE_PAGE,
  {
    id: 'charts_post',
    title: 'Reading charts',
    intro: 'Each chart shows how many people in a society have each life satisfaction score, from 0 to 10.',
    content: [
      { type: 'charts', charts: ['post_1', 'post_2'] },
      { id: 'lo1_1', type: 'single', prompt: 'Which society has the higher average (mean) life satisfaction?', help: 'There’s no need to calculate it: a good estimate from the charts is enough.', options: SOCIETIES_12 },
      { id: 'lo1_2', type: 'single', prompt: 'Which society has the higher floor? (The floor is the lowest score that anyone in the society has.)', options: SOCIETIES_12 },
      { id: 'lo1_3', type: 'single', prompt: 'In which society are people’s life satisfaction scores more spread out, from lowest to highest (more inequality)?', options: SOCIETIES_12 },
    ],
  },
  {
    // LO2. Learning items name each measure by its full name and acronym only: descriptions
    // ("prioritising the worst-off") would give the answers away.
    id: 'approaches',
    title: 'Average and worst-off',
    content: [
      {
        id: 'lo2_nals',
        type: 'single',
        prompt: `Which statement best describes **${N.nals}**?`,
        options: opts(
          'It judges a society by how its worst-off person is doing',
          'It adds up everyone’s life satisfaction, so a 1-point gain counts the same whoever gets it',
          'It aims to make everyone’s life satisfaction as equal as possible'
        ),
      },
      {
        id: 'lo2_mwb',
        type: 'single',
        prompt: `Which statement best describes **${N.mwb}**?`,
        options: opts(
          'It adds up everyone’s life satisfaction, so a 1-point gain counts the same whoever gets it',
          'It gives a gain more weight the lower the person starts',
          'It judges a society by how its worst-off person is doing, so gains for everyone else don’t count'
        ),
      },
      { type: 'charts', charts: ['lo2_A', 'lo2_B', 'lo2_C'] },
      {
        id: 'lo2_3',
        type: 'grid',
        prompt: 'Which of these 3 societies would each measure rate as the best?',
        rows: [
          { value: 'benthamite', label: N.nals },
          { value: 'rawlsian', label: N.mwb },
        ],
        options: SOCIETIES_ABC,
      },
      {
        id: 'lo2_4',
        type: 'grid',
        // q-0.93: "Before the policy, nobody scored lower than 3" (was "That person was
        // already the worst-off", which left room for someone else already at 2).
        // q-0.95: says the scores are life satisfaction
        prompt: 'A policy moves most people’s life satisfaction from 7 to 9, but moves one person’s from 3 to 2. Before the policy, nobody had a life satisfaction lower than 3. What would each measure say about this policy?',
        rows: [
          { value: 'nals', label: N.nals },
          { value: 'mwb', label: N.mwb },
        ],
        options: [
          { value: 'better', label: 'Better' },
          { value: 'worse', label: 'Worse' },
          { value: 'same', label: 'No change' },
        ],
      },
    ],
  },
  {
    id: 'utility',
    title: 'Utility',
    content: [
      {
        id: 'lo3_def',
        type: 'single',
        prompt: 'In this study, what does **utility** mean?',
        options: opts(
          // q-0.93: paraphrases the taught definition instead of repeating it. Answer still a.
          'The value of a gain in life satisfaction, which can be bigger or smaller depending on how high the person’s score already is',
          'How happy someone says they feel today',
          'A society’s total life satisfaction'
        ),
      },
      {
        type: 'info',
        // q-0.93: two dummy methods (V, W), so the last row can't be answered by elimination.
        // X, Y and Z keep their meanings, so the key's letters are unchanged.
        text: 'Five methods for deciding how much it is worth raising one person’s life satisfaction by 1 point:\n- **Method V:** worth more the higher the person starts.\n- **Method W:** only worth anything if it lifts the person above 5.\n- **Method X:** worth more the lower the person starts.\n- **Method Y:** worth the same, wherever the person starts.\n- **Method Z:** only worth anything if the person is the worst-off.\n\nA method may be used more than once, or not at all.',
      },
      {
        // New id (q-0.9): the methods are in a different order from q-0.8's lo3_2 "systems".
        id: 'lo3_methods',
        type: 'grid',
        prompt: 'Which method does each measure use?',
        rows: [
          { value: 'benthamite', label: N.nals },
          { value: 'rawlsian', label: N.mwb },
          // q-0.93: one middle measure only (was both, as 'between').
          { value: 'nfi', label: N.nfi },
        ],
        options: [
          { value: 'V', label: 'Method V' },
          { value: 'W', label: 'Method W' },
          { value: 'X', label: 'Method X' },
          { value: 'Y', label: 'Method Y' },
          { value: 'Z', label: 'Method Z' },
        ],
      },
      {
        // Option values kept from q-0.8 (b = gambles, c = "how many people") so answers compare
        // across versions; c is kept on purpose (4 of 5 pilots chose it).
        id: 'lo3_3',
        type: 'single',
        prompt: { game: 'In the game, how were the utility values worked out?', wiki: 'In the guide, how were the utility values worked out?' },
        options: [
          { value: 'a', label: 'From national economic figures, such as GDP' },
          { value: 'b', label: 'From the choices people made between hypothetical gambles' },
          { value: 'c', label: 'From how many people are at each life satisfaction level' },
        ],
      },
      {
        id: 'lo3_4',
        type: 'single',
        // q-0.93: a comparison within one person's own life (was "how much is each extra
        // point worth", which could be read as utility or as its slope). The numbers are
        // deliberately not the 2→3 / 8→9 pair both arms use as their example.
        // q-0.95: the two rises in bold and named in the options, so "the rise" isn't missed. Letters unchanged (a = less).
        prompt: 'For most people, how does **a rise from 7 to 8** in their own life satisfaction compare with **a rise from 3 to 4**?',
        options: opts('The rise from 7 to 8 is worth less to them', 'The rise from 7 to 8 is worth the same to them', 'The rise from 7 to 8 is worth more to them'),
      },
    ],
  },
  {
    id: 'personal_social',
    title: 'Personal and social',
    content: [
      {
        id: 'lo4_src',
        type: 'grid',
        prompt: 'Where do the values for each measure come from?',
        rows: [
          { value: 'personal', label: N.nps },
          { value: 'social', label: N.nfi },
        ],
        options: [
          { value: 'own', label: 'Choices people make about risks in their own life' },
          { value: 'others', label: 'Choices people make for a society, not knowing where they’d fall within it' },
          { value: 'count', label: 'How many people are at each life satisfaction level' },
        ],
      },
      {
        id: 'lo4_caution',
        type: 'single',
        prompt: 'When deciding for others, most people are…',
        // q-0.93: asks about willingness to take a risk, so the right answer isn't the
        // taught sentence word for word ("more cautious"). Answer still c.
        options: opts(
          'More willing to take a risk than when choosing for themselves',
          'About as willing to take a risk as when choosing for themselves',
          'Less willing to take a risk than when choosing for themselves'
        ),
      },
      {
        id: 'lo4_tradeoff',
        type: 'single',
        // q-0.93: a situation, with the measures described by where their values come from
        // (the names "Light" / "Intermediate" gave the answer away). Answer still b.
        prompt: 'A policy gives a big rise to many people in the middle, but drops one person who was already low even lower. Which measure is more likely to rate it as an improvement?',
        options: opts(
          'The measure built from choices people make for others',
          'The measure built from the risks people take in their own lives',
          'Both are equally likely'
        ),
      },
      {
        id: 'lo4_why',
        type: 'single',
        prompt: `Why can ${N.nps} and ${N.nfi} prefer different policies?`,
        options: opts(
          // q-0.93: the right answer paraphrases the taught sentence; harder wrong answers. Answer still c.
          `Because ${N.nfi} only counts people below the average`,
          'Because the two measures start from different life satisfaction data',
          `Because people accept less risk of a fall when choosing for others, so the values behind ${N.nfi} count very low scores for more`
        ),
      },
    ],
  },
  {
    // Views (not scored). Descriptions ARE used here, unlike the learning items.
    id: 'your_views',
    title: 'Your views',
    intro: 'There are no right or wrong answers here – we are interested in what you think.',
    content: [
      {
        id: 'om1',
        type: 'single',
        // q-0.94: "If you had to choose one of these" (supervisor, 15 Dec)
        prompt: 'If you had to choose one of these, which measure do you think government should use to judge policies?',
        options: [
          // q-0.93: in scale order, with Maximise and Full Safety Net as their own options
          // (new values 'max' and 'full'; 'd' now means only "another point"). a, b, c, e unchanged.
          { value: 'max', label: `${N.nals}: every point counts the same, whoever gets it` },
          { value: 'a', label: `${N.nps}: some extra weight on the worse-off, based on the risks people would take in their own lives` },
          { value: 'c', label: `Something in between ${N.nps} and ${N.nfi}` },
          { value: 'b', label: `${N.nfi}: more weight on the worse-off, based on the choices people make when deciding for others` },
          { value: 'full', label: `${N.mwb}: only the worst-off person counts` },
          { value: 'd', label: 'Another point on the scale' },
          { value: 'e', label: 'Not sure' },
        ],
      },
      {
        id: 'om1_explain',
        type: 'text',
        multiline: true,
        prompt: 'Why did you choose this?',
        // q-0.94: no example reasons, so the help doesn't suggest what a good reason is
        help: 'Please say what matters most to you, in your own words.',
      },
      {
        id: 'om_agree',
        type: 'grid',
        layout: 'matrix',
        prompt: 'How much do you agree with each statement?',
        options: AGREE7,
        rows: [
          { value: 'bottom', label: 'Government should give much more weight to lifting people out of low life satisfaction than to raising people who are already doing well.' },
          { value: 'fair', label: 'Judging policies by how much people value changes in life satisfaction is a fair way for a government to decide.' },
          { value: 'total', label: 'Government should aim for the highest total life satisfaction, regardless of how it is distributed.' },
        ],
      },
      {
        // q-0.94: was one open question ("What, if anything, concerns you…"). Now Yes/No,
        // then a free-text follow-up, so having a concern is as easy to say as not.
        id: 'om_concern_any',
        type: 'single',
        prompt: 'Does anything concern you about a government making choices in this way?',
        options: [
          { value: 'yes', label: 'Yes' },
          { value: 'no', label: 'No' },
          { value: 'not_sure', label: 'Not sure' },
        ],
      },
      {
        id: 'om_concern_text',
        type: 'text',
        multiline: true,
        required: false,
        unnumbered: true,
        showIf: { id: 'om_concern_any', value: 'yes' },
        prompt: 'Describe what concerns you.',
      },
      {
        id: 'om2',
        type: 'single',
        prompt: 'Are there any policy areas where decisions shouldn’t be based on how they change people’s life satisfaction?',
        options: [
          { value: 'yes', label: 'Yes' },
          { value: 'no', label: 'No' },
          { value: 'not_sure', label: 'Not sure' },
        ],
      },
      {
        id: 'om2_explain',
        type: 'text',
        multiline: true,
        required: false,
        // q-0.94: only after "Yes", so the examples don't suggest an answer to om2
        unnumbered: true,
        showIf: { id: 'om2', value: 'yes' },
        prompt: 'Which, and why?',
        help: 'Examples: NHS funding, education, civil rights, national defence spending, welfare and public health spending, environmental policy.',
      },
    ],
  },
  // Experience last; its game-only page (miniPXI) comes at the very end, so shared
  // questions keep the same numbers in both arms.
  ...EXPERIENCE_PAGES,
  {
    id: 'comments',
    title: 'Your comments',
    content: [
      {
        id: 'final_comments',
        type: 'text',
        unnumbered: true,
        multiline: true,
        required: false,
        prompt: 'If you have any final comments or feedback on the study, please use the space below (optional).',
      },
    ],
  },
];

/** The pages this participant sees, with arm-only items removed and question
 * numbers (Q1, Q2…) added. Numbers run through the whole phase; because
 * arm-only items come last, shared questions get the same number in both arms. */
export function pagesFor(phase: Phase, condition: Condition): (Page & { content: (Item & { num?: number } | Block)[] })[] {
  const pages = phase === 'pre' ? PRETEST : POSTTEST;
  let n = 0;
  return pages
    .filter((p) => !p.onlyFor || p.onlyFor === condition)
    .map((p) => ({
      ...p,
      content: p.content
        .filter((c) => !('onlyFor' in c) || !c.onlyFor || c.onlyFor === condition)
        .map((c) => ('id' in c && !c.unnumbered ? { ...c, num: ++n } : c)),
    }));
}

/** Resolve arm-specific text. */
export function armText(text: ArmText, condition: Condition): string {
  return typeof text === 'string' ? text : text[condition];
}