"use client";

import { UIProvider, GameProvider } from "./context/GameStateContext";
import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";

import DevPanel from "./components/DevPanel";
import TelemetryDevPanel from "./client/TelemetryDevPanel";
import { initTelemetry, registerSink, endSession, track } from "./client/telemetry";
import { networkSink, flushOnExit, pingProgress } from "./client/networkSink";
import { startRawCapture } from "./client/rawcapture";
import { startDerivations } from "./client/derive";

// Modals & Tabs
import IntroModal from "./components/modals/IntroModal";
import BriefingModal from "./components/modals/BriefingModal";
import ElectionModal from "./components/modals/ElectionModal";
import UtilityInterventionOverlay from "./components/modals/UtilityInterventionOverlay";
import AcademicDebriefOverlay from "./components/modals/AcademicDebriefOverlay";
import CommencingTerm, { COMMENCING_MS } from "./components/CommencingTerm";
import { peekPendingStart } from "./utils/pendingStart";

/** The per-term debriefs are off (Dec 2026): the morning paper, the utility intro and
 * reveals, and press question 3 now teach what they did. The game still passes through
 * the debrief phase (that is how the paper hands over), but it is resolved at once:
 * straight into the next term (after "Commencing Term", as the level select used to
 * play it), or the final debrief, or the level select. Set true to bring them back. */
const LEVEL_DEBRIEFS = false;

function SkipDebrief({ onDone, commencing }: { onDone: () => void; commencing: boolean }) {
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => {
    const t = setTimeout(() => done.current(), commencing ? COMMENCING_MS : 50);
    return () => clearTimeout(t);
  }, [commencing]);
  return (
    <motion.div exit={{ opacity: 0 }} className="fixed inset-0 z-[9999] desk-wood">
      {commencing && <CommencingTerm />}
    </motion.div>
  );
}
import FinalDebriefModal from "./components/modals/FinalDebriefModal";
import { ModalOverlay } from "./components/modals/SharedModalComponents";
import DashboardTab from "./components/tabs/DashboardTab";
import LevelSelectTab from "./components/tabs/LevelSelectTab";
import SetupTab from "./components/tabs/SetupTab";
import LifeSatisfactionTab from "./components/tabs/LifeSatisfactionTab";
import UtilityElicitationOverlay from "./components/modals/UtilityElicitationOverlay";
import TitleScreen from "./components/TitleScreen";
import PauseMenu from "./components/PauseMenu";
import GameCompleteScreen from "./components/GameCompleteScreen";
import FullscreenButton from "./components/FullscreenButton";
import { trackFullscreenChanges } from "./client/fullscreen";

import { useGameEngine } from "./hooks/useGameEngine";
import { GamePhase, AxisVariable } from "./utils/types";
import { isTelemetryDebugEnabled } from "./client/telemetry";
import D3Chart from "./components/D3Chart";
import { StudyGate, isStudyTestMode, type RenderChart } from "@study";

// Build commit (set by Cloudflare Pages via next.config.ts), saved with every sync.
const APP_VERSION = (process.env.NEXT_PUBLIC_CF_PAGES_COMMIT_SHA ?? "dev").slice(0, 8);

// How question charts are drawn in the study screens – same faces as the game.
const renderChart: RenderChart = ({ counts, yMax }) => (
  <D3Chart
    plotType="1D"
    chartData={[]}
    histogramData={counts.map((count, name) => ({ name, count }))}
    xAxisType={AxisVariable.LifeSatisfaction}
    yAxisType={AxisVariable.LifeSatisfaction}
    color="#ec4899"
    visualStyle="faces"
    faceCols={1}
    yAxisMax={yMax}
    theme="dark"
  />
);

// Information sheet, consent and questions come first (StudyGate); the game
// itself only mounts once the participant reaches the activity stage.
export default function Home() {
  return (
    <StudyGate condition="game" accent="pink" appVersion={APP_VERSION} renderChart={renderChart} enforceMinScreen={false}>
      <GameApp />
    </StudyGate>
  );
}

