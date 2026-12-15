// Study-wide settings shared by the game and the wiki.

/** The single study worker (see /study-worker). For local testing against
 * `wrangler dev`, set NEXT_PUBLIC_STUDY_WORKER_URL=http://localhost:8787. */
export const WORKER_URL = process.env.NEXT_PUBLIC_STUDY_WORKER_URL || 'https://study-worker.franklinh.workers.dev';

/* Prolific completion codes are NOT kept here: anything in the apps can be read
 * from the page source. They are worker secrets, and the apps link to the
 * worker's /complete, which checks the study is really finished first
 * (session.ts prolificLink; study-worker handleComplete). */

/** The research behind the numbers, linked from the final thank-you screen (supervisor, 15 Dec). */
export const RESEARCH_LINK = {
  title: 'Most people would sacrifice some life satisfaction in exchange for a more equal society',
  url: 'https://theconversation.com/most-people-would-sacrifice-some-life-satisfaction-in-exchange-for-a-more-equal-society-286696',
};

/** Minimum times on key screens, so nobody (or nothing) can click straight
 * through. Only visible time counts (a hidden tab doesn't). Off in test mode.
 * Read speeds are a fast skim, so careful readers never wait. */
export const MIN_TIMES = {
  /** Questionnaire page: per question, with a floor and a cap (ms). */
  questionnairePerItemMs: 3000,
  questionnaireMinMs: 4000,
  questionnaireMaxMs: 40000,
  /** Reading speed for text screens (words per minute) and the limits (ms). */
  skimWpm: 600,
  /** Wiki page, before "Mark as Complete". */
  wikiMinMs: 20000,
  wikiMaxMs: 180000,
  /** Game: the memo, each utility slide, each reveal slide, each final-report page. */
  memoMinMs: 6000,
  slideMs: 6000,
  revealSlideMs: 5000,
  finalPageMs: 5000,
  /** Game: a bill open before it can be signed; press answers after skipping the
   * question's typing; the paper's analysis page; each gamble step. */
  billSignMs: 3000,
  pressAnswerMs: 2000,
  paperAnalysisMs: 5000,
  gambleStepMs: 1500,
};

/** Minimum time for a text of `words` words at skim speed, within [minMs, maxMs]. */
export function readMs(words: number, minMs: number, maxMs = Infinity): number {
  return Math.min(maxMs, Math.max(minMs, Math.round((words / MIN_TIMES.skimWpm) * 60_000)));
}

/** Minimum screen size, matching the information sheet (1024 x 600). */
export const MIN_SCREEN = { width: 1024, height: 600 };

/** Shown on the thank-you screen. Keep in line with the information sheet. */
export const CONTACT = { name: 'Harry Franklin', email: 'FranklinH@cardiff.ac.uk', withdrawalDays: 14 };
