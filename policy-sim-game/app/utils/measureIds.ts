import { ElectionCycle } from './types';
import type { MeasureId } from '@study';

/** Each level's measure, as named in the shared wording (study kit: content/measures.ts). */
export const MEASURE_OF: Record<ElectionCycle, MeasureId> = {
  [ElectionCycle.Benthamite]: 'nals',
  [ElectionCycle.Rawlsian]: 'mwb',
  [ElectionCycle.SocietalUtility]: 'nfi',
  [ElectionCycle.PersonalUtility]: 'nps',
};
