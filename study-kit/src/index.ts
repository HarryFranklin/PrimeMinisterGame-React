// Public entry point for the apps:  import { … } from '@study';
export { StudyGate, useStudy } from './ui/StudyGate';
export type { RenderChart } from './ui/Questionnaire';
export {
  setActivity, finishActivity, syncStudy, getBaselineLS, getStudyState, isStudyTestMode, modeFromPid, goToProlific,
  safeSetItem, freeBrowserStorage,
  type StudySession, type Stage,
} from './session';
export { WORKER_URL, CONTACT, MIN_TIMES, readMs } from './config';
export { useMinDwell, waitLabel } from './ui/useMinDwell';
export { MEASURES, MEASURE_ORDER, NAMES, UTILITY_COPY, SCALE_COPY, WORTH_RATIO, MEASURE_CHECK_PROMPT, MEASURE_CHECK_WRONG, type MeasureId, type MeasureCopy } from './content/measures';
export { lsSpread, inequalityWord, spreadOfCounts, SPREAD_EPS, type InequalityWord } from './content/inequality';
export { plusOneWorth, worthLabels, WORTH_STRIP_COPY, type UtilityCurve } from './content/worth';
