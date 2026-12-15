# Questionnaire changes

Every change to the pre-/post-test, by version. The version each participant
saw is saved with their answers (`questionnaire_version` in the export), so
answers can always be matched to the wording below.

## q-0.95 (15 Dec 2026, main study draft) – play-test notes (15 Dec)

| Item | Change |
|---|---|
| `lo2_4` (post Q8) | "moves most people’s life satisfaction from 7 to 9, but moves one person’s from 3 to 2. Before the policy, nobody had a life satisfaction lower than 3." Answers unchanged. |
| `numeracy` page (pre) | **Added** the four-item Berlin Numeracy Test (Cokely et al., 2012), word for word: `bnt1` (choir, 25%), `bnt2a` (five-sided die, 30), `bnt2b` (loaded die, 20), `bnt3` (mushrooms, 50%). Number answers with "I don’t know". Scored as `pre_bnt` (0–4) beside `pre_numeracy` (0–3). The intro now asks for answers worked out in the head, with no calculator or pen and paper. Pre-test numbers after Q12 move down by 4. |
| `lo3_4` (post Q12) | The two rises in bold, and the options name the rise: "The rise from 7 to 8 is worth less / the same / more to them". Letters unchanged (a = less, the answer). |

The pre- and post-test confidence questions are the same item (`conf7`, the same 7-point agree scale), shown on the same page in both.

## q-0.94 (15 Dec 2026, main study draft) – supervisor's feedback (15 Dec)

| Item | Change |
|---|---|
| `charts_pre` (pre, page 6) | Intro repeats the reminder: "As before, there is no penalty for a wrong answer or for choosing “I don’t know”." |
| `bi2_self`, `bi2_others` (pre Q17–18) | "at 6/10" → "have a life satisfaction of 6/10" (and the same for 8/10 and 2/10). Values X/Y unchanged. |
| `om1` (post Q17) | Prompt starts "If you had to choose one of these, …". Options unchanged. |
| `om1_explain` (post Q18) | Help no longer suggests reasons ("whose choices should count…"): now "Please say what matters most to you, in your own words." |
| `om_concern` (post Q20) | **Replaced** by `om_concern_any` (Yes / No / Not sure: "Does anything concern you about a government making choices in this way?") and, after Yes only, `om_concern_text` ("Describe what concerns you.", optional). `om_concern` is no longer asked. |
| `om2_explain` (post, after Q21) | Shown only after Yes to `om2` (its policy examples no longer sit under the question), unnumbered, prompt "Which, and why?". |

Follow-up questions use the new `showIf` (only shown after a given answer; unnumbered so numbers don't jump; a hidden follow-up's answer is dropped on save). Because `om_concern_text` and `om2_explain` are now unnumbered, the experience questions after Q21 are numbered two lower than in q-0.93.

## q-0.93 (8 Dec 2026, main study draft) – after the supervisor's play-through (8 Dec)

**Names.** The percentages are out of the names; they stay on the scale only. Names now live in one place (`NAMES` in `src/content/measures.ts`), and questions.ts reads them from there.

| Was (q-0.92) | Now |
|---|---|
| Maximise | Maximise |
| Safety Net | Full Safety Net *(supervisor may prefer "Strong Safety Net": change `NAMES.mwb`)* |
| 61% Maximise / 39% Safety Net | Intermediate Safety Net |
| 72% Maximise / 28% Safety Net | Light Safety Net |

**Items** (ids kept; q-0.92 was only given to the supervisor)

| Item | Change |
|---|---|
| `ls` | **Required** ("Prefer not to say" removed). The information sheet's risk paragraph now says the activity needs an answer and that participants can stop at any time. |
| `lo2_4` (Q8) | "That person was already the worst-off" → "Before the policy, nobody scored lower than 3." (Someone could otherwise already be at 2.) |
| `lo3_methods` (Q10) | Two dummy methods added (V: worth more the higher the person starts; W: only worth anything if it lifts the person above 5), plus "A method may be used more than once, or not at all." The middle row is one measure, Intermediate Safety Net (row value `nfi`, was `between` for both). X/Y/Z keep their meanings. |
| `lo3_4` (Q12) | "For most people, how does a rise from 7 to 8 in their own life satisfaction compare with a rise from 3 to 4?" Options: worth less / the same / more to them (a/b/c, answer still a). Was ambiguous between utility and its slope. |
| `om1` (Q17) | Maximise (`max`) and Full Safety Net (`full`) are now their own options; options in scale order. `d` now means only "Another point on the scale". a, b, c, e unchanged in meaning. |

