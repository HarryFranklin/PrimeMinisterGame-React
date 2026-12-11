import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { Respondent, ElectionCycle, Policy, TurnHistory, GamePhase, TurnLedger, CompletedRun, CycleLedger } from '../utils/types';
import { loadPopulation, getONSBaselineLS } from '../utils/dataLoader';
import { WelfareMetrics } from '../utils/WelfareMetrics';
import { PolicyEngine } from '../utils/PolicyEngine';
import { MAOEngine } from '../utils/MAOEngine';
import { availablePolicies } from '../data/policies';
import { MetricsEngine } from '../utils/MetricsEngine';
import { pollError } from '../utils/polls';
import { useSaveGame } from './useSaveGame';
import { DifficultyEngine } from '../utils/DifficultyEngine'; 
import { track, setParticipantData, setContext, startLevelAttempt, startTimer, stopTimer } from '../client/telemetry';
import { ElicitationState, GambleBlock, createElicitationState, ELICITATION_ENABLED } from '../utils/ElicitationEngine';
import { getStudyState } from '@study';
import { termPoints } from '../utils/points';
import { FRAMEWORK_RULES, TURNS_PER_CYCLE } from '../utils/frameworkRules';


import { takePendingStart, type PendingStart } from '../utils/pendingStart';
const PENDING_DEBRIEF_KEY = 'pending_debrief_v1';

const calculateAverage = (pop: Respondent[]): number => {
  return pop.length > 0 ? pop.reduce((sum, r) => sum + r.currentLS, 0) / pop.length : 0;
};

// Helper function to append the current metrics of all citizens into their ledgers
const recordTurnState = (pop: Respondent[], cycle: ElectionCycle, turn: number, policyId: string | null, policyName: string | null): Respondent[] => {
  const allLS = pop.map(p => p.currentLS);
  const multipliers = WelfareMetrics.getPopulationCurveMultipliers(allLS);

  return pop.map(p => {
    const pu = WelfareMetrics.getCycleUtility(p, ElectionCycle.PersonalUtility, pop.length, allLS, multipliers);
    const su = WelfareMetrics.getCycleUtility(p, ElectionCycle.SocietalUtility, pop.length, allLS, multipliers);
    
    const record: TurnLedger = { turn, policyId, policyName, ls: p.currentLS, personalUtility: pu, societalUtility: su };
    
    const newLedger = [...p.historicalLedger];
    const cycleIndex = newLedger.findIndex(l => l.cycle === cycle);
    
    if (cycleIndex >= 0) {
      newLedger[cycleIndex] = { ...newLedger[cycleIndex], turns: [...newLedger[cycleIndex].turns, record] };
    } else {
      newLedger.push({ cycle, turns: [record] });
    }
    
    return { ...p, historicalLedger: newLedger };
  });
};

