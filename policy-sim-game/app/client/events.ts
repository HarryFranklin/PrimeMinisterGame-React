// Canonical telemetry taxonomy.
// Add new events here first, then emit them with track(name, payload).
// Keeping this as a single source of truth makes it easy to see the full
// picture of what's tracked, and gives you type safety when calling track().

export type TelemetryEvent =
  // ---- Setup ----
  | { event: "setup_opened"; payload: {} }
  | {
      event: "setup_submitted";
      payload: {
        prolific_pid: string;
        difficulty_seed: number;
        win_threshold_scalars: Record<string, number>;
        /** Per term: scalar chosen, win rate the random walks got with it, max score, threshold. */
        difficulty?: Record<string, { scalar: number; simulated_win_rate: number; max_score: number; threshold: number; walks: number }>;
      };
    }
  // ---- Session ----
  | { event: "session_started"; payload?: {} }
  | { event: "session_ended"; payload: { duration_ms: number } }

  // ---- Start and end of the game ----
  /** Black "Loading game…" screen (straight after the questionnaire) finished;
   * it started duration_ms earlier. */
  | { event: "loading_finished"; payload: { duration_ms: number } }
  /** Start menu (Prime Minister Game). */
  | { event: "title_screen_shown"; payload: {} }
  | { event: "title_panel_opened"; payload: { panel: "about" | "options" } }
  | { event: "title_panel_closed"; payload: { panel: "about" | "options"; dwell_ms: number } }
  /** Options are placeholders for now (saved and tracked, no effect yet). */
  | { event: "title_option_changed"; payload: { option: string; value: string } }
  // ---- Pause menu (Esc during a term: "Parliament in recess") ----
  | { event: "pause_opened"; payload: { cycle: string; turn: number; via: string } }
  // The "Objective" card beside the nameplate on the desk's top bar
  | { event: "objective_opened"; payload: { cycle: string; turn: number } }
  | { event: "objective_closed"; payload: { cycle: string; turn: number; dwell_ms: number } }
  | { event: "pause_closed"; payload: { cycle: string; turn: number; dwell_ms: number; via: string; tab: string } }
  | { event: "pause_option_changed"; payload: { option: string; value: string } }
  | {

      event: "title_start_clicked";
      /** already_fullscreen: they used the title screen's "Go full screen" before Start game */
      payload: { ms_on_title: number; about_opens: number; options_opens: number; text_speed: string; flashes: string; already_fullscreen: boolean };
    }
  /** Fullscreen: requested by the title screen's "Go full screen" (title), "Start game" (start, only
  *  if not already fullscreen), the in-game "Go full screen" (nudge) or Resume (resume); every switch in/out. */
  | { event: "fullscreen_requested"; payload: { source: "title" | "start" | "nudge" | "resume"; ok: boolean } }
  | { event: "fullscreen_changed"; payload: { fullscreen: boolean } }
  /** "Game complete!" screen after the final debrief. */
  | { event: "game_complete_shown"; payload: {} }
  | { event: "game_complete_continue_clicked"; payload: { dwell_ms: number } }
  /** Utility intro: one of the four curve explanations clicked (steep / slowing / flat / compare). */
  | { event: "utility_explanation_selected"; payload: { explanation: string } }
  /** Utility intro: a citizen (LS 2/4/6/8) picked to see what a +1 is worth to them. */
  | { event: "utility_citizen_selected"; payload: { ls: number } }
  /** Utility intro: "I understand – but where do these come from?" clicked. */
  | { event: "utility_source_question_clicked"; payload: { ms_since_open: number } }
  /** Refresh/close during the game: the browser's "Leave site?" prompt was shown. */
  | { event: "leave_warning_shown"; payload: {} }
  /** Page reloaded part-way through a term attempt (the attempt was restored). */
  | { event: "session_resumed"; payload: { level_id: string | null; turn: number | null; attempt_number: number | null } }

  // ---- Level attempts (a player can retry a level) ----
  | { event: "level_attempt_started"; payload: { level_id: string; attempt_number: number } }
  | {
      event: "level_attempt_ended";
      payload: { level_id: string; attempt_number: number; outcome: "win" | "lose" | "abandoned"; turns_taken: number };
    }

  // ---- Intro / initial load ----
  | { event: "intro_opened"; payload: {} }
  | {
      // Fires when the player clicks the closed envelope to actually open
      // it - distinct from intro_opened (the modal appearing on screen).
      // The gap between the two tells you how long it sat unopened.
      event: "intro_envelope_opened";
      payload: {};
    }
  | {
      event: "intro_text_skipped";
      payload: {
        /** ms elapsed before the skip click */
        elapsed_ms: number;
        /** how far through the text they were (0–100) */
        pct_seen: number;
      };
    }
  | { event: "intro_proceeded"; payload: { dwell_ms: number } }

  // ---- Level select ----
  | { event: "level_select_viewed"; payload: { terms_completed?: number; level_id?: string } }
  | { event: "life_satisfaction_opened"; payload: { source: "baseline" | "asked" | "prefer_not" } }
  | {
      event: "level_select_continue_clicked";
      payload: { level_id: string; dwell_ms: number; opened_details: boolean };
    }
  | {
      /** Player clicked a completed-cycle graph or metric from a previous cycle on the level-select screen */
      event: "level_select_history_explored";
      payload: { source_cycle: string; lens_cycle: string };
    }

  // ---- Briefing (per cycle — fires every time, including retries) ----
  | {
      event: "briefing_opened";
      payload: {
        cycle: string;
        attempt_number: number;
        /** true when the Skip Briefing button is visible (retry) */
        is_retry: boolean;
      };
    }
  | {
      // Fires when the player clicks the closed envelope ("Open Briefing")
      // to actually reveal the mandate text - distinct from briefing_opened
      // (the modal appearing on screen). On a retry, the player may instead
      // hit "Skip Briefing" without this ever firing at all, which is
      // itself useful signal (they didn't even glance at it this time).
      event: "briefing_envelope_opened";
      payload: { cycle: string; attempt_number: number };
    }
  | {
      event: "briefing_metric_definition_clicked";
      payload: { cycle: string; metric_name: string };
    }
  | {
      event: "briefing_text_skipped";
      payload: { cycle: string; elapsed_ms: number; pct_seen: number };
    }
  | {
      event: "briefing_proceeded";
      payload: {
        cycle: string;
        dwell_ms: number;
        /** true if they used the dedicated Skip Briefing button rather than the typewriter skip */
        used_skip_button: boolean;
      };
    }

  // ---- Interaction quality: modals ----
  | { event: "modal_opened"; payload: { modal_id: string; modal_type: string; scrollable: boolean } }
  | {
      event: "modal_closed";
      payload: {
        modal_id: string;
        modal_type: string;
        dwell_ms: number;
        scrollable: boolean;
        max_scroll_pct: number;
      };
    }

  // ---- Interaction quality: dialogue / text ----
  | { event: "dialogue_shown"; payload: { text_id: string; char_count: number } }
  | {
      event: "dialogue_advanced";
      payload: {
        text_id: string;
        char_count: number;
        dwell_ms: number;
        reading_speed_wpm: number;
      };
    }

  // ---- Interaction quality: discoverable mechanics ----
  | {
      event: "tooltip_hovered";
      payload: { tooltip_type: string; tooltip_id: string; turn?: number };
    }
  | {
      // Fires when the player clicks a policy card in the deck to make it
      // their current pick (or clicks it again to deselect it). Distinct
      // from view_details_opened (they opened the details panel on an
      // already-picked policy) and policy_selected (the policy they ended
      // up enacting) - this is "what did they pick as a candidate, and did
      // they change their mind".
      event: "policy_card_selected";
      payload: { turn: number; level_id: string; policy_id: string | null; action: "picked" | "deselected"; via?: "click" | "drag" };
    }
  // Tab switched away (hidden) or back (visible). hidden_ms: how long it was away (on "visible").
  // Inside a term it lands in that attempt's timeline (screens.tab_hidden_*); flow keeps session totals.
  | { event: "tab_visibility_changed"; payload: { state: "hidden" | "visible"; hidden_ms: number | null } }
  | { event: "view_details_opened"; payload: { policy_id: string; turn: number } }
  | {
      event: "view_details_closed";
      payload: {
        policy_id: string;
        turn: number;
        dwell_ms: number;
        // "enacted": the bill was signed (logged as the signature finishes, before the day ends)
        resulting_action: "dismissed" | "picked_same_policy" | "picked_other_policy" | "enacted";
      };
    }

  // ---- Interaction quality: scrollable panels (non-modal) ----
  | { event: "panel_scrolled"; payload: { panel_id: string; max_scroll_pct: number } }

  // ---- Graph / chart interactions ----
  | {
      event: "graph_hovered";
      payload: {
        /** which chart context: "dashboard" | "level_select" | "term_summary" | etc. */
        chart_context: string;
        turn?: number;
      };
    }
  | {
      /** Hovered one bar of the life-satisfaction histogram for at least 250 ms. */
      event: "chart_bin_hovered";
      payload: { chart?: string; bin: number; count: number; dwell_ms: number };
    }
  | {
      /** The "Compare with today" box on the bill preview was ticked or unticked. */
      event: "preview_compare_toggled";
      payload: { on: boolean; policy_id: string; turn: number };
    }
  | {
      /** Hovered one entry of the enacted-policies history for at least 250 ms. */
      event: "enacted_policy_hovered";
      payload: { index: number; policy_id: string | null; enacted_turn: number; dwell_ms: number };
    }

  // ---- Main play: turn lifecycle ----
  | {
      event: "turn_started";
      payload: {
        turn: number; level_id: string; score: number; avg_ls: number; approval?: number;
        /** Turn 1 only: this term's win threshold, best possible score and scalar. */
        target_score?: number; max_score?: number; win_scalar?: number;
      };
    }
  | { event: "tour_step_viewed"; payload: { step: number; step_id: string; steps: number } }
  | { event: "tour_finished"; payload: { completed: boolean; last_step: number; steps: number; total_ms: number } }
  | {
      event: "policy_options_presented";
      payload: { turn: number; level_id: string; options: string[] };
    }
  | {
      event: "policy_selected";
      payload: {
        turn: number;
        level_id: string;
        policy_id: string;
        options_available: string[];
        /** Change in this term's metric each offered policy would have caused. */
        option_effects?: Record<string, number>;
        score_before: number;
        score_after: number;
        avg_ls_before: number;
        avg_ls_after: number;
        approval_before?: number;
        approval_after?: number;
      };
    }
  | {
      event: "turn_completed";
      payload: {
        turn: number;
        level_id: string;
        score: number;
        avg_ls: number;
        approval?: number;
        wellbeing?: number;
        /** ms from turn_started to policy confirm */
        time_on_turn_ms: number;
      };
    }
  | {
      /** After turn 5: did they open the enacted policy history panel, and for how long? */
      event: "enacted_policies_reviewed";
      payload: {
        turn: number;
        policies_viewed: number;
        /** ms spent on the panel before confirming/proceeding */
        dwell_ms: number;
      };
    }
  | {
      event: "hold_press_conference_clicked";
      payload: {
        /** ms between end of turn 5 (score shown) and this click */
        time_after_turn5_ms: number;
        /** Which button: the one in the empty in-tray, or the top bar's. Absent before c50. */
        source?: 'tray' | 'top_bar';
      };
    }

  // ---- Policy impact pop-up ----
  | {
      event: "policy_impact_popup_interacted";
      payload: {
        policy_id: string;
        turn: number;
        /** "hover" | "click" */
        interaction_type: "hover" | "click";
      };
    }

  // ---- Press Conference ----
  | {
      event: "press_conference_started";
      payload: { cycle: string; approval_rating: number };
    }
  | {
      event: "press_q1_answered";
      payload: {
        cycle: string;
        answer_given: string;
        correct: boolean;
        /** ms from question finishing/being skipped to answer click */
        time_to_answer_ms: number;
        text_was_skipped: boolean;
      };
    }
  | {
      event: "press_q2_answered";
      payload: {
        cycle: string;
        answer_given: string;
        correct: boolean;
        time_to_answer_ms: number;
        text_was_skipped: boolean;
        /** true when the player picked a policy they never actually enacted */
        picked_unenacted_policy: boolean;
      };
    }
  | {
      /** Question 3 (Dec 2026): two towns, "which is doing better by your measure?" */
      event: "press_q3_answered";
      payload: {
        cycle: string;
        /** 'A', 'B' or 'same' */
        answer_given: string;
        correct: boolean;
        time_to_answer_ms: number;
        text_was_skipped: boolean;
      };
    }
  | {
      event: "press_conference_completed";
      payload: {
        cycle: string;
        correct_count: number;
        total_score_delta: number;
        final_approval: number;
      };
    }
  // kept for back-compat with existing wiring in useGameEngine
  | {
      event: "press_conference_answered";
      payload: { question_id: string; answer: string; correct: boolean; turn?: number };
    }

  // ---- Term Summary ----
  | {
      event: "term_summary_opened";
      payload: { cycle: string; dwell_ms?: never };
    }
  | {
      event: "term_summary_closed";
      payload: { cycle: string; dwell_ms: number };
    }
  | {
      /** Play button clicked */
      event: "term_summary_timeline_started";
      payload: { cycle: string };
    }
  | {
      /** T1–T5 or Start button used */
      event: "term_summary_timeline_jumped";
      payload: { cycle: string; to_turn: number };
    }
  | {
      /** Timeline reached the final turn (either auto-played or manually jumped to it) */
      event: "term_summary_timeline_completed";
      payload: { cycle: string; was_auto: boolean };
    }
  | { event: "term_summary_timeline_paused"; payload: { cycle: string; at_turn: number } }
  | { event: "term_summary_definition_clicked"; payload: { cycle: string; metric: string } }

  // ---- Verdict ----
  | {
      event: "verdict_shown";
      payload: { cycle: string; won: boolean; approval_rating: number; attempt_number: number };
    }
  | {
      event: "verdict_dwell";
      payload: { cycle: string; won: boolean; dwell_ms: number };
    }
  | {
      event: "verdict_celebrate_clicked";
      payload: { cycle: string };
    }

  // ---- The measure, explained (morning paper p5) ----
  | {
      event: "measure_explainer_opened";
      payload: { cycle: string };
    }
  | {
      event: "measure_explainer_closed";
      payload: { cycle: string; dwell_ms: number };
    }

  // ---- Wellbeing Changes (StagePopulationChange) ----
  | {
      event: "wellbeing_changes_opened";
      payload: { cycle: string };
    }
  | {
      event: "wellbeing_changes_closed";
      payload: { cycle: string; dwell_ms: number };
    }
  | {
      /** The info "note" button clicked */
      event: "wellbeing_note_clicked";
      payload: { cycle: string };
    }

  // ---- Election screens: Continue / Back between the five stages ----
  | {
      event: "election_stage_navigated";
      payload: {
        cycle: string;
        from_stage: string;
        to_stage: string;
        direction: "continue" | "back";
        ms_on_stage: number;
        /** ms between the Continue button unlocking and the click (null = clicked Back before it unlocked) */
        ms_after_unlock: number | null;
      };
    }

  /** Restart Term / Proceed to Next Term / Finish Game / Election Lost - Restart Term clicked. */
  | {
      event: "election_exit_clicked";
      payload: { cycle: string; action: string; won: boolean; attempt_number: number; ms_on_stage: number; ms_after_unlock: number | null };
    }

  // ---- Electorate Feedback ----
  | {
      event: "electorate_feedback_opened";
      payload: { cycle: string };
    }
  | {
      event: "electorate_feedback_closed";
      payload: { cycle: string; dwell_ms: number; policies_clicked: number };
    }
  | { event: "electorate_feedback_policy_clicked"; payload: { cycle: string; policy_id: string; ms_since_open: number } }

  // ---- Academic Debrief ----
  | {
      event: "academic_debrief_opened";
      payload: { cycle: string };
    }
  | {
      event: "academic_debrief_first_interaction";
      payload: { cycle: string; time_to_first_ms: number };
    }
  /** Level 4: "Compare with Level 3" (personal vs social utility) panel. */
  | { event: "lens_compare_opened"; payload: {} }
  | { event: "lens_compare_closed"; payload: { dwell_ms: number } }
  /** End-of-term debrief (Levels 1–2): the player's guess before the reveal. */
  | { event: "academic_debrief_guess"; payload: { cycle: string; guess: string; correct: boolean } }
  /** One "click to reveal" (e.g. the average) on the end-of-term debrief. */
  | { event: "academic_debrief_revealed"; payload: { cycle: string; item: string; ms_since_open: number } }
  /** Continue clicked: how long after the last reveal / after Continue unlocked. */
  | {
      event: "academic_debrief_continue_clicked";
      payload: { cycle: string; dwell_ms: number; ms_after_unlock: number | null; ms_after_last_reveal: number | null };
    }
  | {
      event: "academic_debrief_closed";
      payload: {
        cycle: string;
        dwell_ms: number;
        /** ms between last reveal interaction and clicking proceed */
        idle_before_proceed_ms: number;
      };
    }

  // ---- Level complete ----
  | {
      event: "level_completed";
      payload: { level_id: string; outcome: "win" | "lose"; turns_taken: number; final_score: number };
    }

    // ---- Utility Intervention (post-Rawls) ----
  | {
      event: "utility_intervention_opened";
      payload: { after_cycle: string };
    }
  | {
      event: "utility_scenario_answered";
      payload: {
        scenario_index: number;
        answer_given: string;
        time_to_answer_ms: number;
      };
    }
  | {
      event: "utility_maths_seen";
      payload: {
        scenario_index: number;
        /** ms between answer and seeing the maths explanation */
        time_to_maths_ms: number;
      };
    }
  | {
      event: "utility_graph_animation_awaited";
      payload: {
        scenario_index: number;
        /** ms on the graph screen; did they wait for the animation to finish? */
        dwell_ms: number;
        animation_finished: boolean;
      };
    }
  | {
      event: "utility_demo_replayed";
      payload: {
        scenario_index: number;
        ts: number;
      };
    }
  | {
      event: "utility_objective_subjective_proceeded";
      payload: {
        scenario_index: number;
        /** ms on the objective/subjective comparison screen */
        dwell_ms: number;
      };
    }
  | {
      event: "utility_intervention_completed";
      payload: { total_scenarios: number; dwell_ms: number };
    }
  | {
      /** The "Resume Simulation" button at start of Level 3 */
      event: "utility_resume_clicked";
      payload: { ts: number };
    }

  // ---- Life satisfaction question (start of game) ----
  | {
      event: "life_satisfaction_submitted";
      payload: { ls: number; source: "baseline" | "asked" | "prefer_not"; changed_answer_count: number; dwell_ms: number };
    }

  // ---- Utility elicitation (social block before Level 3, personal before Level 4) ----
  | { event: "elicitation_opened"; payload: { block: "social" | "personal"; resumed: boolean } }
  | {
      event: "elicitation_gamble_choice";
      payload: {
        block: "social" | "personal";
        /** Sure LS; the gamble is between point+2 and point-2. */
        point: number;
        /** Risk of the worse outcome shown at this step, e.g. 0.1 */
        risk: number;
        choice: "A" | "B" | "equal";
        step_index: number;
        time_to_choose_ms: number;
      };
    }
  | {
      event: "elicitation_gamble_undone";
      payload: { block: "social" | "personal"; point: number; step_index: number };
    }
  | {
      event: "elicitation_gamble_completed";
      payload: { block: "social" | "personal"; point: number; order_index: number; loss_risk: number };
    }
  | {
      /** Rollup of one block - this is the one sent to the server. */
      event: "elicitation_completed";
      payload: {
        block: "social" | "personal";
        player_ls: number | null;
        loss_risks: Record<string, number | null>;
        /** Ladder step where option B was accepted ("1 in 10"), or "never". */
        accepted_at: string | null;
        /** Worth of the rise 4->6 with the rise 2->4 worth 1 (from loss_risks). */
        rise_worth: number | null;
        undo_count: number;
        dwell_ms: number;
      };
    }

  // ---- Life satisfaction question (start of game) ----
  | {
      event: "life_satisfaction_submitted";
      payload: { ls: number; source: "baseline" | "asked" | "prefer_not"; changed_answer_count: number; dwell_ms: number };
    }

  // ---- Utility elicitation block (before Level 3) ----
  | { event: "elicitation_opened"; payload: { resumed: boolean } }
  | {
      event: "elicitation_gamble_choice";
      payload: {
        block: "personal" | "social";
        point: number;
        /** Risk of the worse outcome shown at this step, e.g. 0.1 */
        risk: number;
        choice: "A" | "B" | "unsure";
        step_index: number;
        time_to_choose_ms: number;
      };
    }
  | {
      event: "elicitation_gamble_completed";
      payload: { block: "personal" | "social"; point: number; order_index: number; indifference_risk: number; utility: number };
    }
  | {
      event: "elicitation_direct_submitted";
      payload: { weights: number[]; dwell_ms: number };
    }
  | {
      event: "elicitation_comparison_viewed";
      payload: { view: "chart" | "table"; dwell_ms: number };
    }
  | {
      event: "elicitation_text_answered";
      payload: { question: "why_personal_social" | "why_method" | "reflection"; text: string; dwell_ms: number };
    }
  | {
      /** Rollup of the whole block - this is the one sent to the server. */
      event: "elicitation_completed";
      payload: {
        player_ls: number | null;
        own_point: number;
        personal_utilities: Record<string, number | null>;
        social_utilities: Record<string, number | null>;
        direct_weights: number[] | null;
        pu_su_mean_gap: number;
        pu_su_different: boolean;
        su_direct_mean_gap: number | null;
        su_direct_different: boolean | null;
        why_personal_social: string | null;
        why_method: string | null;
        reflection: string | null;
        dwell_ms: number;
      };
    }

  // ---- Cycles 3 & 4: utility table "?" button ----
  | {
      event: "utility_table_help_clicked";
      payload: { cycle: string; turn: number };
    }

    // ---- Reveal (end of each gamble block) ----
  | {
      event: "elicitation_reveal_opened";
      // block 'social': shown after the Level 3 gambles; direction is then the
      // player's social curve against the public's ('higher' = more cautious).
      // block 'personal': direction is the player's answer for themselves against
      // their answer for others ('lower' = less cautious for themselves).
      payload: { block: "social" | "personal"; social_accepted_at: string | null; personal_accepted_at: string | null; direction: string | null };
    }
    
  | { event: "elicitation_reveal_step_selected"; payload: { block: "social" | "personal"; from: number; to: number } }
  | { event: "elicitation_reveal_closed"; payload: { block: "social" | "personal"; dwell_ms: number } }

  // ---- Post-game ----
  | {
      event: "postgame_finish_clicked";
      payload: {
        /** ms after completing 4th level until clicking "Finish Game" */
        time_after_level4_ms: number;
      };
    }
  | {
      event: "postgame_replay_clicked";
      payload: {};
    }

  // ---- Cycle lifecycle ----
  // Fires on whichever exit button actually ends the cycle attempt:
  // Restart Term (lost, retries left), Proceed to Next Term (won), or
  // Finish Game (won final cycle). This is the trigger derive.ts listens
  // for to compute and emit the cycle_summary rollup.
  | {
      event: "cycle_ended";
      payload: {
        cycle: string;
        outcome: "won" | "lost_retry" | "lost_final";
        /** Did the election verdict say they won (approval >= 51%)? */
        won?: boolean;
        /** Which button ended it: Restart Term, Proceed to Next Term, Finish Game. */
        exit?: "restart" | "next_term" | "finish_game";
        approval?: number;
        /** This attempt's term points (utils/points.ts). */
        points?: { approval: number; reelected: number; perfect: number; press: number; pressBonus: number; total: number };
        /** Whether this attempt is the one that counts (the better of two after a retry). */
        points_counted?: boolean;
      };
    }

  // ---- Final Debrief ----
  | {
      event: "final_debrief_opened";
      payload: { dwell_ms?: never };
    }
  | {
      event: "final_debrief_submitted";
      payload: { best_metric: string; best_society: string };
    }
  | {
      event: "final_debrief_lens_changed";
      payload: { lens: string };
    }
  | {
      /** "Compare the countries" on the final debrief: a feature drawn on all four charts. */
      event: "final_debrief_feature_shown";
      payload: { feature: 'average' | 'worst_off' | 'spread' | 'none' };
    }
  | {
      event: "final_debrief_definition_toggled";
      payload: { cycle: string; open: boolean };
    }
  | {
      /** Final debrief: moved to another page (v2, Dec 2026: 1–4 = the terms, 5 = all four), with
       *  the page left and the time spent on it. */
      event: "final_debrief_page_changed";
      payload: { page: number; from: number; dwell_ms: number };
    }
  | {
      /** Page 2: a signed bill's four verdicts opened or closed. */
      event: "final_debrief_bill_opened";
      payload: { cycle: string; policy_id: string; open: boolean };
    }
  | {
      event: "final_debrief_celebrate_clicked";
      payload: {};
    }
  | {
      event: "final_debrief_closed";
      payload: { dwell_ms: number };
    };

// Note: Layer 0 (raw) and Layer 1 (derived) events are NOT part of this union.
// They're emitted via trackRaw()/trackDerived() in telemetry.ts with loose
// string typing on purpose — see rawCapture.ts and derive.ts.

export type TelemetryEventName = TelemetryEvent["event"];
export type PayloadFor<N extends TelemetryEventName> = Extract<TelemetryEvent, { event: N }>["payload"];