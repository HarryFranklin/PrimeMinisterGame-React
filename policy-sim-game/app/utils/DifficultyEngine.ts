import { ElectionCycle, Respondent, Policy } from "./types";
import { MetricsEngine } from "./MetricsEngine";
import { PolicyEngine } from "./PolicyEngine";
import { MAOEngine } from "./MAOEngine";
import { availablePolicies } from "../data/policies";
import { FRAMEWORK_RULES, TURNS_PER_CYCLE } from "./frameworkRules";

// Hands control back to the browser for a tick so it can paint (spinner,
// input, etc.) before we resume the next chunk of number-crunching.
const yieldToBrowser = () => new Promise<void>(resolve => setTimeout(resolve, 0));

export class DifficultyEngine {
  static async calculateDynamicScalars(
    playerSeed: number,
    initialPopulation: Respondent[],
    walks: number = 500,
    onProgress?: (fraction: number) => void,
    /** Per term: the chosen scalar, the win rate the random walks achieved with
     * it, the best possible score (MAO) and the resulting win threshold. */
    onDetail?: (cycle: ElectionCycle, detail: { scalar: number; simulated_win_rate: number; max_score: number; threshold: number; walks: number }) => void
  ): Promise<Record<ElectionCycle, number>> {
    const cycles = [
      ElectionCycle.Benthamite,
      ElectionCycle.Rawlsian,
      ElectionCycle.SocietalUtility,
      ElectionCycle.PersonalUtility
    ];

    const scalars: Record<ElectionCycle, number> = {} as any;

    const TARGET_WIN_RATE_MIN = 0.18;
    const TARGET_WIN_RATE_MAX = 0.23;
    const TARGET_WIN_RATE_CENTER = (TARGET_WIN_RATE_MIN + TARGET_WIN_RATE_MAX) / 2;

    const ITERATIONS = 12;

    const totalSteps = cycles.length * ITERATIONS;
    let stepsDone = 0;

    for (const cycle of cycles) {
      const schedule = MetricsEngine.generateCycleSchedule(cycle, availablePolicies, TURNS_PER_CYCLE, playerSeed);
      const maoResult = MAOEngine.calculateMAO(initialPopulation, schedule, cycle, MetricsEngine.getMetricScore);

      let minScalar = 0.0;
      let maxScalar = 1.0;

      // Track the scalar whose measured win rate came closest to the
      // center of the target band, rather than stopping at the first
      // scalar that happened to land inside it. With only `walks` samples
      // per iteration, a single in-band reading can be noise - especially
      // for SocietalUtility, where the win-rate-vs-scalar curve has a
      // steep cliff (per-person SU curves saturate fast for many
      // respondents), so "first hit" was landing right on that cliff and
      // silently overshooting the true win rate. Best-of-all-iterations
      // is far more robust to that than early-exit.
      let bestScalar = FRAMEWORK_RULES[cycle].winThresholdScalar; // Default fallback
      let bestDistance = Infinity;
      let bestWinRate = NaN;

      for (let iter = 0; iter < ITERATIONS; iter++) {
        const midScalar = (minScalar + maxScalar) / 2;
        const threshold = maoResult.maxScore * midScalar;
        let wins = 0;

        for (let w = 0; w < walks; w++) {
          let currentPop = initialPopulation;
          let currentPath: Policy[] = [];

          for (let t = 0; t < TURNS_PER_CYCLE; t++) {
            // Filter out policies already used in this path FIRST, THEN
            // restrict to the first 4 - this must match MAOEngine.ts and
            // the UI (PolicyDeckList) exactly, or the simulated walk is
            // sampling from a different option pool than players actually
            // see, which desyncs the calibration from real gameplay.
            const options = schedule[t]
              .filter(opt => !currentPath.some(p => p.id === opt.id))
              .slice(0, 4);
            const validOptions = options.length > 0 ? options : schedule[t];

            // Pseudo-random selection for the walk
            const hash = Math.sin(playerSeed + cycle + iter * 1000 + w * 10 + t) * 10000;
            const rand = hash - Math.floor(hash);
            const pick = validOptions[Math.floor(rand * validOptions.length)];

            currentPath.push(pick);
            currentPop = PolicyEngine.applyPolicy(currentPop, pick);
          }

          const finalScore = MetricsEngine.getMetricScore(currentPop, cycle);
          if (finalScore >= threshold) wins++;
        }

        const winRate = wins / walks;
        const distance = Math.abs(winRate - TARGET_WIN_RATE_CENTER);
        if (distance < bestDistance) {
          bestDistance = distance;
          bestScalar = midScalar;
          bestWinRate = winRate;
        }

        // Still bisect toward the target band each iteration - this keeps
        // the search converging on the right region, we just don't stop
        // the moment we touch it.
        if (winRate > TARGET_WIN_RATE_CENTER) {
          minScalar = midScalar;
        } else {
          maxScalar = midScalar;
        }

        stepsDone++;
        onProgress?.(stepsDone / totalSteps);
        // Yield every iteration so this doesn't lock up the main thread for
        // its full multi-second runtime in one go - the loading UI stays
        // responsive and genuinely animates between chunks instead of
        // freezing.
        await yieldToBrowser();
      }

      scalars[cycle] = bestScalar;
      onDetail?.(cycle, {
        scalar: bestScalar,
        simulated_win_rate: bestWinRate,
        max_score: maoResult.maxScore,
        threshold: maoResult.maxScore * bestScalar,
        walks,
      });
    }
    return scalars;
  }
}