| `lo3_def` | Right answer paraphrases the taught definition ("the value of a gain in life satisfaction, which can be bigger or smaller depending on how high the person’s score already is") instead of repeating it. Answer still a. |
| `lo4_caution` | Options ask about willingness to take a risk ("Less willing…" is right), so the answer isn't the taught "more cautious" word for word. Answer still c. |
| `lo4_tradeoff` | Now a situation: "A policy gives a big rise to many people in the middle, but drops one person who was already low even lower. Which measure is more likely to rate it as an improvement?" Options name the measures by where their values come from (for others / own lives), not by name, because "Light" vs "Intermediate" gave it away. Answer still b. |
| `lo4_why` | Right answer paraphrases the taught sentence ("people accept less risk of a fall when choosing for others…"); wrong answers are harder ("only counts people below the average", "different life satisfaction data"). Answer still c. |

- **Answer key:** key-0.5 (`lo3_methods` row `nfi`; LO4 explanations updated; all answer letters unchanged).
- **Wiki:** the deciding-for-yourself table no longer says "not knowing where you would fall within it" (`lo4_src`'s option, word for word).

## q-0.92 (7 Dec 2026, main study draft) – measures renamed as points on one scale (supervisor, 7 Dec)

Every measure is now named by where it sits on one scale: *how strongly does it lean towards worse-off people?* 0% = not at all, 100% = only the lowest score counts. The middle two use their real λ′ = (1−λ)/(1+λ).

| Was | Now | Scale |
|---|---|---|
| National Average Life Satisfaction (NALS) | Maximise | 0% |
| Minimum Wellbeing Baseline (MWB) | Safety Net | 100% |
| National Fairness Index (NFI) | 61% Maximise / 39% Safety Net (short: 39% Safety Net) | 39% |
| National Personal Satisfaction (NPS) | 72% Maximise / 28% Safety Net (short: 28% Safety Net) | 28% |

- **Wording only.** Item ids, option values and correct answers are unchanged (q-0.91 was never given to participants), so the answer key stays key-0.4; only the names in its explanations changed.
- Items affected: `lo2_nals`, `lo2_mwb`, `lo2_3`, `lo2_4`, `lo3_methods`, `lo4_src`, `lo4_tradeoff`, `lo4_why`, and the views item listing the measures (its option d now reads "Another point on the scale").
- **Open question:** with the new names, `lo4_tradeoff` can be answered from the labels alone (28% leans less than 39%). Decide whether to keep, reword or drop it before the main study.

## q-0.91 (4 Dec 2026, main study draft) – experience measures (supervisor meeting 4 Dec)

Learning and views items are unchanged; the answer key stays key-0.4.

- **miniPXI (`pxi`, 11 items, game arm only): dropped.** It can't compare the arms (RQ2), and RQ3 uses telemetry.
- **IMI (`imi` grid): perceived competence and perceived choice added back** (both arms, 1–7, rows shuffled with interest/enjoyment), for RQ2b: is the game's learning advantage explained in part by engagement and intrinsic motivation (self-determination theory: choice and competence → interest → learning)?
  - `pc1`–`pc3`: the q-0.8 wording (competence with the *ideas*, not at winning the game, so it means the same in both arms). `pc3` reversed.
  - `ch1`–`ch3`, new: perceived choice adapted to freedom *within* the activity. The IMI's own items ("I believe I had some choice about doing this activity") would measure choosing to take part, and every participant was assigned their activity. `ch3` reversed.
    - `ch1` "I felt free to play the game / read the guide in my own way."
    - `ch2` "I felt like I was doing what I wanted to do while I was playing the game / reading the guide."
    - `ch3` "I felt I had to do things the way the game / guide wanted."
- **Scoring:** `imi_ch` added in `scales.mjs`.
- **Post-test size:** 56 answers in both arms (was 61 game / 50 wiki).

## q-0.9 (3 Dec 2026, main study draft) – after pilots P01–P05

Main-study rebuild, on the `redesign` branch only. Changed items get **new ids**, so pilot and main-study answers never share a column with different meanings. The pilots are still scored with their own key (`answer-key-q0.8.json`, picked automatically by `questionnaire_version`); q-0.9 uses `answer-key.json` (key-0.4).

**Order**
- **Pre-test:** About you → Life satisfaction → Background → **How well could you explain this?** → Numbers → Reading charts → Intuitions → Video games.
- **Post-test:** **How well could you explain this?** → Reading charts → LO2 → LO3 → LO4 → Your views → Experience (UES-SF, IMI, effort; miniPXI game-only, last) → Comments.

**Confidence:** `conf` (1–5 "how well") → `conf7` (1–7 agreement, "I could…"), now asked *before* the questions it refers to, in both tests. The LO2 statement was reworded.

**Pre-test**

| Item | Change |
|---|---|
| `prior_study` | "…formally or informally?"; new option `informal` |
| `n1` | "Which of these is the most likely to happen?"; options "A 1 in … chance" |
| `n3` | Reworded as "A game costs £1…" (same maths, answer still 50) |
| `lo1_1` | Help: "There's no need to calculate it…" (pre and post) |
| `lo1_2` | "…the lowest score that anyone in the society has." (pre and post) |
| `lo1_3` | "In which society are people's life satisfaction scores more spread out, from lowest to highest (more inequality)?" (pre and post) |
| `bi1`, `bi2` | Simplified wording |
| Video games | Now asked in **both** arms |

**Post-test: learning items** (measures named by full game name and acronym only)

| Old (q-0.8) | New (q-0.9) |
|---|---|
| `lo2_1`, `lo2_2` (select all) | `lo2_nals`, `lo2_mwb` (single answer, 3 options) |
| `lo2_3` | Same id and rows; labels now NALS / MWB |
| — | `lo2_4` (new: one person 3→2, most 7→9; Better / Worse / No change per measure) |
| `lo3_1` (4 options) | `lo3_def` (3 options) |
| `lo3_2` (points table, "System") | Same id and answers; plain-text "Method X/Y/Z", rows NALS / MWB / NFI and NPS |
| `lo3_3` (4 options) | Same id and option values (b = gambles); GDP and "how many people" kept, "how happy today" cut |
| — | `lo3_4` (new: each extra point worth less / same / more) |
| `lo4_1a` (veil of ignorance) | Cut |
| `lo4_1b_personal`, `lo4_1b_social` | `lo4_src` (one grid, 3 options) |
| `lo4_2` (own life riskier / safer) | `lo4_caution` ("When deciding for others, most people are… more cautious") |
| `lo4_3` (dilemma), `lo4_4` (A/B value table), `lo4_4c` (free text) | `lo4_tradeoff` (which is more willing to leave one person very low) and `lo4_why` (multiple choice) |
| `lo4_5` (argument matching) | Cut |

**Post-test: views**
- `om1`: options describe each measure; new option `e` "Not sure".
- `om1_explain`: now **required**, with a prompt for what a good answer covers.
- New: `om_agree` (1–7: `bottom`, `fair`) and `om_concern` (optional).
- `om2`: reworded.

**Post-test: experience**
- IMI is now interest/enjoyment only (`ie1`–`ie4`); `pc` and `vu` cut.
- `exp_impact` cut.
- UES-SF, effort and miniPXI unchanged.

**After a test run (3 Dec, same version q-0.9)**
- **Charts:**
  - redrawn in the game's block style (one block = 5 people, two to a row, frown / flat / smile faces; no y-axis, the count is above each column);
  - all counts are multiples of 5;
  - averages now differ by at least 1.6 points (pre A 7.25 vs B 5.65; post 1 7.7 vs 2 5.6; lo2 C 7.6 highest mean, A highest floor).
- **Pre `bi1`:** now "Person A 2→3 vs Person B 8→9: which gain should count for more?" Values kept (a = low starter, b = same, c = high starter, d = not sure).
- **Pre `bi2` (grid):** now two single questions, `bi2_self` and `bi2_others`, with each society described in the options. Export columns are unchanged (`pre_bi2_self`, `pre_bi2_others`).
- **Post `lo3_2`:** renamed `lo3_methods`, with the methods reordered (X = worth more lower down, Y = same everywhere, Z = worst-off only), so the answers aren't X, Y, Z in order.
- **Option orders varied,** so the right answer isn't always first: `lo2_nals` b, `lo2_mwb` c, `lo3_3` b (shown second), `lo4_caution` c, `lo4_tradeoff` b, `lo4_why` c (distractors lengthened).
- **`lo4_src`** social option: "…for a society, not knowing where they'd fall within it".
- **`om_agree`:** new row `total` ("…highest total life satisfaction, regardless of how it is distributed"), which someone who supports utility should disagree with.

**Scores:** post_total (LO2–LO4) is now out of 17 (LO2 6, LO3 6, LO4 5); LO1 is 3.

## q-0.8 (18 Nov 2026, pilot) – after pilot P01

Wording only: no items added or removed, and no answer or scoring changes.

| Item | Was | Now | Why |
|---|---|---|---|
| Pre `lo1_2` and post `lo1_2` (higher floor) | Which society has the higher floor (lowest life satisfaction present)? | Which society has the higher floor? (The floor is the lowest life satisfaction score that anyone in the society has.) | P01 didn't understand "floor". Pre and post kept identical. |
| Pre `bi1` | …by exactly one point. Should that gain count for more if… | …by exactly one point. When a government weighs up its policies, should that gain count for more if… | P01 unsure whose point of view (the politician's or the person's). |
| Pre `gaming_frequency` | How often do you play video games? | How often do you play video games (including games on a phone or tablet)? | P01 asked what counts as a game. |
| Post `lo2_3` | Given these 3 societies, which would be classed as the better one under each approach? | Which of these 3 societies would each approach rank as the best? | P01 found the wording odd. |
| Post `lo4_4c` (Why do they diverge?) | Required | Optional | Forced answers gave junk text. |
| Post `om1_explain` | Required | Optional | Forced answers gave junk text. |

## q-0.7 (16 Nov 2026, pilot)

Version used for pilot P01.