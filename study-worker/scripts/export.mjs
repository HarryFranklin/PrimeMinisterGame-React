// Export the study database to CSV files for analysis.
//
//   node scripts/export.mjs            → reads the live (remote) database
//   node scripts/export.mjs --local    → reads your local test database
//   … --live                           → live (Prolific) participants only, no pilot/test rows
//   … --trim                           → leave out columns that are empty in every row
//                                        (old features' columns), for easier reading
//   e.g. node scripts/export.mjs --live --trim  (npm run export -- --live --trim)
//
// Writes to ./exports/<date-time>/ (git-ignored):
//   participants.csv   one row per participant: status, timings, consent,
//                      SCORES (pre_numeracy, pre_lo1, post_lo1…post_lo4,
//                      post_total + one score_ column per item), EXPERIENCE
//                      SCALES (post_ues_*, post_imi_*, pre/post_conf_mean,
//                      conf_change_*; see study-kit/scales.mjs), then every
//                      baseline (pre_*) and post-test (post_*) answer
//   game_attempts.csv  one row per game term attempt, in the order played
//                      (attempt_seq), incl. one still in progress (complete=false):
//                      outcome, path_label, per-screen timings, best-option roll-ups
//   game_turns.csv     one row per turn within each attempt (picks, timings,
//                      option effects, best option / rank, approval)
//   game_events.csv    every deliberate action in the game, one row each: inside
//                      term attempts (scope=attempt) and outside them (scope=session:
//                      intro, level select, LS screen, elicitation, final debrief)
//   wiki_views.csv     one row per wiki page visit
//   analysis.csv       one row per participant, only the variables for the analysis, with
//                      plain names (see ANALYSIS below; described in analysis_columns.md)
//   raw.json           everything, exactly as stored (back-up/reference)
//
// Every file has `pid`, `mode` (live/pilot/test) and `condition`, so you can
// filter out pilot/test rows and join the files together.
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { scorePhase, maxScores, KEY, keyFor } from './score.mjs';
import { scoreScales } from '../../study-kit/scales.mjs';

const remote = !process.argv.includes('--local');
const cmd = `npx wrangler d1 execute policy-sim-telemetry ${remote ? '--remote' : '--local'} --json --command "SELECT * FROM participants ORDER BY id"`;
console.log(`Reading ${remote ? 'REMOTE' : 'local'} database…`);
const out = execSync(cmd, { encoding: 'utf8', maxBuffer: 1024 * 1024 * 512, stdio: ['ignore', 'pipe', 'inherit'] });
const liveOnly = process.argv.includes('--live');
let trim = process.argv.includes('--trim');
const rows = JSON.parse(out.slice(out.indexOf('[')))[0].results.filter((r) => !liveOnly || r.mode === 'live');

const parse = (s) => { try { return s ? JSON.parse(s) : null; } catch { return null; } };
const iso = (ms) => (typeof ms === 'number' ? new Date(ms).toISOString() : '');
const flat = (v) => (v === null || v === undefined ? '' : Array.isArray(v) ? v.join('|') : typeof v === 'object' ? JSON.stringify(v) : v);

/** Multi-select answers seen, e.g. 'pre_gaming_types' → its 1/0 columns are filled in below. */
const MULTI = new Set();

/** Questionnaire answers → columns: grids become one column per row (q_row); multi-selects are a|b
 * plus one 1/0 column per option (q__option, e.g. pre_gaming_types__puzzle); shuffled grids add
 * q_order (the row order shown). */
function answerCols(prefix, cell) {
  const cols = {};
  for (const [id, v] of Object.entries(cell?.answers ?? {})) {
    if (v && typeof v === 'object' && !Array.isArray(v)) for (const [row, rv] of Object.entries(v)) cols[`${prefix}${id}_${row}`] = rv;
    else cols[`${prefix}${id}`] = flat(v);
    if (Array.isArray(v)) {
      MULTI.add(`${prefix}${id}`);
      for (const o of v) cols[`${prefix}${id}__${o}`] = 1;
    }
  }
  // Shuffled grids: the row order this person saw, e.g. post_ues_order = rw2|fa1|…
  for (const [id, order] of Object.entries(cell?.row_orders ?? {})) cols[`${prefix}${id}_order`] = order.join('|');
  for (const [page, m] of Object.entries(cell?.pages ?? {})) cols[`${prefix}page_${page}_ms`] = m?.dwell_ms ?? '';
  return cols;
}

