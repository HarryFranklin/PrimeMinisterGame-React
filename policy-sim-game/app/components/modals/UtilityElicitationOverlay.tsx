import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useGame } from '../../context/GameStateContext';
import { track } from '../../client/telemetry';
import GambleScreen, { SLIDE } from '../elicitation/GambleScreen';
import {
  BlockState, GambleBlock, GambleChoice, GambleRecord, LADDER,
  acceptedIndex, acceptedLabel, applyChoice, blockStarted, canUndo, currentGambleIndex, nextRiskIndex, riseWorth, undoLastChoice,
} from '../../utils/ElicitationEngine';
import { ElectionCycle } from '../../utils/types';
import RevealScreen from '../elicitation/RevealScreen';
import CommencingTerm, { COMMENCING_MS } from '../CommencingTerm';
import { DeskStage } from '../desk/CabinetStage';

// Dec 2026: no intro card. The social block opens on the adviser's slide (the
// utility intro hands over to it), the personal block on the survey card.
type Stage = 'gambles' | 'reveal';

/** True if the gamble ended on "both seem equally good". */
const endedEqual = (r: GambleRecord) => r.steps.length > 0 && r.steps[r.steps.length - 1].choice === 'equal';

export default function UtilityElicitationOverlay() {
  const { elicitation, updateElicitation, completeElicitation, playerLS, currentCycle } = useGame();
  // Social block runs before Level 3, personal before Level 4. Fixed on mount
  // so the overlay doesn't change block while it animates out.
  const [block] = useState<GambleBlock>(() =>
    (currentCycle === ElectionCycle.PersonalUtility ? 'personal' : 'social'));
  const [stage, setStage] = useState<Stage>('gambles');
  const finished = useRef(false);
  /** The block is done: "Commencing Term" plays, then the level starts. */
  const [commencing, setCommencing] = useState(false);
  // 1 = forwards (new gamble slides in from the right), -1 = back.
  const direction = useRef(1);

  useEffect(() => {
    track('elicitation_opened', { block, resumed: !!elicitation && blockStarted(elicitation[block]) });
    updateElicitation((prev) => (prev[block].startedAt !== null ? prev
      : { ...prev, [block]: { ...prev[block], startedAt: Date.now() } }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const state = elicitation?.[block];
  const orderIndex = state ? currentGambleIndex(state) : -1;
  const point = state && orderIndex >= 0 ? state.order[orderIndex] : null;

  /** Sends the block's rollup (the one the server stores), then moves on. */
  const finish = (s: BlockState) => {
    if (finished.current) return;
    finished.current = true;
    const record = s.records[s.order[0]];
    const accepted = acceptedIndex(record);
    track('elicitation_completed', {
      block,
      player_ls: playerLS,
      loss_risks: Object.fromEntries(s.order.map((p) => [String(p), s.records[p].lossRisk])),
      accepted_at: accepted === null ? null : acceptedLabel(accepted),
      rise_worth: record.lossRisk === null ? null : riseWorth(record.lossRisk),
      undo_count: s.undoCount,
      dwell_ms: s.startedAt !== null ? Date.now() - s.startedAt : 0,
    });
    setCommencing(true);
    setTimeout(() => completeElicitation(block), COMMENCING_MS);
  };

  // Refreshed after the last answer but before the block was marked done.
  useEffect(() => {
    if (state && stage === 'gambles' && orderIndex === -1 && !state.completed) {
      setStage('reveal');
    }
  }, [state, stage, orderIndex]);

  if (!elicitation || !state) return null;

  const handleChoice = (choice: GambleChoice, ms: number) => {
    direction.current = 1;
    if (point === null) return;
    const record = state.records[point];
    const riskIndex = nextRiskIndex(record);
    if (riskIndex === null) return;

    track('elicitation_gamble_choice', {
      block, point, risk: LADDER[riskIndex], choice, step_index: record.steps.length, time_to_choose_ms: ms,
    });

    const updated = applyChoice(record, choice, ms);
    const next: BlockState = { ...state, records: { ...state.records, [point]: updated } };
    updateElicitation((prev) => ({ ...prev, [block]: next }));

    if (updated.done) {
      track('elicitation_gamble_completed', {
        block, point, order_index: orderIndex, loss_risk: updated.lossRisk ?? 0,
      });
      // Both blocks end on a reveal of the player's answers.
      if (orderIndex === state.order.length - 1) setStage('reveal');
    }
  };

  const handleBack = () => {
    direction.current = -1;
    const undone = undoLastChoice(state);
    if (!undone) return;
    track('elicitation_gamble_undone', { block, point: undone.point, step_index: undone.stepIndex });
    updateElicitation((prev) => ({ ...prev, [block]: undone.state }));
  };

  const socialRecord = elicitation.social.records[elicitation.social.order[0]];
  const ownRecord = state.records[state.order[0]];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.8 }}
      className="fixed inset-0 z-[9999]"
    >
      <DeskStage className="absolute inset-0" dim={block === 'personal'}>
        <AnimatePresence mode="wait" custom={direction.current}>
          <motion.div
            key={`${block}-${stage}-${point ?? ''}`}
            custom={direction.current}
            variants={SLIDE}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="absolute inset-0"
          >
            {stage === 'gambles' && point !== null && (
              <GambleScreen
                block={block}
                record={state.records[point]}
                onChoice={handleChoice}
                onBack={canUndo(state) ? handleBack : undefined}
              />
            )}

            {stage === 'reveal' && (
              <RevealScreen
                block={block}
                social={acceptedIndex(socialRecord)}
                personal={block === 'personal' ? acceptedIndex(ownRecord) : null}
                socialEqual={endedEqual(socialRecord)}
                personalEqual={block === 'personal' && endedEqual(ownRecord)}
                onContinue={() => finish(state)}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </DeskStage>
      <AnimatePresence>{commencing && <CommencingTerm />}</AnimatePresence>
    </motion.div>
  );
}
