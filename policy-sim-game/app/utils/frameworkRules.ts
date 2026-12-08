/** Turns (days) per term: one bill signed per turn. Every engine, the difficulty simulation and
 * the HUD read this, so change it here only. (4 from the main-study build; the pilots used 5.) */
export const TURNS_PER_CYCLE = 4;

import { ElectionCycle, AxisVariable } from "./types";
import { CYCLE_COLORS } from "./uiHelpers";
import { MEASURES, SCALE_COPY, WORTH_RATIO } from "@study";

export interface FrameworkRule {
  frameworkTitle: string;
  graphTitle: string;
  targetMetricName: string;
  targetMetricAbbreviation: string;
  targetMetricDescription: string;
  targetDirection?: 'maximize' | 'minimize';
  plotType: '1D' | '2D';
  yAxisType: AxisVariable;
  graphColor: string;
  winThresholdScalar: number; 
  briefingText: string;
}

export const FRAMEWORK_RULES: Record<ElectionCycle, FrameworkRule> = {
  [ElectionCycle.Benthamite]: {
    frameworkTitle: MEASURES.nals.abbr,
    graphTitle: "Life Satisfaction Distribution",
    targetMetricName: MEASURES.nals.name,
    targetMetricAbbreviation: MEASURES.nals.abbr,
    targetMetricDescription: "The average Life Satisfaction of all citizens.",
    targetDirection: 'maximize',
    plotType: '1D',
    yAxisType: AxisVariable.LifeSatisfaction,
    graphColor: CYCLE_COLORS[ElectionCycle.Benthamite],
    winThresholdScalar: 0.905,
    // No scale here: it first appears in Level 3 (supervisor, 8 Dec).
    briefingText: "Your goal is to increase the total amount of happiness in the country. You must enact policies that raise the national average, even if it leaves a minority of people behind.\n\nMaximise: every point of life satisfaction counts the same, whoever gains it.",
  },
  [ElectionCycle.Rawlsian]: {
    frameworkTitle: MEASURES.mwb.abbr,
    graphTitle: "Life Satisfaction Distribution",
    targetMetricName: MEASURES.mwb.name,
    targetMetricAbbreviation: MEASURES.mwb.abbr,
    targetMetricDescription: "Calculated by identifying the single lowest life satisfaction score currently held by any citizen.",
    targetDirection: 'maximize',
    plotType: '1D',
    yAxisType: AxisVariable.LifeSatisfaction,
    graphColor: CYCLE_COLORS[ElectionCycle.Rawlsian],
    winThresholdScalar: 0.625,
    briefingText: `Your goal is to protect the most vulnerable people in society. You must enact policies that improve the lives of the absolute worst-off, even if it brings down the national average.\n\n${MEASURES.mwb.name}: only the lowest score counts. Gains for anyone else, however large, don't change it.`,
  },
  [ElectionCycle.PersonalUtility]: {
    frameworkTitle: MEASURES.nps.abbr,
    graphTitle: "Life Satisfaction Distribution",
    targetMetricName: MEASURES.nps.name,
    targetMetricAbbreviation: MEASURES.nps.abbr,
    targetMetricDescription: "How much people value a gain in their own lives, judged from the risks they take for themselves. Gains at the bottom of the scale count for more than gains at the top.",
    targetDirection: 'maximize',
    plotType: '1D',
    yAxisType: AxisVariable.PersonalUtility,
    graphColor: CYCLE_COLORS[ElectionCycle.PersonalUtility],
    winThresholdScalar: 0.92,
    briefingText: `Level 3 judged you by how cautious people are when deciding for others. Level 4 judges you by how people take risks in their own lives. People take more risk for themselves, so helping the worst-off still counts for more, but by less than before. ${WORTH_RATIO.ownLine} These values come from the risks people chose to take in their own lives, like the treatment choice you just made, not from how many people are at each score.\n\nOn the scale, ${MEASURES.nps.name} sits at ${MEASURES.nps.lean}%: it still leans towards worse-off people, but less than ${MEASURES.nfi.name} (${MEASURES.nfi.lean}%).`,
  },
  [ElectionCycle.SocietalUtility]: {
    frameworkTitle: MEASURES.nfi.abbr,
    graphTitle: "Life Satisfaction Distribution",
    targetMetricName: MEASURES.nfi.name,
    targetMetricAbbreviation: MEASURES.nfi.abbr,
    targetMetricDescription: "How much people value a gain when deciding for others, judged from the choices they make for a whole society. Gains for the worst-off count for much more than gains at the top.",
    targetDirection: 'maximize',
    plotType: '1D',
    yAxisType: AxisVariable.SocietalFairness,
    graphColor: CYCLE_COLORS[ElectionCycle.SocietalUtility],
    winThresholdScalar: 0.9775,
    // The scale is introduced here (supervisor, 8 Dec), with all three points met so far.
    briefingText: `Your citizens have told us how they would judge outcomes when deciding for others. ${MEASURES.nfi.name} is built from those choices. Lifting the worst-off counts for more, but helping those already doing well counts for something too. ${WORTH_RATIO.othersLine} These values come from the choices people made between a sure outcome and a gamble, like the one you just made, not from how many people are at each score.\n\nEvery measure in this game sits on one scale. ${SCALE_COPY.question} ${SCALE_COPY.ends} ${MEASURES.nals.name} sits at 0%, ${MEASURES.mwb.name} at 100%, and ${MEASURES.nfi.name} at ${MEASURES.nfi.lean}%. ${SCALE_COPY.notAMix}`,
  },
};