/** Self-rated understanding, post minus pre, per learning objective and overall. */
function confidenceChange(pre, post) {
  const cols = {};
  if (!pre || !post) return cols;
  const diffs = [];
  for (const lo of ['lo1', 'lo2', 'lo3', 'lo4']) {
    const a = Number(pre[lo]), b = Number(post[lo]);
    const ok = pre[lo] !== undefined && post[lo] !== undefined;
    cols[`conf_change_${lo}`] = ok ? b - a : '';
    if (ok) diffs.push(b - a);
  }
  cols.conf_change_mean = diffs.length === 4 ? diffs.reduce((x, y) => x + y, 0) / 4 : '';
  return cols;
}

const participants = [], attempts = [], turns = [], views = [], events = [];
for (const r of rows) {
  const pis = parse(r.pis), consent = parse(r.consent), pre = parse(r.pretest), post = parse(r.posttest), act = parse(r.activity);
  // label: for pilot/test, the STUDY_ID given in the /start link (e.g. P01), so a session can be
  // matched to your notes. (For live participants study_id is Prolific's study ID, not a label.)
  const base = { pid: r.pid, label: r.mode === 'live' ? '' : (r.study_id ?? ''), mode: r.mode, condition: r.condition };
  participants.push({
    ...base,
    // Prolific study ID (quota group). Underscore: only for analysis.csv, not a participants.csv column.
    _study_id: r.mode === 'live' ? (r.study_id ?? '') : '',
    created: iso(r.created_at), last_seen: iso(r.last_seen_at), stage: r.stage,
    consent_status: r.consent_status, consent_signed: iso(r.consent_signed_at), completed: iso(r.completed_at),
    total_minutes: r.completed_at ? ((r.completed_at - r.created_at) / 60000).toFixed(1) : '',
    app_version: r.app_version, origin: r.origin, sync_count: r.sync_count,
    pis_version: pis?.version ?? '', pis_ms: pis?.dwell_ms ?? '', pis_reached_end: flat(pis?.reached_end), pis_downloaded: flat(pis?.downloaded),
    consent_version: consent?.version ?? '', consent_unticks: consent?.untick_count ?? '',
    questionnaire_version: pre?.version ?? post?.version ?? '',
    pre_minutes: pre?.completed_at && pre?.started_at ? ((pre.completed_at - pre.started_at) / 60000).toFixed(1) : '',
    post_minutes: post?.completed_at && post?.started_at ? ((post.completed_at - post.started_at) / 60000).toFixed(1) : '',
    // Time on the game or the wiki, measured the same way in both arms: from finishing the
    // pre-test to starting the post-test (so it includes the LS introduction screen, and in the
    // game the title screen, tour, gambles and final report). See also activity_away_minutes.
    activity_minutes: pre?.completed_at && post?.started_at ? ((post.started_at - pre.completed_at) / 60000).toFixed(1) : '',
    // "See my answers" page after the study (shown score is out of all the knowledge marks in the current key, incl. LO1: 20 in key-0.4)
    results_viewed: iso(post?.results_viewed_at),
    results_score_shown: post?.results_score ?? '',
    ls_intro_ms: act?.ls?.dwell_ms ?? act?.ls_intro?.dwell_ms ?? '',
    game_attempts: r.condition === 'game' ? (act?.attempts?.length ?? 0) : '',
    wiki_pages_completed: r.condition === 'wiki' ? Object.keys(act?.completed_pages ?? {}).length : '',
    wiki_finish: r.condition === 'wiki' ? (act?.completion?.outcome ?? '') : '',
    // Tab switched away / browser minimised during the game or wiki (both arms)
    tab_hidden_count: (r.condition === 'game' ? act?.flow?.tab_hidden_count : act?.tabs?.hidden_count) ?? (act ? 0 : ''),
    tab_hidden_ms: (r.condition === 'game' ? act?.flow?.tab_hidden_ms : act?.tabs?.hidden_ms) ?? (act ? 0 : ''),
    last_event: act?.last?.event ?? '',
    answer_key: keyFor(pre?.version ?? post?.version).version,
    ...scorePhase('pre', pre?.answers, pre?.version),
    ...scorePhase('post', post?.answers, post?.version),
    ...scoreScales('pre', pre?.answers),
    ...scoreScales('post', post?.answers),
    // q-0.9+ uses conf7 (1–7); the pilots used conf (1–5). Never mixed within one person.
    ...confidenceChange(pre?.answers?.conf7 ?? pre?.answers?.conf, post?.answers?.conf7 ?? post?.answers?.conf),
    ...answerCols('pre_', pre),
    ...answerCols('post_', post),
  });

  if (r.condition === 'game') {
    const el = act?.elicitation ?? {};
    const p = participants[participants.length - 1];
    for (const block of ['social', 'personal']) {
      for (const [ls, u] of Object.entries(el[block]?.utilities ?? {})) p[`elic_${block}_u${ls}`] = u;
      for (const [pt, risk] of Object.entries(el[block]?.loss_risks ?? {})) p[`elic_${block}_risk${pt}`] = risk;
      // One-gamble version (from 18 Nov 2026): the ladder step where option B
      // was accepted ("1 in 10", or "never"), and what that makes the rise 4->6
      // worth with the rise 2->4 worth 1.
      if (el[block] && 'accepted_at' in el[block]) {
        p[`elic_${block}_accepted_at`] = el[block].accepted_at ?? '';
        p[`elic_${block}_rise_worth`] = el[block].rise_worth ?? '';
      }
      p[`elic_${block}_ms`] = el[block]?.dwell_ms ?? '';
    }
    // Difficulty per term (random-walk calibration) and the player's path.
    p.difficulty_seed = act?.setup?.difficulty_seed ?? '';
    for (const [term, d] of Object.entries(act?.setup?.difficulty ?? {})) {
      p[`diff_${term}_scalar`] = d?.scalar ?? '';
      p[`diff_${term}_sim_win_rate`] = d?.simulated_win_rate ?? '';
      p[`diff_${term}_max_score`] = d?.max_score ?? '';
      p[`diff_${term}_threshold`] = d?.threshold ?? '';
    }
    const all = [...(act?.attempts ?? []), ...(act?.open_attempt ? [{ ...act.open_attempt, complete: false }] : [])];
    p.game_path = all.map((a) => a.path_label ?? `${a.cycle}_${a.player_won === true ? 'won' : a.player_won === false ? 'fail' : 'incomplete'}`).join(' > ');
    p.game_terms_won = new Set(all.filter((a) => a.won ?? a.player_won).map((a) => a.cycle)).size;
    p.game_attempts_incl_unfinished = all.length;
    for (const term of ['Benthamite', 'Rawlsian', 'SocietalUtility', 'PersonalUtility']) {
      p[`game_${term}_attempts`] = all.filter((a) => a.cycle === term).length;
    }
    // Per term, the attempt that counts: flagged `counted` (from Dec 2026; earlier sessions
    // sent `points_counted`), else the finished attempt with the higher final approval.
    // Term points were removed in Dec 2026, so there is no game score column any more.
    for (const term of ['Benthamite', 'Rawlsian', 'SocietalUtility', 'PersonalUtility']) {
      const done = all.filter((a) => a.cycle === term && a.complete !== false && typeof a.approval_final === 'number');
      const best = done.find((a) => (a.counted ?? a.points_counted) === true)
        ?? done.reduce((b, a) => (b === null || a.approval_final > b.approval_final ? a : b), null);
      p[`game_${term}_approval`] = best ? best.approval_final : '';
      p[`game_${term}_won`] = best ? (best.approval_final >= 51 ? 1 : 0) : '';
    }
    p.game_page_loads = act?.loads?.length ?? '';
    // Start menu and "Game complete!" screen (loading_ms, title_ms, about/options use, option choices, …)
    for (const [k, v] of Object.entries(act?.flow ?? {})) p[`game_${k}`] = /_at$/.test(k) ? iso(v) : flat(v);
    p.game_minutes = all.length ? ((Math.max(...all.map((a) => a.ended_at ?? 0)) - Math.min(...all.map((a) => a.started_at ?? Infinity))) / 60000).toFixed(1) : '';

    all.forEach((a, i) => {
      const { turns: t, screens, timeline, ...rest } = a;
      const row = { ...base, attempt_seq: i + 1 };
      for (const [k, v] of Object.entries(rest)) row[k] = flat(v);
      for (const [k, v] of Object.entries(screens ?? {})) row[k] = flat(v);
      row.started = iso(a.started_at);
      attempts.push(row);
      const ctx = { attempt_seq: i + 1, attempt_id: a.attempt_id, cycle: a.cycle, attempt_number: a.attempt_number };
      for (const turn of t ?? []) {
        const tr = { ...base, ...ctx };
        for (const [k, v] of Object.entries(turn)) tr[k] = flat(v);
        turns.push(tr);
      }
      for (const [dt, event, turn, payload] of timeline ?? []) {
        const ts = (a.started_at ?? 0) + dt;
        events.push({ ...base, scope: 'attempt', ...ctx, ts_ms: ts, time: iso(ts), t_in_attempt_ms: dt, turn: turn ?? '', event, payload: payload ? JSON.stringify(payload) : '' });
      }
    });
    for (const [ts, event, payload] of act?.session ?? []) {
      events.push({ ...base, scope: 'session', ts_ms: ts, time: iso(ts), event, payload: payload ? JSON.stringify(payload) : '' });
    }
  } else if (r.condition === 'wiki') {
    for (const v of act?.views ?? []) {
      views.push({ ...base, ...v, entered: iso(v.entered_at), words: act?.totals?.[v.slug]?.words ?? '', completed_at: iso(act?.completed_pages?.[v.slug]) });
    }
  }
}