function GameApp() {
  const [devMode, setDevMode] = useState(false);
  const [showOptimalPath, setShowOptimalPath] = useState(false);
  const [isUnsupportedScreen, setIsUnsupportedScreen] = useState(false);
  
  // While the game is on screen, text can't be highlighted (like a game, not a web page).
  // The information sheet, consent and questionnaires stay selectable.
  useEffect(() => {
    document.documentElement.dataset.game = "on";
    return () => { delete document.documentElement.dataset.game; };
  }, []);

  useEffect(() => {
    registerSink(networkSink);
    initTelemetry({ appVersion: APP_VERSION });
    startRawCapture();
    startDerivations();
    const stopFullscreenTracking = trackFullscreenChanges();

    const start = Date.now();
    const onExit = () => {
      endSession(Date.now() - start);
      flushOnExit();
      pingProgress();
    };
    let progressPinged = false;
    let hiddenAt: number | null = document.visibilityState === "hidden" ? Date.now() : null;
    const onVisibilityChange = () => {
      // Tab switches (or minimising the browser), saved for analysis
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        track("tab_visibility_changed", { state: "hidden", hidden_ms: null });
      } else {
        track("tab_visibility_changed", { state: "visible", hidden_ms: hiddenAt !== null ? Date.now() - hiddenAt : null });
        hiddenAt = null;
      }
      if (document.visibilityState === "hidden" && !progressPinged) {
        progressPinged = true;
        pingProgress();
      }
    };
    // The study's "Leave site?" prompt (refresh/close during the game): count
    // it. If they then really leave, pagehide records session_ended.
    const onLeaveWarning = () => track("leave_warning_shown", {});
    // No browser right-click menu in the game (it pulls players out, and offers Back/Reload).
    const onContextMenu = (e: MouseEvent) => e.preventDefault();
    window.addEventListener("pagehide", onExit);
    window.addEventListener("study:leave-warning", onLeaveWarning);
    document.addEventListener("visibilitychange", onVisibilityChange);
    document.addEventListener("contextmenu", onContextMenu);
    return () => {
      stopFullscreenTracking();
      window.removeEventListener("pagehide", onExit);
      window.removeEventListener("study:leave-warning", onLeaveWarning);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      document.removeEventListener("contextmenu", onContextMenu);
    };
  }, []);

  useEffect(() => {
    const evaluateViewport = () => {
      const isLowResolution = window.innerWidth < 1024 || window.innerHeight < 600;
      setIsUnsupportedScreen(isLowResolution);
    };
    evaluateViewport();
    window.addEventListener('resize', evaluateViewport);
    return () => window.removeEventListener('resize', evaluateViewport);
  }, []);

  const game = useGameEngine();

  // Start menu → welcome briefing. The start menu hands over to a black
  // curtain IN THE SAME RENDER (so not a single frame of the light game page
  // shows). Under the curtain the game appears already darkened and blurred;
  // the curtain then lifts, and the briefing slides in once it has lifted.
  const [curtain, setCurtain] = useState(false);
  const [holdIntro, setHoldIntro] = useState(false);
  const startFromTitle = () => {
    setCurtain(true);
    setHoldIntro(true);
    game.setGamePhase(GamePhase.Intro);
  };
  useEffect(() => {
    if (!curtain) return;
    const t = setTimeout(() => setCurtain(false), 400); // start lifting
    return () => clearTimeout(t);
  }, [curtain]);
  useEffect(() => {
    if (!holdIntro) return;
    const t = setTimeout(() => setHoldIntro(false), 1400); // then the briefing slides in
    return () => clearTimeout(t);
  }, [holdIntro]);
  // Developer tools: only on localhost, with ?telemetryDebug=1, or for test participants.
  const [showDevTools] = useState(() => isTelemetryDebugEnabled() || isStudyTestMode());

  return (
    <div className="flex flex-col h-screen bg-zinc-50 font-sans text-zinc-900 overflow-hidden relative">
      
      {/* Unsupported Screen Warning */}
      <AnimatePresence>
        {isUnsupportedScreen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9999] bg-zinc-950/95 flex flex-col items-center justify-center p-6 text-center select-none backdrop-blur-md"
          >
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 max-w-md shadow-2xl flex flex-col items-center gap-4">
              <h2 className="text-xl font-black tracking-tight text-white uppercase tracking-wider">Desktop Display Required</h2>
              <p className="text-zinc-400 text-sm leading-relaxed font-medium">This game requires a larger screen.</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <UIProvider value={{
        setActiveTab: () => {}, 
        pulsePolicy: game.pulsePolicy, 
        onNavigateToPolicy: game.handleNavigateToPolicy
      }}>
        <GameProvider value={game}>
          
          {/* MAIN ROUTING */}
          <main className="flex-1 overflow-hidden p-4 flex flex-col relative">
            {game.gamePhase === GamePhase.Setup ? (
              <SetupTab onSubmit={game.handleSetupComplete} isCalculating={game.isCalculating} calcProgress={game.calcProgress} />
            ) : game.gamePhase === GamePhase.Title ? (
              // Start menu (full screen, over a black page)
              <TitleScreen onStart={startFromTitle} />
            ) : game.gamePhase === GamePhase.GameComplete ? (
              // "Game complete!" (full screen), then the final questions
              <GameCompleteScreen />
            ) : game.gamePhase === GamePhase.LifeSatisfaction ? (
              <LifeSatisfactionTab onSubmit={game.handleLifeSatisfactionSubmit} />
            ) : game.gamePhase === GamePhase.Intro || game.gamePhase === GamePhase.LevelSelect ? (
              <LevelSelectTab />
            ) : (
              <DashboardTab />
            )}
          </main>

          <AnimatePresence mode="wait">
            {game.gamePhase !== GamePhase.Playing && game.gamePhase !== GamePhase.LevelSelect && game.gamePhase !== GamePhase.Setup && game.gamePhase !== GamePhase.LifeSatisfaction && game.gamePhase !== GamePhase.Title && game.gamePhase !== GamePhase.GameComplete && (
              // Leaving a briefing, the desk starts to show while the memo is still sliding off,
              // so there is no empty dark pause between the two (Dec 2026).
              <ModalOverlay
                exitDelay={game.gamePhase === GamePhase.Briefing ? 0.3 : 1.0}
                exitDuration={game.gamePhase === GamePhase.Briefing ? 0.75 : 0.625}
              >
                {/* propagate: when the whole overlay leaves, the document inside still
                    plays its exit (briefings slide off to the right). */}
                <AnimatePresence mode="wait" propagate>
                  
                  {game.gamePhase === GamePhase.Intro && !holdIntro && (
                    <IntroModal 
                      key="intro" 
                      onAcknowledge={() => game.setGamePhase(GamePhase.LevelSelect)} 
                    />
                  )}
                  
                  {game.gamePhase === GamePhase.Briefing && (
                    <BriefingModal 
                      key="briefing" 
                      currentCycle={game.currentCycle} 
                      onAcknowledge={game.handleBriefingAcknowledged} 
                    />
                  )}

                  {game.gamePhase === GamePhase.Election && (
                    <ElectionModal
                      key="election"
                      currentMetricScore={game.turnMetricScore}
                      currentCycle={game.currentCycle}
                      approvalRating={game.turnApprovalRating}
                      pollError={game.termPollError}
                      cycleAttempts={game.cycleAttempts}
                      initialPopulation={game.initialPopulation}
                      baselinePopulation={game.baselinePopulation}
                      finalPopulation={game.population}
                      history={game.history}
                      yAxisMax={game.yAxisMax}
                      onReset={game.handleResetCycle}
                      onRequestDebrief={game.requestAcademicDebrief}
                      onAnswerPressQuestion={game.applyPressConferenceDelta}
                    />
                  )}

                  {game.gamePhase === GamePhase.UtilityElicitation && (
                    <UtilityElicitationOverlay key="utility-elicitation" />
                  )}

                  {game.gamePhase === GamePhase.UtilityIntervention && (
                    <UtilityInterventionOverlay key="utility-intervention" />
                  )}

                  {game.gamePhase === GamePhase.AcademicDebrief && (
                    LEVEL_DEBRIEFS
                      ? <AcademicDebriefOverlay key="academic-debrief" />
                      : <SkipDebrief
                          key="academic-debrief"
                          onDone={game.resolveAcademicDebrief}
                          commencing={(() => { const next = peekPendingStart(); return next !== null && next !== 'final' && !game.levelOpensWithIntermission(next); })()}
                        />
                  )}

                  {game.gamePhase === GamePhase.Debrief && (
                    <FinalDebriefModal key="debrief" />
                  )}
                  
                </AnimatePresence>
              </ModalOverlay>
            )}
          </AnimatePresence>
          {/* "Go full screen" if they left fullscreen during the game */}
          {game.gamePhase !== GamePhase.Setup && game.gamePhase !== GamePhase.Title && game.gamePhase !== GamePhase.GameComplete && <FullscreenButton />}
          {/* Esc during a term: Parliament in recess */}
          <PauseMenu />
        </GameProvider>

      {/* Curtain lifting after "Start game" (see above) */}
      <AnimatePresence>
        {(curtain || holdIntro) && (
          <motion.div
            key="curtain"
            className="fixed inset-0 z-[75] bg-black pointer-events-none"
            initial={{ opacity: 1 }}
            animate={{ opacity: curtain ? 1 : 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.1, ease: 'easeInOut' }}
          />
        )}
      </AnimatePresence>
      </UIProvider>

      {showDevTools && <DevPanel 
        devMode={devMode} 
        setDevMode={setDevMode} 
        jumpToCycle={game.jumpToCycle}
        setCurrentTurn={game.setCurrentTurn} 
        currentTurn={game.currentTurn} 
        turnsPerCycle={game.TURNS_PER_CYCLE}
        showOptimalPath={showOptimalPath} 
        setShowOptimalPath={setShowOptimalPath}
        optimalPath={game.optimalPath} 
        cycleMAO={game.cycleMAO}
        difficultySeed={game.difficultySeed}
        jumpToElicitation={game.jumpToElicitation}
        jumpToFinalDebrief={game.jumpToFinalDebrief}
      />}
      
      {showDevTools && <TelemetryDevPanel />}
    </div>
  );
}