import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { ONBOARDING_STEPS, OnboardingOverlay } from './components/OnboardingOverlay';
import { EndSnapshot, StatusModal } from './components/StatusModal';
import { TitleScreen } from './components/TitleScreen';
import { LEVELS } from './game/levels';
import {
  calculateStars,
  cloneState,
  createInitialState,
  dispatchBus,
  reorderQueueForParkedBuses,
  solveHint,
  unlockEmergencyBay,
} from './game/logic';
import { BusJamRenderer, SpotlightRect } from './game/renderer';
import { soundEngine } from './game/sound';
import { loadProgress, recordLevelClear, saveProgress } from './game/storage';
import { GamePhase, LevelConfig, PuzzleState, SavedProgress } from './game/types';

function getInitialAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

export default function App() {
  const initialProgress = loadProgress();
  const initialAutostart = getInitialAutostart();
  const initialLevelId = Math.min(initialProgress.highestUnlockedLevel, LEVELS.length);
  const initialLevel = LEVELS.find((l) => l.id === initialLevelId) ?? LEVELS[0];

  const [progress, setProgress] = useState<SavedProgress>(initialProgress);
  const [phase, setPhase] = useState<GamePhase>(initialAutostart ? 'playing' : 'title');
  const [levelIndex, setLevelIndex] = useState<number>(
    LEVELS.findIndex((l) => l.id === (initialAutostart ? 1 : initialLevel.id))
  );
  const [puzzleState, setPuzzleState] = useState<PuzzleState>(() =>
    createInitialState(initialAutostart ? LEVELS[0] : initialLevel)
  );
  const [remainingVisiblePassengers, setRemainingVisiblePassengers] = useState<number>(
    () => (initialAutostart ? LEVELS[0] : initialLevel).passengers.length
  );
  const [undoStack, setUndoStack] = useState<PuzzleState[]>([]);
  const [showLevelModal, setShowLevelModal] = useState<boolean>(false);
  const [endSnapshot, setEndSnapshot] = useState<EndSnapshot | null>(null);
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 2>(1);
  const [signalLabel, setSignalLabel] = useState<string>('南北放行');
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  // Interactive first-load spotlight onboarding state
  const [tutorialStep, setTutorialStep] = useState<number | null>(
    initialAutostart && !initialProgress.tutorialCompleted ? 0 : null
  );
  const [tutorialWaitingWatch, setTutorialWaitingWatch] = useState<boolean>(false);
  const [spotlightRect, setSpotlightRect] = useState<SpotlightRect | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<BusJamRenderer | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const endBeatTimerRef = useRef<number | null>(null);
  const pendingEndRef = useRef<EndSnapshot | null>(null);

  // Refs keeping latest state accessible to isolated canvas callback without remounting canvas
  const stateRef = useRef(puzzleState);
  stateRef.current = puzzleState;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const levelRef = useRef<LevelConfig>(LEVELS[levelIndex] ?? LEVELS[0]);
  levelRef.current = LEVELS[levelIndex] ?? LEVELS[0];
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const undoStackRef = useRef(undoStack);
  undoStackRef.current = undoStack;
  const tutorialStepRef = useRef(tutorialStep);
  tutorialStepRef.current = tutorialStep;
  const tutorialWaitingWatchRef = useRef(tutorialWaitingWatch);
  tutorialWaitingWatchRef.current = tutorialWaitingWatch;

  const currentLevel = LEVELS[levelIndex] ?? LEVELS[0];

  // Sync mute & colorblind mode to audio/render engines
  useEffect(() => {
    soundEngine.setMuted(progress.muted);
  }, [progress.muted]);

  useEffect(() => {
    rendererRef.current?.setColorblindMode(progress.colorblindMode);
  }, [progress.colorblindMode]);

  // Mirror game state machine to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = phase;
  }, [phase]);

  const showBanner = useCallback((message: string, ms = 2200) => {
    setFeedbackBanner(message);
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
    }
    bannerTimerRef.current = window.setTimeout(() => {
      setFeedbackBanner(null);
    }, ms);
  }, []);

  const clearPendingEndBeat = useCallback(() => {
    pendingEndRef.current = null;
    if (endBeatTimerRef.current !== null) {
      window.clearTimeout(endBeatTimerRef.current);
      endBeatTimerRef.current = null;
    }
  }, []);

  const refreshSpotlightRect = useCallback((stepIdx: number | null) => {
    if (stepIdx === null) {
      setSpotlightRect(null);
      return;
    }
    const step = ONBOARDING_STEPS[stepIdx];
    if (!step) {
      setSpotlightRect(null);
      return;
    }
    if (step.id === 'toolbar') {
      const el = document.querySelector('[data-tutorial-target="toolbar"]');
      if (el) {
        const r = el.getBoundingClientRect();
        setSpotlightRect({ x: r.left - 6, y: r.top - 6, w: r.width + 12, h: r.height + 12 });
        return;
      }
    }
    if (rendererRef.current) {
      if (step.id === 'terminal') {
        setSpotlightRect(rendererRef.current.getSpotlightRect('terminal'));
      } else if (step.id === 'depot') {
        setSpotlightRect(rendererRef.current.getSpotlightRect('depot'));
      } else if (step.interactiveBusId) {
        setSpotlightRect(rendererRef.current.getSpotlightRect({ busId: step.interactiveBusId }));
      }
    }
  }, []);

  const completeTutorial = useCallback(() => {
    setTutorialStep(null);
    setTutorialWaitingWatch(false);
    setSpotlightRect(null);
    setProgress((prev) => {
      if (prev.tutorialCompleted) return prev;
      const next = { ...prev, tutorialCompleted: true };
      saveProgress(next);
      return next;
    });
  }, []);

  const loadLevel = useCallback(
    (idx: number, targetPhase: GamePhase = 'playing', startTutorial = false) => {
      clearPendingEndBeat();
      const clampedIdx = Math.max(0, Math.min(LEVELS.length - 1, idx));
      const lv = LEVELS[clampedIdx];
      const fresh = createInitialState(lv);

      setLevelIndex(clampedIdx);
      setPuzzleState(fresh);
      setRemainingVisiblePassengers(fresh.passengers.length);
      setUndoStack([]);
      setEndSnapshot(null);
      setShowLevelModal(false);
      setPhase(targetPhase);
      setFeedbackBanner(null);

      if (startTutorial && lv.id === 1 && targetPhase === 'playing') {
        setTutorialStep(0);
        setTutorialWaitingWatch(false);
      } else {
        setTutorialStep(null);
        setTutorialWaitingWatch(false);
      }

      if (rendererRef.current) {
        rendererRef.current.setHintBusId(null);
        rendererRef.current.setTrafficDensity(lv.trafficDensity);
        rendererRef.current.setPhase(targetPhase);
        rendererRef.current.syncPuzzleState(fresh, true);
      }

      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    },
    [clearPendingEndBeat]
  );

  const handleBusClick = useCallback(
    (busId: string) => {
      if (phaseRef.current !== 'playing') return;
      const current = stateRef.current;
      const lv = levelRef.current;

      const busBefore = current.gridBuses.find((b) => b.id === busId);
      if (!busBefore) return;

      const outcome = dispatchBus(current, busId);

      if (!outcome.success) {
        if (outcome.reason === 'blocked') {
          soundEngine.playBlocked();
          rendererRef.current?.triggerBlockedFeedback(busBefore, outcome.exitCheck?.blockerBusId);
          showBanner('前方车辆受阻，请先疏通出口方向上的障碍', 1800);
        } else if (outcome.reason === 'no_bay') {
          soundEngine.playBlocked();
          rendererRef.current?.triggerBlockedFeedback(busBefore);
          showBanner('站台泊位已满！可尝试撤回或启用 +1 临时泊位', 2200);
        }
        return;
      }

      const prevSnapshot = cloneState(current);
      const next = outcome.nextState;

      // Audio cue on bus launch (boarding chimes & departure fanfare fire live from renderer when bus arrives!)
      soundEngine.playDispatch();
      if (outcome.spawnedFromTunnel && outcome.spawnedFromTunnel.length > 0) {
        window.setTimeout(() => soundEngine.playTunnelSpawn(), 140);
      }

      // Clear active hint & trigger real-time driving animation (boarding waits until bus arrives at bay!)
      rendererRef.current?.setHintBusId(null);
      rendererRef.current?.triggerBusDispatchAnimation(
        busBefore,
        outcome.assignedBay!,
        next,
        (outcome.spawnedFromTunnel ?? []).map((s) => s.bus)
      );

      // If completing interactive tutorial Step 2 (clicking the highlighted bus),
      // temporarily hide the dark mask so the player watches it pull in & board passengers!
      const curTutStep = tutorialStepRef.current;
      if (
        curTutStep !== null &&
        ONBOARDING_STEPS[curTutStep]?.interactiveBusId === busId
      ) {
        setTutorialWaitingWatch(true);
      }

      setUndoStack((prev) => [...prev.slice(-29), prevSnapshot]);
      setPuzzleState(next);

      // Stage Victory / Gridlock snapshot; reveal ONLY once bus arrival & sequential passenger boarding settle!
      if (next.status === 'victory') {
        const stars = calculateStars(next.moves, lv.parMoves, next.extraBayUsed, next.shuffleUsed);
        const updatedProgress = recordLevelClear(
          progressRef.current,
          lv.id,
          next.moves,
          stars,
          LEVELS.length
        );
        setProgress(updatedProgress);

        clearPendingEndBeat();
        pendingEndRef.current = {
          outcome: 'victory',
          levelId: lv.id,
          levelName: lv.name,
          moves: next.moves,
          parMoves: lv.parMoves,
          boardedPassengers: next.boardedPassengers,
          totalPassengers: next.totalPassengers,
          stars,
          canRescueWithBay: false,
          canUndo: false,
        };
      } else if (next.status === 'gridlock') {
        clearPendingEndBeat();
        pendingEndRef.current = {
          outcome: 'gridlock',
          levelId: lv.id,
          levelName: lv.name,
          moves: next.moves,
          parMoves: lv.parMoves,
          boardedPassengers: next.boardedPassengers,
          totalPassengers: next.totalPassengers,
          stars: 0,
          canRescueWithBay: !next.extraBayUsed && next.bayCount < next.maxBays,
          canUndo: true,
        };
      }
    },
    [clearPendingEndBeat, showBanner]
  );

  const handleBusClickRef = useRef(handleBusClick);
  handleBusClickRef.current = handleBusClick;
  const refreshSpotlightRef = useRef(refreshSpotlightRect);
  refreshSpotlightRef.current = refreshSpotlightRect;

  const handleAllSettled = useCallback(() => {
    // Advance interactive onboarding after the player watches the first bus board & depart
    if (tutorialWaitingWatchRef.current && tutorialStepRef.current !== null) {
      setTutorialWaitingWatch(false);
      setTutorialStep((prev) => (prev !== null ? prev + 1 : null));
    }

    // Show staged Victory or Gridlock modal after a crisp beat once all passengers physically boarded
    const pending = pendingEndRef.current;
    if (pending) {
      pendingEndRef.current = null;
      const delay = pending.outcome === 'victory' ? 320 : 380;
      endBeatTimerRef.current = window.setTimeout(() => {
        if (pending.outcome === 'victory') {
          soundEngine.playVictory();
        } else {
          soundEngine.playGridlock();
        }
        setEndSnapshot(pending);
        setPhase('gameover');
        rendererRef.current?.setPhase('gameover');
      }, delay);
    }
  }, []);

  const handleAllSettledRef = useRef(handleAllSettled);
  handleAllSettledRef.current = handleAllSettled;

  const handleUnlockBayRef = useRef<() => void>(() => {});

  // Mount isolated 60fps canvas renderer ONCE
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new BusJamRenderer(canvas, {
      onBusClick: (id) => handleBusClickRef.current(id),
      onUnlockBayClick: () => handleUnlockBayRef.current(),
      onSignalLabelChange: (label) => setSignalLabel(label),
      onPassengerBoarded: (boardedNow, remainingVisible) => {
        soundEngine.playBoard(Math.max(0, boardedNow - 1));
        setRemainingVisiblePassengers(remainingVisible);
      },
      onBusDeparted: () => {
        soundEngine.playDepart();
      },
      onAllSettled: () => handleAllSettledRef.current(),
      onLayoutChange: () => {
        if (tutorialStepRef.current !== null) {
          refreshSpotlightRef.current(tutorialStepRef.current);
        }
      },
    });
    rendererRef.current = renderer;
    renderer.setColorblindMode(progressRef.current.colorblindMode);
    renderer.setTrafficDensity(levelRef.current.trafficDensity);
    renderer.setPhase(phaseRef.current);
    renderer.syncPuzzleState(stateRef.current, true);
    setSignalLabel(renderer.getTrafficLightLabel());

    return () => {
      renderer.destroy();
      rendererRef.current = null;
    };
  }, []);

  // Recompute spotlight rect whenever tutorial step or playing phase changes
  useEffect(() => {
    if (phase === 'playing' && tutorialStep !== null && !tutorialWaitingWatch) {
      const raf = requestAnimationFrame(() => refreshSpotlightRect(tutorialStep));
      return () => cancelAnimationFrame(raf);
    }
  }, [phase, tutorialStep, tutorialWaitingWatch, refreshSpotlightRect]);

  const handleStartFromTitle = useCallback(() => {
    soundEngine.playClick();
    const shouldShowGuide = !progressRef.current.tutorialCompleted;
    const targetIdx = shouldShowGuide
      ? 0
      : LEVELS.findIndex((l) => l.id === currentLevel.id);
    loadLevel(targetIdx >= 0 ? targetIdx : 0, 'playing', shouldShowGuide);
  }, [currentLevel.id, loadLevel]);

  const handleUndo = useCallback(() => {
    clearPendingEndBeat();
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    soundEngine.playClick();
    const prev = stack[stack.length - 1];
    setUndoStack(stack.slice(0, -1));
    setPuzzleState(prev);
    setRemainingVisiblePassengers(prev.passengers.length);
    setEndSnapshot(null);
    setPhase('playing');
    rendererRef.current?.setHintBusId(null);
    rendererRef.current?.setPhase('playing');
    rendererRef.current?.syncPuzzleState(prev, true);
    showBanner('已撤回上一步调度', 1400);
  }, [clearPendingEndBeat, showBanner]);

  const handleHint = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    const hintId = solveHint(stateRef.current, 10000);
    if (hintId) {
      soundEngine.playHint();
      rendererRef.current?.setHintBusId(hintId);
      showBanner('智能求解已高亮最优发车目标', 2200);
    } else {
      soundEngine.playBlocked();
      showBanner('当前局面已陷入僵局，建议撤回或启用 +1 临时泊位', 2400);
    }
  }, [showBanner]);

  const handleUnlockBay = useCallback(() => {
    clearPendingEndBeat();
    const current = stateRef.current;
    if (current.extraBayUsed || current.bayCount >= current.maxBays) return;
    soundEngine.playHint();
    const next = unlockEmergencyBay(current);
    setPuzzleState(next);
    setEndSnapshot(null);
    setPhase('playing');
    rendererRef.current?.setPhase('playing');
    rendererRef.current?.syncPuzzleState(next, false);
    showBanner('已开放 1 个 VIP 临时应急泊位', 2000);
  }, [clearPendingEndBeat, showBanner]);

  handleUnlockBayRef.current = handleUnlockBay;

  const handleReorderQueue = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    const current = stateRef.current;
    const res = reorderQueueForParkedBuses(current);
    if (!res.changed) {
      soundEngine.playBlocked();
      showBanner('站台当前没有可立即匹配的停靠公交', 1800);
      return;
    }
    soundEngine.playDepart();
    setUndoStack((prev) => [...prev.slice(-29), cloneState(current)]);
    setPuzzleState(res.nextState);
    setRemainingVisiblePassengers(res.nextState.passengers.length);
    rendererRef.current?.syncPuzzleState(res.nextState, true);
    showBanner('已将匹配乘客调至队首并完成接驳', 2000);

    if (res.nextState.status === 'victory') {
      const lv = levelRef.current;
      const stars = calculateStars(
        res.nextState.moves,
        lv.parMoves,
        res.nextState.extraBayUsed,
        res.nextState.shuffleUsed
      );
      const updated = recordLevelClear(
        progressRef.current,
        lv.id,
        res.nextState.moves,
        stars,
        LEVELS.length
      );
      setProgress(updated);
      setEndSnapshot({
        outcome: 'victory',
        levelId: lv.id,
        levelName: lv.name,
        moves: res.nextState.moves,
        parMoves: lv.parMoves,
        boardedPassengers: res.nextState.boardedPassengers,
        totalPassengers: res.nextState.totalPassengers,
        stars,
        canRescueWithBay: false,
        canUndo: false,
      });
      setPhase('gameover');
      rendererRef.current?.setPhase('gameover');
      soundEngine.playVictory();
    }
  }, [showBanner]);

  const handleToggleSignal = useCallback(() => {
    soundEngine.playClick();
    rendererRef.current?.triggerSignalPriority();
    setSignalLabel('绿波优先');
    showBanner('外环路口信号已切换至绿波优先放行', 1800);
  }, [showBanner]);

  const handleToggleSpeed = useCallback(() => {
    soundEngine.playClick();
    setSpeedMultiplier((prev) => {
      const next = prev === 1 ? 2 : 1;
      rendererRef.current?.setSpeedMultiplier(next);
      return next;
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    setProgress((prev) => {
      const next = { ...prev, muted: !prev.muted };
      saveProgress(next);
      soundEngine.setMuted(next.muted);
      return next;
    });
  }, []);

  const handleToggleColorblind = useCallback(() => {
    soundEngine.playClick();
    setProgress((prev) => {
      const next = { ...prev, colorblindMode: !prev.colorblindMode };
      saveProgress(next);
      rendererRef.current?.setColorblindMode(next.colorblindMode);
      return next;
    });
  }, []);

  const handlePauseToggle = useCallback(() => {
    if (showLevelModal) {
      setShowLevelModal(false);
      return;
    }
    if (phaseRef.current === 'playing') {
      soundEngine.playClick();
      setPhase('paused');
      rendererRef.current?.setPhase('paused');
    } else if (phaseRef.current === 'paused') {
      soundEngine.playClick();
      setPhase('playing');
      rendererRef.current?.setPhase('playing');
    }
  }, [showLevelModal]);

  const handleReturnTitle = useCallback(() => {
    clearPendingEndBeat();
    soundEngine.playClick();
    setShowLevelModal(false);
    setEndSnapshot(null);
    setPhase('title');
    rendererRef.current?.setPhase('title');
  }, [clearPendingEndBeat]);

  // Unified keyboard shortcuts (edge-triggered, respects game phase)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const key = e.key.toLowerCase();

      if (phaseRef.current === 'title' && !showLevelModal) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleStartFromTitle();
        }
        return;
      }

      if (key === 'escape' || key === 'p') {
        if (phaseRef.current === 'playing' || phaseRef.current === 'paused' || showLevelModal) {
          e.preventDefault();
          handlePauseToggle();
        }
        return;
      }

      if (key === 'm') {
        e.preventDefault();
        handleToggleMute();
        return;
      }

      if (phaseRef.current === 'playing' && !showLevelModal) {
        if (key === 'z') {
          e.preventDefault();
          handleUndo();
        } else if (key === 'h') {
          e.preventDefault();
          handleHint();
        } else if (key === 'r') {
          e.preventDefault();
          loadLevel(levelIndex, 'playing');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleHint,
    handlePauseToggle,
    handleStartFromTitle,
    handleToggleMute,
    handleUndo,
    levelIndex,
    loadLevel,
    showLevelModal,
  ]);

  const handleReplayTutorial = useCallback(() => {
    soundEngine.playClick();
    loadLevel(0, 'playing', true);
  }, [loadLevel]);

  const handleTutorialNext = useCallback(() => {
    soundEngine.playClick();
    setTutorialStep((prev) => {
      if (prev === null) return null;
      if (prev + 1 >= ONBOARDING_STEPS.length) {
        completeTutorial();
        return null;
      }
      return prev + 1;
    });
  }, [completeTutorial]);

  const completedCount = Object.values(progress.levels).filter((r) => r.completed).length;

  return (
    <main
      className="relative w-screen h-screen overflow-hidden bg-[#C4CBD6]"
      data-level={currentLevel.id}
      data-moves={puzzleState.moves}
      data-remaining-passengers={remainingVisiblePassengers}
    >
      {/* Isolated Full-Viewport 60fps Toy-3D Parking Jam Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        aria-label="汽车堵塞实时交通调度棋盘"
        className="block w-full h-full touch-none"
      />

      {/* Title Screen Overlay */}
      {phase === 'title' && !showLevelModal && (
        <TitleScreen
          currentLevelId={currentLevel.id}
          completedCount={completedCount}
          totalLevels={LEVELS.length}
          onStart={handleStartFromTitle}
          onOpenLevels={() => {
            soundEngine.playClick();
            setShowLevelModal(true);
          }}
        />
      )}

      {/* Active Playing HUD */}
      {phase !== 'title' && (
        <GameHud
          level={currentLevel}
          state={puzzleState}
          remainingVisiblePassengers={remainingVisiblePassengers}
          undoCount={undoStack.length}
          speedMultiplier={speedMultiplier}
          feedbackBanner={feedbackBanner}
          onUndo={handleUndo}
          onHint={handleHint}
          onUnlockBay={handleUnlockBay}
          onReorderQueue={handleReorderQueue}
          onToggleSpeed={handleToggleSpeed}
          onOpenLevels={() => {
            soundEngine.playClick();
            setShowLevelModal(true);
          }}
          onPause={handlePauseToggle}
        />
      )}

      {/* Interactive First-Load Spotlight Onboarding Overlay */}
      {phase === 'playing' && !showLevelModal && tutorialStep !== null && (
        <OnboardingOverlay
          stepIndex={tutorialStep}
          waitingForWatch={tutorialWaitingWatch}
          spotlightRect={spotlightRect}
          onNext={handleTutorialNext}
          onSkip={() => {
            soundEngine.playClick();
            completeTutorial();
          }}
          onDemoDispatchBus={(busId) => handleBusClick(busId)}
        />
      )}

      {/* Single Focused Glossy Cartoon Modal Surface */}
      {showLevelModal ? (
        <StatusModal
          mode="levels"
          level={currentLevel}
          progress={progress}
          endSnapshot={endSnapshot}
          speedMultiplier={speedMultiplier}
          signalLabel={signalLabel}
          onResume={handlePauseToggle}
          onRestart={() => loadLevel(levelIndex, 'playing')}
          onNextLevel={() => loadLevel(levelIndex + 1, 'playing')}
          onUndoFromGridlock={handleUndo}
          onRescueBayFromGridlock={handleUnlockBay}
          onSelectLevel={(id) => {
            soundEngine.playClick();
            const idx = LEVELS.findIndex((l) => l.id === id);
            loadLevel(idx >= 0 ? idx : 0, 'playing');
          }}
          onReturnTitle={handleReturnTitle}
          onCloseLevels={() => {
            soundEngine.playClick();
            setShowLevelModal(false);
          }}
          onReplayTutorial={handleReplayTutorial}
          onToggleMute={handleToggleMute}
          onToggleColorblind={handleToggleColorblind}
          onToggleSpeed={handleToggleSpeed}
          onToggleSignal={handleToggleSignal}
          onOpenLevelsFromPause={() => setShowLevelModal(true)}
        />
      ) : phase === 'paused' ? (
        <StatusModal
          mode="paused"
          level={currentLevel}
          progress={progress}
          endSnapshot={null}
          speedMultiplier={speedMultiplier}
          signalLabel={signalLabel}
          onResume={handlePauseToggle}
          onRestart={() => {
            soundEngine.playClick();
            loadLevel(levelIndex, 'playing');
          }}
          onNextLevel={() => loadLevel(levelIndex + 1, 'playing')}
          onUndoFromGridlock={handleUndo}
          onRescueBayFromGridlock={handleUnlockBay}
          onSelectLevel={(id) => {
            const idx = LEVELS.findIndex((l) => l.id === id);
            loadLevel(idx >= 0 ? idx : 0, 'playing');
          }}
          onReturnTitle={handleReturnTitle}
          onCloseLevels={() => setShowLevelModal(false)}
          onReplayTutorial={handleReplayTutorial}
          onToggleMute={handleToggleMute}
          onToggleColorblind={handleToggleColorblind}
          onToggleSpeed={handleToggleSpeed}
          onToggleSignal={handleToggleSignal}
          onOpenLevelsFromPause={() => {
            soundEngine.playClick();
            setShowLevelModal(true);
          }}
        />
      ) : phase === 'gameover' && endSnapshot ? (
        <StatusModal
          mode={endSnapshot.outcome}
          level={currentLevel}
          progress={progress}
          endSnapshot={endSnapshot}
          speedMultiplier={speedMultiplier}
          signalLabel={signalLabel}
          onResume={handlePauseToggle}
          onRestart={() => {
            soundEngine.playClick();
            loadLevel(levelIndex, 'playing');
          }}
          onNextLevel={() => {
            soundEngine.playClick();
            loadLevel(levelIndex + 1, 'playing');
          }}
          onUndoFromGridlock={handleUndo}
          onRescueBayFromGridlock={handleUnlockBay}
          onSelectLevel={(id) => {
            const idx = LEVELS.findIndex((l) => l.id === id);
            loadLevel(idx >= 0 ? idx : 0, 'playing');
          }}
          onReturnTitle={handleReturnTitle}
          onCloseLevels={() => setShowLevelModal(false)}
          onReplayTutorial={handleReplayTutorial}
          onToggleMute={handleToggleMute}
          onToggleColorblind={handleToggleColorblind}
          onToggleSpeed={handleToggleSpeed}
          onToggleSignal={handleToggleSignal}
          onOpenLevelsFromPause={() => setShowLevelModal(true)}
        />
      ) : null}
    </main>
  );
}
