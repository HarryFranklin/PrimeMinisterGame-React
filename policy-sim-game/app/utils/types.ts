import type { TermPoints } from './points';
export enum AxisVariable {
  LifeSatisfaction,
  PersonalUtility,
  SocietalFairness,
}

export interface TurnLedger {
  turn: number;
  policyId: string | null;
  policyName: string | null;
  ls: number;
  personalUtility: number;
  societalUtility: number;
}

export interface CycleLedger {
  cycle: ElectionCycle;
  turns: TurnLedger[];
}

export interface Respondent {
  id: number;
  name: string;
  personalUtilities: number[];
  societalUtilities: number[];
  currentLS: number;
  historicalLedger: CycleLedger[];
}

export interface PolicyRule {
  note: string;
  minLS?: number;
  maxLS?: number;
  affectEveryone: boolean;
  proportion: number;
  impact: number;
}

export interface Policy {
  id: string;
  policyName: string;
  description: string;
  /** Two short sentences: what the bill does, then who gains and who pays (enacted bills, press questions). */
  summary?: string;
  specificRules: PolicyRule[];
}

export enum ElectionCycle {
  Benthamite,
  Rawlsian,
  SocietalUtility,
  PersonalUtility
}

export interface TurnHistory {
  turn: number;
  enactedPolicyId: string | null;
  enactedPolicyName: string | null;
  lsAverage: number;
  /** The cycle's ACTUAL governing metric score at this point (Benthamite
   * average, Rawlsian floor, Societal/Personal utility - whichever the
   * player is being judged on this term). Kept separate from lsAverage
   * because outside the Benthamite cycle they're not the same number, and
   * anything grading "which policy had the biggest impact" needs to use
   * this, not the raw average, or it's silently grading against the wrong
   * framework. Optional for backwards compatibility with old saves. */
  metricScore?: number;
}

// Stores the complete outcome of a specific cycle
export interface CompletedRun {
  cycle: ElectionCycle;
  finalPopulation: Respondent[];
  finalScore: number;
  targetScore: number;
  approvalRating: number;
  enactedLegislation: TurnHistory[];
  /** Term points for this run (utils/points.ts). Missing in saves from before points existed. */
  points?: TermPoints;
  /** Which attempt this run was (1, or 2 after a retry). */
  attempt?: number;
  /** Attempts played at this term in all. */
  attempts?: number;
}

export enum GamePhase {
  Setup = 'setup',
  /** Start menu (Prime Minister Game): after loading, before the welcome briefing. */
  Title = 'title',
  /** "Game complete!" end screen, after the final debrief, before the final questions. */
  GameComplete = 'gameComplete',
  LifeSatisfaction = 'lifeSatisfaction',
  Intro = 'intro',
  LevelSelect = 'levelSelect',
  Briefing = 'briefing',
  Playing = 'playing',
  Election = 'election',
  Debrief = 'debrief',
  UtilityIntervention = 'utilityIntervention',
  UtilityElicitation = 'utilityElicitation',
  AcademicDebrief = 'academicDebrief'
}