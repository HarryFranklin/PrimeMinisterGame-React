/** Turns (days) per term: one bill signed per turn. Every engine, the difficulty simulation and
 * the HUD read this, so change it here only. (4 from the main-study build; the pilots used 5.) */
export const TURNS_PER_CYCLE = 4;

import { ElectionCycle, AxisVariable } from "./types";
import { CYCLE_COLORS } from "./uiHelpers";
import { MEASURES, SCALE_COPY } from "@study";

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
    briefingText: `Your goal is to increase the total amount of happiness in the country. You must enact policies that raise the national average, even if it leaves a minority of people behind.\n\nEvery measure in this game sits on one scale. ${SCALE_COPY.question} ${SCALE_COPY.ends} Maximise sits at 0%.`,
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
    briefingText: "Your goal is to protect the most vulnerable people in society. You must enact policies that improve the lives of the absolute worst-off, even if it brings down the national average.\n\nOn the scale of how strongly a measure leans towards worse-off people, Safety Net sits at 100%: only the lowest score counts.",
  },
  [ElectionCycle.PersonalUtility]: {
    frameworkTitle: MEASURES.nps.abbr,
    graphTitle: "Personal Utility Distribution",
    targetMetricName: MEASURES.nps.name,
    targetMetricAbbreviation: MEASURES.nps.abbr,
    targetMetricDescription: "The average of each citizen's personal utility: how they value their own life satisfaction. Gains at the bottom of the scale count for more than gains at the top.",
    targetDirection: 'maximize',
    plotType: '1D',
    yAxisType: AxisVariable.PersonalUtility,
    graphColor: CYCLE_COLORS[ElectionCycle.PersonalUtility],
    winThresholdScalar: 0.92,
    briefingText: "In Level 3 you were judged by how people value other people's lives. Now each citizen judges by how they value their own. People are less cautious with their own lives than with others', so helping the worst-off still counts for more, but by less than before. Personal utility respects the choices people make for their own lives. Its values come from the risks people chose to take in their own lives, like the treatment choice you just made, not from how many people are at each score.\n\nOn the scale, it sits at 28%: it still leans towards worse-off people, but less than Level 3's 39%.",
  },
  [ElectionCycle.SocietalUtility]: {
    frameworkTitle: MEASURES.nfi.abbr,
    graphTitle: "Societal Utility Distribution",
    targetMetricName: MEASURES.nfi.name,
    targetMetricAbbreviation: MEASURES.nfi.abbr,
    targetMetricDescription: "The average of how each citizen judges the whole country's LS distribution, using the values they hold when deciding for others. Gains for the worst-off count for much more than gains at the top.",
    targetDirection: 'maximize',
    plotType: '1D',
    yAxisType: AxisVariable.SocietalFairness,
    graphColor: CYCLE_COLORS[ElectionCycle.SocietalUtility],
    winThresholdScalar: 0.9775,
    briefingText: `Your citizens have told us how they would judge outcomes when deciding for others. Social utility measures this. Each of them now judges the whole country that way. Lifting the worst-off counts for more, but helping those already doing well counts for something too. These values come from the choices your citizens made between a sure outcome and a gamble, like the one you just made, not from how many people are at each score.\n\nOn the scale, it sits at 39%. ${SCALE_COPY.notAMix}`,
  },
};