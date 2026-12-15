import { Respondent } from './types';
import personalData from '../data/personalUtilities.json';
import societalData from '../data/societalUtilities.json';
import { generateVoterName } from './nameEngine';

function seededRandom(seed: number): number {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

/**
 * UK life satisfaction, the share of adults giving each score 0–10 (%).
 * Source: Office for National Statistics (2023), Annual personal well-being estimates,
 * April 2022 to March 2023 (released 7 November 2023), UK, Table 3. Mean 7.45. In ONS's
 * bands: low 0–4 = 5.73%, medium 5–6 = 16.13%, high 7–8 = 53.75%, very high 9–10 = 24.38%.
 * (Pilots P01–P05 used rough bands instead: 5/10/55/30% across 2–4/4–6/6–8/8–9.8.)
 */
export const ONS_LS_SHARES = [0.62, 0.40, 0.85, 1.39, 2.47, 7.49, 8.64, 21.19, 32.56, 13.15, 11.24];

/**
 * A citizen's starting LS: a seeded draw of a whole score from ONS_LS_SHARES, then jittered
 * within ±0.5 so scores aren't all whole numbers. The game's scale starts at 2 (the utility
 * curves run from 2 to 10), so scores 0–1 (1.02%) count as 2. The jitter stays inside 2–10
 * and inside the score's own rounding range, so rounding gives back the ONS score.
 * Same id, same score: every term starts from the same population.
 */
export function getONSBaselineLS(id: number): number {
  const scoreSeed = seededRandom(id);
  const jitterSeed = seededRandom(id + 1);

  const total = ONS_LS_SHARES.reduce((t, s) => t + s, 0);
  let acc = 0;
  let score = 10;
  for (let ls = 0; ls <= 10; ls++) {
    acc += ONS_LS_SHARES[ls] / total;
    if (scoreSeed < acc) { score = ls; break; }
  }
  score = Math.max(2, score);

  const lo = Math.max(2, score - 0.5);
  const hi = Math.min(10, score + 0.49);
  return lo + jitterSeed * (hi - lo);
}

export function loadPopulation(): Respondent[] {
  const population: Respondent[] = [];

  for (let i = 0; i < personalData.length; i++) {
    const pData = personalData[i] as any;
    const sData = societalData.find((s: any) => s.RespondentID === pData.RespondentID) as any;

    if (pData && sData) {
      population.push({
        id: pData.RespondentID,
        name: generateVoterName(pData.RespondentID),
        personalUtilities: [pData.U_Death, pData.U_2, pData.U_4, pData.U_6, pData.U_8, pData.U_10],
        societalUtilities: [sData.U_Death, sData.U_2, sData.U_4, sData.U_6, sData.U_8, sData.U_10],
        currentLS: getONSBaselineLS(pData.RespondentID),
        historicalLedger: []
      });
    }
  }

  return population;
}