export function useGameEngine(setActiveTab?: (tab: any) => void) {
  const [population, setPopulation] = useState<Respondent[]>([]);
  const [initialPopulation, setInitialPopulation] = useState<Respondent[]>([]);
  const [baselinePopulation, setBaselinePopulation] = useState<Respondent[]>([]);
  const [selectedPolicy, setSelectedPolicy] = useState<Policy | null>(null);
  const [pulsePolicy, setPulsePolicy] = useState(false);
  const [yAxisMax, setYAxisMax] = useState(100);
  const [hasSeenUtilityIntervention, setHasSeenUtilityIntervention] = useState(false);
  // Player's own life satisfaction (asked at the start) and their answers to
  // the utility elicitation block (before Level 3).
  const [playerLS, setPlayerLS] = useState<number | null>(null);
  const [elicitation, setElicitation] = useState<ElicitationState | null>(null);

  const [participantId, setParticipantId] = useState<string>('');
  const [difficultySeed, setDifficultySeed] = useState<number>(0);
  const [winScalars, setWinScalars] = useState<Record<ElectionCycle, number>>({} as any);
  const [gamePhase, setGamePhase] = useState<GamePhase>(GamePhase.Setup);
  const [isCalculating, setIsCalculating] = useState(false);
  const [calcProgress, setCalcProgress] = useState(0);
  
  const isAgendaUnlocked = gamePhase === GamePhase.Playing;
  
  const [currentTurn, setCurrentTurn] = useState(1);
  const [currentCycle, setCurrentCycle] = useState<ElectionCycle>(ElectionCycle.Benthamite);
  const [cycleAttempts, setCycleAttempts] = useState(1);
  const [isEnacting, setIsEnacting] = useState(false);
  const [lastTurnSummary, setLastTurnSummary] = useState<{ policyName: string; scoreBefore: number; scoreAfter: number; turn: number } | null>(null);
  const [pressConferenceModifier, setPressConferenceModifier] = useState(0);
  /** Press conference answers right this term (for term points). */
  const [pressCorrect, setPressCorrect] = useState(0);
  /** A term's first attempt, kept while its optional retry is played: the
   * better of the two attempts is the one that counts (utils/points.ts). */
  const [retryStash, setRetryStash] = useState<Partial<Record<ElectionCycle, CompletedRun>>>({});
  const [isParliamentDissolved, setIsParliamentDissolved] = useState(false);
  const [history, setHistory] = useState<TurnHistory[]>([]);
  const [cycleSchedule, setCycleSchedule] = useState<Policy[][]>([]);
  const [cycleMAO, setCycleMAO] = useState<number>(0);
  const [currentDeck, setCurrentDeck] = useState<Policy[]>([]);
  const [optimalPath, setOptimalPath] = useState<Policy[]>([]);
  
  const [completedRuns, setCompletedRuns] = useState<CompletedRun[]>([]);
  const [dpmConsulted, setDpmConsultedState] = useState<Record<string, boolean>>({});

  const setDpmConsulted = useCallback((id: string, value: boolean) => {
    setDpmConsultedState(prev => ({ ...prev, [id]: value }));
  }, []);

  const resetDpmConsulted = useCallback(() => {
    setDpmConsultedState({});
  }, []);

  const startCycle = useCallback((cycle: ElectionCycle) => {
    let freshPop: Respondent[] = loadPopulation().map(p => ({
      ...p,
      currentLS: getONSBaselineLS(p.id),
      historicalLedger: [] as CycleLedger[]
    }));
    
    freshPop = recordTurnState(freshPop, cycle, 1, null, 'Took Office');

    const schedule = MetricsEngine.generateCycleSchedule(cycle, availablePolicies, TURNS_PER_CYCLE, difficultySeed);
    setCycleSchedule(schedule);

    const maoResult = MAOEngine.calculateMAO(freshPop, schedule, cycle, MetricsEngine.getMetricScore);
    setCycleMAO(maoResult.maxScore);
    setOptimalPath(maoResult.optimalPath);

    const levelId = ElectionCycle[cycle];
    startLevelAttempt(levelId); 
    setContext({ levelId, turn: 1 });
    setCurrentDeck(schedule[0]);
    setCurrentTurn(1);
    setCurrentCycle(cycle);
    setIsParliamentDissolved(false);
    setHistory([{ turn: 1, enactedPolicyId: null, enactedPolicyName: 'Took Office', lsAverage: calculateAverage(freshPop), metricScore: MetricsEngine.getMetricScore(freshPop, cycle) }]);
    setSelectedPolicy(null);
    setYAxisMax(100);
    setLastTurnSummary(null);
    setPressConferenceModifier(0);
    setPressCorrect(0);
    resetDpmConsulted();
    
    setPopulation(freshPop);
    setInitialPopulation(freshPop);
    setBaselinePopulation(freshPop);
    
    setGamePhase(GamePhase.Briefing);
  }, [resetDpmConsulted, difficultySeed]);

  const handleSaveLoad = useCallback((parsed: any) => {
    // A save left on this device by a different participant: ignore it and
    // start this participant's game from setup.
    const studyPid = getStudyState().session?.pid;
    if (studyPid && parsed.participantId && parsed.participantId !== studyPid) {
      setGamePhase(GamePhase.Setup);
      return;
    }
    // Same participant after a refresh: re-attach their ID and difficulty to
    // telemetry (previously lost on reload).
    if (parsed.participantId && parsed.winScalars && Object.keys(parsed.winScalars).length > 0) {
      setParticipantData(parsed.participantId, parsed.difficultySeed || 0, parsed.winScalars);
    }
    setPopulation(parsed.population);
    setInitialPopulation(parsed.initialPopulation);
    setBaselinePopulation(parsed.baselinePopulation || parsed.initialPopulation);
    setCurrentTurn(parsed.currentTurn);
    setCurrentCycle(parsed.currentCycle);
    setCycleAttempts(parsed.cycleAttempts);
    setHistory(parsed.history);
    setCycleSchedule(parsed.cycleSchedule);
    setCycleMAO(parsed.cycleMAO);
    setCurrentDeck(parsed.currentDeck);
    setOptimalPath(parsed.optimalPath);
    setIsParliamentDissolved(parsed.isParliamentDissolved || false);
    if (!parsed.winScalars || Object.keys(parsed.winScalars).length === 0) {
      setGamePhase(GamePhase.Setup);
    } else {
      setGamePhase(parsed.gamePhase || GamePhase.Intro);
    }
    setCompletedRuns(parsed.completedRuns || []);
    setHasSeenUtilityIntervention(parsed.hasSeenUtilityIntervention || false);
    setParticipantId(parsed.participantId || '');
    setDifficultySeed(parsed.difficultySeed || 0);
    setWinScalars(parsed.winScalars || {});
    setPlayerLS(parsed.playerLS ?? null);
    setElicitation(parsed.elicitation ?? null);
    setPressConferenceModifier(parsed.pressConferenceModifier ?? 0);
    setPressCorrect(parsed.pressCorrect ?? 0);
    setRetryStash(parsed.retryStash ?? {});
}, []);

  const handleSaveError = useCallback(() => {
    setGamePhase(GamePhase.Setup); 
  }, []);

  // Setup starts by itself on load (SetupTab), at the same moment as the saved
  // game is restored. After a refresh the save wins: setup must not run (and,
  // if already running, must not then reset the game to the intro).
  const gamePhaseRef = useRef(gamePhase);
  gamePhaseRef.current = gamePhase;
  const setupStarted = useRef(false);

  const handleSetupComplete = async (id: string) => {
    if (setupStarted.current) return; // React dev mode mounts twice
    setupStarted.current = true;
    const loadStart = Date.now();
    setIsCalculating(true);
    setCalcProgress(0);

    // Let the 1-second loading bar run before the heavy difficulty calculation
    // starts (the calculation briefly blocks the page). This wait also lets a
    // saved game be restored first after a refresh.
    await new Promise(resolve => setTimeout(resolve, 1000));
    if (gamePhaseRef.current !== GamePhase.Setup) {
      // A saved game was restored meanwhile.
      setupStarted.current = false;
      setIsCalculating(false);
      return;
    }
    setParticipantId(id);

    const numericSeed = id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    setDifficultySeed(numericSeed);

    const initialPop = loadPopulation();
    const difficulty: Record<string, { scalar: number; simulated_win_rate: number; max_score: number; threshold: number; walks: number }> = {};
    const scalars = await DifficultyEngine.calculateDynamicScalars(numericSeed, initialPop, 500, setCalcProgress, (cycle, d) => {
      difficulty[ElectionCycle[cycle]] = d; // keyed by term name, e.g. "Benthamite"
    });
    if (gamePhaseRef.current !== GamePhase.Setup) {
      setupStarted.current = false;
      setIsCalculating(false);
      return;
    }
    setWinScalars(scalars);

    // 1. Lock the data into global telemetry state
    setParticipantData(id, numericSeed, scalars);

    // 2. Track the submission (this instantly fires the networkSink /participant update!)
    track("setup_submitted", { 
      prolific_pid: id,
      difficulty_seed: numericSeed, 
      win_threshold_scalars: scalars,
      difficulty,
    });

    // The difficulty calculation doubles as the "Loading game…" screen; keep it
    // up for at least 2.5 s so the switch from the questionnaire feels deliberate.
    const MIN_LOADING_MS = 2500;
    const elapsed = Date.now() - loadStart;
    if (elapsed < MIN_LOADING_MS) await new Promise(resolve => setTimeout(resolve, MIN_LOADING_MS - elapsed));
    track("loading_finished", { duration_ms: Date.now() - loadStart });

    setIsCalculating(false);
    setGamePhase(GamePhase.Title);
  };

  const gameStateSnapshot = useMemo(() => ({
    population, initialPopulation, baselinePopulation,
    currentTurn, currentCycle, cycleAttempts, history,
    cycleSchedule, cycleMAO, currentDeck, optimalPath,
    isParliamentDissolved, gamePhase, completedRuns, hasSeenUtilityIntervention,
    participantId, difficultySeed, winScalars, playerLS, elicitation,
    pressConferenceModifier, pressCorrect, retryStash
  }), [population, initialPopulation, baselinePopulation, currentTurn, currentCycle, 
    cycleAttempts, history, cycleSchedule, cycleMAO, currentDeck, optimalPath, isParliamentDissolved, 
    gamePhase, completedRuns, hasSeenUtilityIntervention, participantId, difficultySeed, winScalars,
    playerLS, elicitation, pressConferenceModifier, pressCorrect, retryStash]);

  const { wipeSave } = useSaveGame(gameStateSnapshot, handleSaveLoad, handleSaveError);

  const previewPopulation = useMemo(() => {
    if (!selectedPolicy) return population;
    return PolicyEngine.applyPolicy(population, selectedPolicy);
  }, [population, selectedPolicy]);

  const generateHistogramData = useCallback((targetPopulation: Respondent[]) => {
    return Array.from({ length: 11 }, (_, i) => {
      const peopleInBar = targetPopulation.filter(r => Math.round(r.currentLS) === i);
      return { name: i, count: peopleInBar.length };
    });
  }, []);

  const currentHistogramData = useMemo(() => generateHistogramData(population), [population, generateHistogramData]);
  const previewHistogramData = useMemo(() => generateHistogramData(previewPopulation), [previewPopulation, generateHistogramData]);

  // The chart's scale (and so its block size) is fixed for the whole term: set
  // from the term's starting country, never grown mid-term (Dec 2026). A column
  // that outgrows it is drawn to the top and labelled with its real count.
  useEffect(() => {
    const maxStart = Math.max(...generateHistogramData(initialPopulation).map(d => d.count), 0);
    setYAxisMax(Math.max(100, Math.ceil(maxStart / 20) * 20));
  }, [initialPopulation, currentCycle, cycleAttempts, generateHistogramData]);

  const initialMetricScore = useMemo(() => MetricsEngine.getMetricScore(initialPopulation, currentCycle), [initialPopulation, currentCycle]);
  const turnMetricScore = useMemo(() => MetricsEngine.getMetricScore(population, currentCycle), [population, currentCycle]);
  const currentMetricScore = useMemo(() => MetricsEngine.getMetricScore(previewPopulation, currentCycle), [previewPopulation, currentCycle]);
  
  const turnApprovalRating = useMemo(() => {
    const base = WelfareMetrics.calculateApprovalRating(turnMetricScore, cycleMAO, winScalars[currentCycle]);
    return Math.max(0, Math.min(100, base + pressConferenceModifier));
  }, [turnMetricScore, cycleMAO, currentCycle, pressConferenceModifier]);

  /** This term's win target: the participant's calibrated threshold, the same one the polls and
   * the election use. Every screen that shows a target must use this, not the framework's default
   * scalar (FRAMEWORK_RULES[...].winThresholdScalar), or "Target reached" and the polls disagree. */
  const cycleTargetScore = useMemo(
    () => cycleMAO * (winScalars[currentCycle] ?? FRAMEWORK_RULES[currentCycle].winThresholdScalar),
    [cycleMAO, winScalars, currentCycle],
  );

  /** Public approval for a given metric score this term (as shown in the HUD). */
  const approvalFor = (score: number) => {
    const base = WelfareMetrics.calculateApprovalRating(score, cycleMAO, winScalars[currentCycle]);
    return Math.round(Math.max(0, Math.min(100, base + pressConferenceModifier)) * 10) / 10;
  };

  /** This term's poll error (see utils/polls.ts): fixed for the term, new when it's played again,
  *  and different for each participant (their study ID is part of the seed). */
  const termPollError = useMemo(
    () => pollError(`${getStudyState().session?.pid ?? 'local'}-${currentCycle}-${cycleAttempts}-${cycleMAO.toFixed(4)}`),
    [currentCycle, cycleAttempts, cycleMAO],
  );

  /** What each of the offered policies would do to this term's metric, so the
   * export can tell whether the player picked the best one available. */
  const optionEffectsFor = (pop: Respondent[], deck: typeof currentDeck) => {
    const base = MetricsEngine.getMetricScore(pop, currentCycle);
    const effects: Record<string, number> = {};
    for (const p of deck.slice(0, 4)) {
      effects[p.id] = Math.round((MetricsEngine.getMetricScore(PolicyEngine.applyPolicy(pop, p), currentCycle) - base) * 10000) / 10000;
    }
    return effects;
  };

  const applyPressConferenceDelta = useCallback((delta: number) => {
    setPressConferenceModifier(prev => prev + delta);
    // A right answer raises approval (StagePressConference's SCORE_DELTA)
    if (delta > 0) setPressCorrect(prev => prev + 1);
  }, []);

  const handleNavigateToPolicy = useCallback(() => {
    if (setActiveTab) setActiveTab('legislative');
    setPulsePolicy(true);
    setTimeout(() => setPulsePolicy(false), 1500);
  }, [setActiveTab]);

  const handleApplyPolicy = () => {
    if (!selectedPolicy || isEnacting) return;

    const timeOnTurnMs = stopTimer('turn_active');

    const enactedTurn = currentTurn;
    const enactedPolicy = selectedPolicy;
    const levelId = ElectionCycle[currentCycle];
    const nextPop = recordTurnState(previewPopulation, currentCycle, enactedTurn + 1, enactedPolicy.id, enactedPolicy.policyName);
    const scoreBefore = MetricsEngine.getMetricScore(population, currentCycle);
    const scoreAfter = MetricsEngine.getMetricScore(nextPop, currentCycle);
    const populationBefore = calculateAverage(population);
    const populationAfter = calculateAverage(nextPop);

    track("policy_selected", {
      turn: enactedTurn,
      level_id: levelId,
      policy_id: enactedPolicy.id,
      options_available: currentDeck.slice(0, 4).map(p => p.id),
      option_effects: optionEffectsFor(population, currentDeck),
      score_before: scoreBefore,
      score_after: scoreAfter,
      avg_ls_before: populationBefore,
      avg_ls_after: populationAfter,
      approval_before: approvalFor(scoreBefore),
      approval_after: approvalFor(scoreAfter),
    });
    track("turn_completed", {
      turn: enactedTurn,
      level_id: levelId,
      score: scoreAfter,
      avg_ls: populationAfter,
      approval: approvalFor(scoreAfter),
      time_on_turn_ms: timeOnTurnMs,
    });

    setIsEnacting(true);

    setTimeout(() => {
      setLastTurnSummary({ policyName: enactedPolicy.policyName, scoreBefore, scoreAfter, turn: enactedTurn });
      setPopulation(nextPop);

      setHistory(prev => [...prev, {
        turn: enactedTurn + 1,
        enactedPolicyId: enactedPolicy.id,
        enactedPolicyName: enactedPolicy.policyName,
        lsAverage: calculateAverage(previewPopulation),
        metricScore: scoreAfter
      }]);

      const updatedSchedule = cycleSchedule.map((deck, idx) =>
        idx >= enactedTurn ? deck.filter(p => p.id !== enactedPolicy.id) : deck
      );
      setCycleSchedule(updatedSchedule);

      if (enactedTurn < TURNS_PER_CYCLE) {
        const nextTurn = enactedTurn + 1;
        setCurrentDeck(updatedSchedule[enactedTurn]);
        setCurrentTurn(nextTurn);
        setContext({ turn: nextTurn });
        track("turn_started", { turn: nextTurn, level_id: levelId, score: scoreAfter, avg_ls: populationAfter, approval: approvalFor(scoreAfter) });
        track("policy_options_presented", { turn: nextTurn, level_id: levelId, options: updatedSchedule[enactedTurn].slice(0, 4).map(p => p.id) });
        startTimer('turn_active');
      } else {
        setIsParliamentDissolved(true);
        startTimer('after_final_turn');
      }

      setSelectedPolicy(null);
      setIsEnacting(false);
    }, 800);
  };

  const handleBriefingAcknowledged = useCallback(() => {
    const levelId = ElectionCycle[currentCycle];
    setContext({ levelId, turn: 1 });
    const startScore = MetricsEngine.getMetricScore(population, currentCycle);
    track("turn_started", {
      turn: 1,
      level_id: levelId,
      score: startScore,
      avg_ls: calculateAverage(population),
      approval: approvalFor(startScore),
      target_score: cycleMAO * winScalars[currentCycle],
      max_score: cycleMAO,
      win_scalar: winScalars[currentCycle],
    });
    track("policy_options_presented", {
      turn: 1,
      level_id: levelId,
      options: currentDeck.slice(0, 4).map(p => p.id),
    });
    startTimer('turn_active');
    setGamePhase(GamePhase.Playing);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentCycle, population, currentDeck, cycleMAO, winScalars, pressConferenceModifier]);

  const handleFaceElectorate = useCallback((source: 'tray' | 'top_bar' = 'top_bar') => {
    // This must only ever fire once the 5-turn cycle is genuinely finished.
    // Without this guard, if anything calls it early - a stray click on a
    // dashboard element behind a modal, a stale/delayed call firing at the
    // wrong moment - the game drops straight into the Election screen for
    // a cycle that's barely been played, with a near-empty term summary
    // that can't be continued (exactly the "hard locked" symptom).
    if (!isParliamentDissolved) return;
    // 0 if the page was refreshed after the last turn (timer lost).
    track("hold_press_conference_clicked", { time_after_turn5_ms: stopTimer('after_final_turn'), source });
    setLastTurnSummary(null);
    setGamePhase(GamePhase.Election);
  }, [isParliamentDissolved]);

  /** This attempt's result, as kept on the level select. */
  const buildRun = useCallback((): CompletedRun => ({
    cycle: currentCycle,
    // Level select and the final debrief only need each citizen's final LS and
    // utilities, so the turn-by-turn ledger is dropped (~240 KB per term in
    // the browser save).
    finalPopulation: population.map(p => ({ ...p, historicalLedger: [] })),
    finalScore: turnMetricScore,
    targetScore: cycleMAO * winScalars[currentCycle],
    approvalRating: turnApprovalRating,
    enactedLegislation: [...history],
    points: termPoints(turnApprovalRating, pressCorrect),
    attempt: cycleAttempts,
  }), [currentCycle, population, turnMetricScore, cycleMAO, winScalars, turnApprovalRating, history, pressCorrect, cycleAttempts]);

  /** The optional retry (one per term, win or lose): the first attempt is kept
   * so the better of the two can count. */
  const handleResetCycle = useCallback((outcome: "win" | "lose" = "lose") => {
    const run = buildRun();
    setRetryStash(prev => ({ ...prev, [currentCycle]: run }));

    // Fire the cycle_ended telemetry ONLY once the cycle is truly concluded
    track("cycle_ended", { 
      cycle: ElectionCycle[currentCycle], 
      outcome: outcome === 'win' ? 'won' : 'lost_retry',
      won: turnApprovalRating >= 51,
      exit: "restart",
      approval: Math.round(turnApprovalRating * 10) / 10,
      points: run.points,
      points_counted: false,
    });

    track("level_attempt_ended", {
      level_id: ElectionCycle[currentCycle],
      attempt_number: cycleAttempts,
      outcome,
      turns_taken: currentTurn,
    });
    wipeSave();
    startCycle(currentCycle);
    setCycleAttempts(prev => prev + 1);
  }, [currentCycle, currentTurn, cycleAttempts, wipeSave, startCycle, turnApprovalRating, buildRun]);

  const jumpToCycle = (cycle: ElectionCycle) => {
    wipeSave();
    startCycle(cycle);
    setCycleAttempts(1);
  };

  /** True when starting this level first opens the utility intro or a gamble
   * block (Levels 3 and 4), rather than the term itself. The level select then
   * skips its "Commencing Term" fade; the gambles play it at their end instead. */
  const levelOpensWithIntermission = useCallback((cycle: ElectionCycle) => {
    if (playerLS === null) return false;
    if (cycle === ElectionCycle.SocietalUtility && !hasSeenUtilityIntervention) return true;
    const block: GambleBlock | null =
      cycle === ElectionCycle.SocietalUtility ? 'social'
        : cycle === ElectionCycle.PersonalUtility ? 'personal' : null;
    return ELICITATION_ENABLED && block !== null && !elicitation?.[block].completed;
  }, [playerLS, hasSeenUtilityIntervention, elicitation]);

    const startLevel = useCallback((cycle: ElectionCycle) => {

    // Ask the player's own LS once, after their first "Begin Term".
    if (playerLS === null) {
      setCurrentCycle(cycle);
      setGamePhase(GamePhase.LifeSatisfaction);
      return;
    }

    // First time into Level 3: the utility intro, then the social gamble
    // block (completeUtilityIntro moves on to it).
    if (cycle === ElectionCycle.SocietalUtility && !hasSeenUtilityIntervention) {
      setCurrentCycle(cycle);
      setGamePhase(GamePhase.UtilityIntervention);
      return;
    }

    // Social block before Level 3, personal block before Level 4
    // (completeElicitation starts the level).
    const block: GambleBlock | null =
      cycle === ElectionCycle.SocietalUtility ? 'social'
        : cycle === ElectionCycle.PersonalUtility ? 'personal' : null;
    if (ELICITATION_ENABLED && block && !elicitation?.[block].completed) {
      setCurrentCycle(cycle);
      if (!elicitation) setElicitation(createElicitationState(difficultySeed));
      setGamePhase(GamePhase.UtilityElicitation);
      return;
    }

    startCycle(cycle);
    setCycleAttempts(1);
  }, [startCycle, hasSeenUtilityIntervention, elicitation, playerLS, difficultySeed]);

  const handleLifeSatisfactionSubmit = useCallback((ls: number) => {
       setPlayerLS(ls);
       startCycle(currentCycle);
       setCycleAttempts(1);
     }, [startCycle, currentCycle]);

  const updateElicitation = useCallback((updater: (prev: ElicitationState) => ElicitationState) => {
    setElicitation(prev => (prev ? updater(prev) : prev));
  }, []);

    const completeElicitation = useCallback((block: GambleBlock) => {
    setElicitation(prev => (prev ? { ...prev, [block]: { ...prev[block], completed: true } } : prev));
    startCycle(block === 'social' ? ElectionCycle.SocietalUtility : ElectionCycle.PersonalUtility);
    setCycleAttempts(1);
  }, [startCycle]);

  /** End of the utility intro: on to the social gamble block, or straight
   * into Level 3 if it's already done (or switched off). */
  const completeUtilityIntro = useCallback(() => {
    setHasSeenUtilityIntervention(true);
    if (ELICITATION_ENABLED && !elicitation?.social.completed) {
      if (!elicitation) setElicitation(createElicitationState(difficultySeed));
      setGamePhase(GamePhase.UtilityElicitation);
      return;
    }
    startCycle(ElectionCycle.SocietalUtility);
    setCycleAttempts(1);
  }, [elicitation, difficultySeed, startCycle]);

    /** Test/dev only: four made-up terms, then straight to the final debrief (so it can be
   * checked without playing through). Each turn signs the best of that turn's four bills for
   * the term's measure; Term 4 signs the worst, so one term is lost. Nothing is saved. */
  const jumpToFinalDebrief = useCallback(() => {
    const cycles = [ElectionCycle.Benthamite, ElectionCycle.Rawlsian, ElectionCycle.SocietalUtility, ElectionCycle.PersonalUtility];
    const runs: CompletedRun[] = cycles.map((cycle, t) => {
      let pop: Respondent[] = loadPopulation().map(p => ({ ...p, currentLS: getONSBaselineLS(p.id), historicalLedger: [] as CycleLedger[] }));
      const startScore = MetricsEngine.getMetricScore(pop, cycle);
      const history: TurnHistory[] = [{ turn: 1, enactedPolicyId: null, enactedPolicyName: 'Took Office', lsAverage: calculateAverage(pop), metricScore: startScore }];
      MetricsEngine.generateCycleSchedule(cycle, availablePolicies, TURNS_PER_CYCLE, difficultySeed).forEach((hand, k) => {
        const ranked = hand
          .map(p => ({ p, s: MetricsEngine.getMetricScore(PolicyEngine.applyPolicy(pop, p), cycle) }))
          .sort((a, b) => b.s - a.s);
        const pick = (t === 3 ? ranked[ranked.length - 1] : ranked[0]).p;
        pop = PolicyEngine.applyPolicy(pop, pick);
        history.push({ turn: k + 2, enactedPolicyId: pick.id, enactedPolicyName: pick.policyName, lsAverage: calculateAverage(pop), metricScore: MetricsEngine.getMetricScore(pop, cycle) });
      });
      const finalScore = MetricsEngine.getMetricScore(pop, cycle);
      const won = t !== 3;
      return {
        cycle, finalPopulation: pop, finalScore,
        targetScore: won ? finalScore - 0.02 : finalScore + 0.05,
        approvalRating: won ? 55.5 : 46.5,
        enactedLegislation: history, attempt: 1, attempts: 1,
      };
    });
    setCompletedRuns(runs);
    setGamePhase(GamePhase.Debrief);
  }, [difficultySeed]);

  /** Dev panel: open the elicitation block directly (fresh answers). */
  const jumpToElicitation = useCallback((block: GambleBlock = 'social') => {
    const fresh = createElicitationState(difficultySeed);
    setCurrentCycle(block === 'social' ? ElectionCycle.SocietalUtility : ElectionCycle.PersonalUtility);
    // Jumping to the personal block keeps any social answers, for the reveal.
    setElicitation(prev => (block === 'personal' && prev ? { ...prev, personal: fresh.personal } : fresh));
    setGamePhase(GamePhase.UtilityElicitation);
  }, [difficultySeed]);

  /** Ends the term. `next`: go straight on to that term, or to the final debrief
   * ('final'), as asked on the paper's back page; otherwise the level select. */
  const handleCompleteTerm = useCallback((next?: PendingStart | null) => {
    const targetScore = cycleMAO * winScalars[currentCycle];
    const run = buildRun();
    // After a retry, the better of the two attempts counts
    const first = retryStash[currentCycle];
    const best = first?.points && run.points && first.points.total > run.points.total ? first : run;

    // Fire the cycle_ended telemetry ONLY once the cycle is truly concluded.
    // Moving on after a loss is allowed, so the outcome comes from the verdict
    // (approval >= 51%, as on the Election screen).
    const wonTerm = turnApprovalRating >= 51;
    track("cycle_ended", { 
      cycle: ElectionCycle[currentCycle], 
      outcome: wonTerm ? 'won' : 'lost_final',
      won: wonTerm,
      exit: currentCycle === ElectionCycle.PersonalUtility ? "finish_game" : "next_term",
      approval: Math.round(turnApprovalRating * 10) / 10,
      points: run.points,
      points_counted: best === run,
    });

    track("level_completed", {
      level_id: ElectionCycle[currentCycle],
      outcome: turnMetricScore >= targetScore ? "win" : "lose",
      turns_taken: currentTurn,
      final_score: turnMetricScore,
    });

    const counted: CompletedRun = { ...best, attempts: cycleAttempts };
    setCompletedRuns(prev => {
      const clone = [...prev];
      const idx = clone.findIndex(r => r.cycle === currentCycle);
      if (idx >= 0) {
        clone[idx] = counted;
      } else {
        clone.push(counted);
      }
      return clone;
    });
    setRetryStash(prev => {
      const next = { ...prev };
      delete next[currentCycle];
      return next;
    });

    if (next === 'final') setGamePhase(GamePhase.Debrief);
    else if (next !== undefined && next !== null) startLevel(next);
    else setGamePhase(GamePhase.LevelSelect);
  }, [currentCycle, turnMetricScore, cycleMAO, turnApprovalRating, currentTurn, winScalars, buildRun, retryStash, cycleAttempts, startLevel]);

  // Which button sent the player to the end-of-term debrief (Restart Term or
  // Proceed/Finish). Kept in localStorage too, so Continue still works after a
  // refresh on the debrief screen. (Previously this ran inside a state updater,
  // which React may call twice - restarting the term twice.)
  /** The academic debrief comes once per term, when the player moves on to
   * the next term (won or lost, so everyone gets the same teaching). Choosing
   * the retry goes straight back into the term: no debrief yet. */
  const requestAcademicDebrief = useCallback((type: 'restart' | 'complete', outcome: 'win' | 'lose') => {
    if (type === 'restart') {
      handleResetCycle(outcome);
      return;
    }
    try { localStorage.setItem(PENDING_DEBRIEF_KEY, JSON.stringify({ type, outcome })); } catch { /* ignore */ }
    setGamePhase(GamePhase.AcademicDebrief);
  }, [handleResetCycle, handleCompleteTerm]);

  const resolvingDebrief = useRef(false);
  const resolveAcademicDebrief = useCallback(() => {
    // Only from the debrief itself: a second click while it fades out must not
    // end the term again (it would restart or complete the next attempt).
    if (gamePhase !== GamePhase.AcademicDebrief) return;
    if (resolvingDebrief.current) return;
    resolvingDebrief.current = true;
    setTimeout(() => { resolvingDebrief.current = false; }, 1000);
    let pending: { type: 'restart' | 'complete'; outcome: 'win' | 'lose' } | null = null;
    try { pending = JSON.parse(localStorage.getItem(PENDING_DEBRIEF_KEY) || 'null'); } catch { /* ignore */ }
    try { localStorage.removeItem(PENDING_DEBRIEF_KEY); } catch { /* ignore */ }
    if (!pending) {
      // Lost (e.g. storage blocked): move on, the safe choice.
      pending = { type: 'complete', outcome: turnApprovalRating >= 51 ? 'win' : 'lose' };
    }
    if (pending.type === 'restart') { takePendingStart(); handleResetCycle(pending.outcome); }
    else handleCompleteTerm(takePendingStart());
  }, [handleResetCycle, handleCompleteTerm, turnApprovalRating, gamePhase]);

  const currentChartData = useMemo(() => {
    if (population.length === 0) return [];
    const allLS = population.map(p => p.currentLS);
    const multipliers = currentCycle === ElectionCycle.SocietalUtility ? WelfareMetrics.getPopulationCurveMultipliers(allLS) : null;
    
    return population.map(r => {
      const yVal = WelfareMetrics.getCycleUtility(r, currentCycle, population.length, allLS, multipliers);
      return { id: r.id, x: r.currentLS, y: yVal };
    });
  }, [population, currentCycle]);

  const previewChartData = useMemo(() => {
    if (previewPopulation.length === 0) return [];
    const allLS = previewPopulation.map(p => p.currentLS);
    const multipliers = currentCycle === ElectionCycle.SocietalUtility ? WelfareMetrics.getPopulationCurveMultipliers(allLS) : null;
    
    return previewPopulation.map(r => {
      const yVal = WelfareMetrics.getCycleUtility(r, currentCycle, previewPopulation.length, allLS, multipliers);
      return { id: r.id, x: r.currentLS, y: yVal };
    });
  }, [previewPopulation, currentCycle]);

  return {
    population, initialPopulation, baselinePopulation, previewPopulation,
    currentTurn, currentCycle, cycleAttempts,
    selectedPolicy, setSelectedPolicy, pulsePolicy, isEnacting,
    isParliamentDissolved, handleFaceElectorate,
    history, currentDeck, cycleMAO, cycleTargetScore, optimalPath,
    turnMetricScore, initialMetricScore, currentMetricScore, turnApprovalRating,
    currentChartData, previewChartData, currentHistogramData, previewHistogramData,
    handleApplyPolicy, handleResetCycle, jumpToCycle, handleCompleteTerm, setCurrentTurn, handleNavigateToPolicy,
    handleBriefingAcknowledged,
    startLevel, levelOpensWithIntermission,
    previousAttempt: retryStash[currentCycle] ?? null,
    currentTermPoints: termPoints(turnApprovalRating, pressCorrect),
    gamePhase, setGamePhase, isAgendaUnlocked, yAxisMax,
    TURNS_PER_CYCLE,
    completedRuns,
    dpmConsulted, setDpmConsulted, resetDpmConsulted,
    wipeSave,
    lastTurnSummary, clearLastTurnSummary: () => setLastTurnSummary(null),
    applyPressConferenceDelta,
    termPollError, approvalForScore: approvalFor,
    setHasSeenUtilityIntervention, startCycle,
    requestAcademicDebrief, resolveAcademicDebrief,
    isCalculating, calcProgress,
    handleSetupComplete, 
    winScalars, 
    difficultySeed,
    playerLS, handleLifeSatisfactionSubmit,
    elicitation, updateElicitation, completeElicitation, jumpToElicitation, completeUtilityIntro, jumpToFinalDebrief
  };
}