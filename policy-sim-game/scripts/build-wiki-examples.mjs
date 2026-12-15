// Builds the wiki's worked examples (wiki-project/content/data/examples.json) from the
// game's own code: the same starting population, the same bills and the same four
// measures, so every number the wiki shows is one the game would show.
// Run from policy-sim-game/:  node scripts/build-wiki-examples.mjs
// Re-run whenever the starting population, a bill or a measure changes, then re-check
// the numbers written into the wiki's case-study prose.
import { createJiti } from '../node_modules/jiti/lib/jiti.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const jiti = createJiti(import.meta.url, { jsx: true, alias: { '@study': fileURLToPath(new URL('../.study-kit/index.ts', import.meta.url)) } });
const app = (p) => fileURLToPath(new URL(`../app/${p}`, import.meta.url));
const { loadPopulation } = await jiti.import(app('utils/dataLoader.ts'));
const { PolicyEngine } = await jiti.import(app('utils/PolicyEngine.ts'));
const { MetricsEngine } = await jiti.import(app('utils/MetricsEngine.ts'));
const { ElectionCycle: E } = await jiti.import(app('utils/types.ts'));
const { availablePolicies } = await jiti.import(app('data/policies.ts'));
const { getLifeSituationLabel } = await jiti.import(app('utils/lifeSituationLabels.ts'));
const { WelfareMetrics: W } = await jiti.import(app('utils/WelfareMetrics.ts'));

const OUT = fileURLToPath(new URL('../../wiki-project/content/data/examples.json', import.meta.url));
const BILLS = ['middle-income-tax-cut', 'universal-credit-uplift', 'targeted-hardship-fund', 'working-families-tax-credit', 'infrastructure-bonds', 'capital-gains-relief'];
const CHANGE = 0.5; // the game's CHANGE_THRESHOLD (StagePopulationChange): what the paper counts as better / worse off
const GROUPS = [['Struggling', '0–3'], ['Just Getting By', '3–5'], ['Comfortable', '5–8'], ['Thriving', '8–10']];

const r = (x, dp) => Number(x.toFixed(dp));
const counts = (pop) => { const c = Array(11).fill(0); pop.forEach((p) => c[Math.min(10, Math.max(0, Math.round(p.currentLS)))]++); return c; };
const stats = (pop) => {
  const v = pop.map((p) => p.currentLS).sort((a, b) => a - b);
  const q = (f) => v[Math.min(v.length - 1, Math.floor(f * (v.length - 1)))];
  return { avg: r(v.reduce((t, x) => t + x, 0) / v.length, 2), min: r(v[0], 1), max: r(v[v.length - 1], 1), q1: r(q(0.25), 1), q3: r(q(0.75), 1), bottom: r(v.filter((x) => x < 2.5).length / v.length, 3) };
};
const scores = (pop) => ({
  nals: r(MetricsEngine.getMetricScore(pop, E.Benthamite), 3),
  mwb: r(MetricsEngine.getMetricScore(pop, E.Rawlsian), 3),
  nfi: r(MetricsEngine.getMetricScore(pop, E.SocietalUtility), 3),
  nps: r(MetricsEngine.getMetricScore(pop, E.PersonalUtility), 3),
});

const start = loadPopulation();
const old = JSON.parse(readFileSync(OUT, 'utf8'));
const out = {
  population: start.length,
  start: { counts: counts(start), stats: stats(start), scores: scores(start) },
  bills: {},
  // The four small example societies (people at LS 2, 4, 6, 8, 10), scored the same way as the game
  societies: old.societies.map((soc) => {
    const ls = soc.people.flatMap((n, i) => Array(n).fill(2 + 2 * i));
    const mean = (f) => r(ls.reduce((t, x) => t + f(x), 0) / ls.length, 2);
    return { ...soc, scores: { nals: mean((x) => x), mwb: Math.min(...ls), nfi: mean((x) => W.getUtility(x, 'societal')), nps: mean((x) => W.getUtility(x, 'personal')) } };
  }),
};
for (const id of BILLS) {
  const pol = availablePolicies.find((p) => p.id === id);
  const after = PolicyEngine.applyPolicy(start, pol);
  const d = after.map((p, i) => p.currentLS - start[i].currentLS);
  out.bills[id] = {
    id, name: pol.policyName, description: pol.description,
    counts: counts(after), stats: stats(after), scores: scores(after),
    better: Math.round((d.filter((x) => x > CHANGE).length / d.length) * 100),
    worse: Math.round((d.filter((x) => x < -CHANGE).length / d.length) * 100),
    groups: GROUPS.map(([name, band]) => {
      const idx = start.map((p, i) => (getLifeSituationLabel(p.currentLS) === name ? i : -1)).filter((i) => i >= 0);
      return { name, band, n: idx.length, d: idx.length ? r(idx.reduce((t, i) => t + d[i], 0) / idx.length, 2) : 0 };
    }),
  };
}
writeFileSync(OUT, JSON.stringify(out));
console.log('start', out.start.stats, out.start.scores);
console.log('start counts (copy into wiki-project/components/LSIntroModal.tsx HISTOGRAM_COUNTS):', JSON.stringify(out.start.counts));
console.log('societies', JSON.stringify(out.societies.map((x) => [x.id, x.scores])));
for (const [id, b] of Object.entries(out.bills)) {
  const dd = Object.fromEntries(Object.entries(b.scores).map(([k, v]) => [k, r(v - out.start.scores[k], 3)]));
  console.log(id, '| better', b.better, 'worse', b.worse, '| Δ', JSON.stringify(dd), '| avg', b.stats.avg, 'min', b.stats.min, '| groups', b.groups.map((g) => `${g.name}:${g.n}/${g.d}`).join(' '));
}