// ---------------------------------------------------------------------------
// analysis.csv: one row per participant with only the variables the analysis uses.
// Built from the participant rows above (no new data), so it can't disagree with
// participants.csv. Each entry: [column, description, value from participant row p].
// Exclusion flags are not here yet: add them once the pre-registered rules are fixed.
// ---------------------------------------------------------------------------
const num = (v) => (v === '' || v === undefined || v === null || Number.isNaN(Number(v)) ? '' : Number(v));
/** A questionnaire answer, blank for "Prefer not to say" / "I don't know" / no answer. */
const ans = (v) => (v === undefined || v === null || v === 'prefer_not' || v === 'dont_know' ? '' : v);
const sum = (...vs) => (vs.every((v) => num(v) !== '') ? vs.reduce((s, v) => s + Number(v), 0) : '');
const ANALYSIS = [
  // Who and what
  ['pid', 'Participant ID', (p) => p.pid],
  ['condition', 'Arm: game or wiki (random allocation)', (p) => p.condition],
  ['mode', 'live (Prolific), pilot or test', (p) => p.mode],
  ['prolific_study', 'Prolific study ID (the quota-group copy of the study), live participants only', (p) => p._study_id],
  ['questionnaire_version', 'Questionnaire version seen', (p) => p.questionnaire_version],
  ['completed', '1 if the whole study was finished (post-test done), else 0', (p) => (p.stage === 'done' ? 1 : 0)],
  // Primary outcome and its parts (knowledge, post-test)
  ['knowledge', 'PRIMARY OUTCOME: post-test LO2-LO4 marks, 0-17', (p) => num(p.post_total)],
  ['knowledge_lo2', 'Post-test LO2 (average vs worst-off), 0-6', (p) => num(p.post_lo2)],
  ['knowledge_lo3', 'Post-test LO3 (utility), 0-6', (p) => num(p.post_lo3)],
  ['knowledge_lo4', 'Post-test LO4 (personal vs social utility), 0-5', (p) => num(p.post_lo4)],
  ['charts_pre', 'Pre-test chart reading (LO1), 0-3', (p) => num(p.pre_lo1)],
  ['charts_post', 'Post-test chart reading (LO1), 0-3', (p) => num(p.post_lo1)],
  // Covariates (all measured before the activity)
  ['numeracy', 'Numeracy, 0-7: the 3 original items + the 4-item Berlin Numeracy Test (q-0.95+)', (p) => sum(p.pre_numeracy, p.pre_bnt)],
  ['numeracy_basic', 'Numeracy, original 3 items, 0-3', (p) => num(p.pre_numeracy)],
  ['numeracy_bnt', 'Berlin Numeracy Test, 0-4 (q-0.95+)', (p) => num(p.pre_bnt)],
  ['age', 'Age in years (blank: prefer not to say)', (p) => num(ans(p.pre_age))],
  ['gender', 'Gender (blank: prefer not to say)', (p) => ans(p.pre_gender)],
  ['employment', 'Employment status (blank: prefer not to say)', (p) => ans(p.pre_employment)],
  ['income', 'Household income band (blank: prefer not to say)', (p) => ans(p.pre_income)],
  ['politics', 'Political leaning (blank: prefer not to say)', (p) => ans(p.pre_politics)],
  ['life_satisfaction', 'Own life satisfaction, 0-10', (p) => num(ans(p.pre_ls))],
  ['prior_study', 'Prior study of economics/philosophy', (p) => ans(p.pre_prior_study)],
  ['interest', 'Interest in the topic, 1-5', (p) => num(ans(p.pre_interest))],
  ['gaming_frequency', 'How often they play video games', (p) => ans(p.pre_gaming_frequency)],
  // Secondary outcomes
  ['confidence_pre', 'Self-rated understanding before, mean of 4 items, 1-7', (p) => num(p.pre_conf7_mean)],
  ['confidence_post', 'Self-rated understanding after, mean of 4 items, 1-7', (p) => num(p.post_conf7_mean)],
  ['confidence_change', 'confidence_post - confidence_pre (mean of the 4 item changes)', (p) => num(p.conf_change_mean)],
  ['ues_total', 'Engagement, UES-SF overall, 1-5', (p) => num(p.post_ues_total)],
  ['ues_fa', 'UES-SF focused attention, 1-5', (p) => num(p.post_ues_fa)],
  ['ues_pu', 'UES-SF perceived usability (reverse-scored items), 1-5', (p) => num(p.post_ues_pu)],
  ['ues_ae', 'UES-SF aesthetic appeal, 1-5', (p) => num(p.post_ues_ae)],
  ['ues_rw', 'UES-SF reward, 1-5', (p) => num(p.post_ues_rw)],
  ['imi_interest', 'IMI interest/enjoyment, 1-7', (p) => num(p.post_imi_ie)],
  ['imi_competence', 'IMI perceived competence, 1-7', (p) => num(p.post_imi_pc)],
  ['imi_choice', 'IMI perceived choice, 1-7', (p) => num(p.post_imi_ch)],
  ['effort', 'Mental effort (Paas), 1-9', (p) => num(p.post_effort)],
  // Views (descriptive)
  // om1 stores letters for historical reasons; named here so the analysis can't mix them up
  ['view_measure', 'Measure they think government should use (post Q17): maximise / light / between / intermediate / full / other_point / not_sure', (p) => ({ max: 'maximise', a: 'light', c: 'between', b: 'intermediate', full: 'full', d: 'other_point', e: 'not_sure' })[p.post_om1] ?? ''],
  ['view_concern', 'Any concern about judging policies this way: yes / no / not_sure', (p) => ans(p.post_om_concern_any)],
  ['view_exclude_areas', 'Policy areas that should not be judged on LS: yes / no / not_sure', (p) => ans(p.post_om2)],
  // Time and attention (both arms measured the same way)
  ['activity_minutes', 'Minutes on the game or wiki: end of pre-test to start of post-test', (p) => num(p.activity_minutes)],
  ['activity_away_minutes', 'Minutes with the tab hidden or browser minimised during the activity', (p) => (num(p.tab_hidden_ms) === '' ? '' : Number((p.tab_hidden_ms / 60000).toFixed(1)))],
  ['activity_away_count', 'Times they left the tab during the activity', (p) => num(p.tab_hidden_count)],
  ['pretest_minutes', 'Minutes on the pre-test', (p) => num(p.pre_minutes)],
  ['posttest_minutes', 'Minutes on the post-test', (p) => num(p.post_minutes)],
  ['total_minutes', 'Minutes from starting to finishing the study', (p) => num(p.total_minutes)],
  // Arm-specific (blank in the other arm)
  ['game_terms_won', 'Game: terms won, 0-4', (p) => num(p.game_terms_won)],
  ['wiki_pages_completed', 'Wiki: pages marked complete, 0-9', (p) => num(p.wiki_pages_completed)],
];

// Multi-select 1/0 columns: 0 for anyone who answered the question but didn't tick that option
// (blank if they never reached it). Only options someone ticked get a column.
for (const base of MULTI) {
  const optCols = [...new Set(participants.flatMap((p) => Object.keys(p).filter((k) => k.startsWith(`${base}__`))))];
  for (const p of participants) if (p[base] !== undefined) for (const c of optCols) p[c] ??= 0;
}

function toCsv(list) {
  const empty = (v) => v === null || v === undefined || v === '';
  const cols = [...new Set(list.flatMap((o) => Object.keys(o)))]
    .filter((c) => !c.startsWith('_'))
    // --trim: drop columns with nothing in any row (identity columns always stay)
    .filter((c) => !trim || ['pid', 'mode', 'condition'].includes(c) || list.some((o) => !empty(o[c])));
  const esc = (v) => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [cols.join(','), ...list.map((o) => cols.map((c) => esc(o[c])).join(','))].join('\n');
}

const dir = join('exports', new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19));
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'participants.csv'), toCsv(participants));
writeFileSync(join(dir, 'game_attempts.csv'), toCsv(attempts));
writeFileSync(join(dir, 'game_turns.csv'), toCsv(turns));
writeFileSync(join(dir, 'game_events.csv'), toCsv(events.sort((x, y) => (x.pid < y.pid ? -1 : x.pid > y.pid ? 1 : x.ts_ms - y.ts_ms))));
writeFileSync(join(dir, 'wiki_views.csv'), toCsv(views));
const analysis = participants.map((p) => Object.fromEntries(ANALYSIS.map(([col, , get]) => [col, get(p) ?? ''])));
const keepAll = trim; trim = false; // analysis.csv always has every column, even if empty
writeFileSync(join(dir, 'analysis.csv'), toCsv(analysis));
trim = keepAll;
writeFileSync(join(dir, 'analysis_columns.md'),
  `# analysis.csv columns\n\nOne row per participant in this export. Blank = not answered, not applicable, "Prefer not to say" or "I don't know".\n\n| Column | Meaning |\n|---|---|\n` +
  ANALYSIS.map(([c, d]) => `| \`${c}\` | ${d} |`).join('\n') + '\n');
writeFileSync(join(dir, 'raw.json'), JSON.stringify(rows, null, 2));
writeFileSync(join(dir, 'max_scores.json'), JSON.stringify({ answer_key: KEY.version, ...maxScores() }, null, 2));
console.log(`${liveOnly ? 'Live only. ' : ''}${trim ? 'Empty columns left out. ' : ''}${rows.length} participants, ${attempts.length} game attempts, ${turns.length} turns, ${events.length} game events, ${views.length} wiki views → ${dir}`);
