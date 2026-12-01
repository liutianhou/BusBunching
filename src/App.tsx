import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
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
import { BusJamRenderer } from './game/renderer';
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
  const [undoStack, setUndoStack] = useState<PuzzleState[]>([]);
  const [showLevelModal, setShowLevelModal] = useState<boolean>(false);
  const [endSnapshot, setEndSnapshot] = useState<EndSnapshot | null>(null);
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 2>(1);
  const [signalLabel, setSignalLabel] = useState<string>('南北放行');
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<BusJamRenderer | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const endBeatTimerRef = useRef<number | null>(null);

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

  const currentLevel = LEVELS[levelIndex] ?? LEVELS[0];

  // Sync mute state to audio engine
  useEffect(() => {
    soundEngine.setMuted(progress.muted);
  }, [progress.muted]);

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
    if (endBeatTimerRef.current !== null) {
      window.clearTimeout(endBeatTimerRef.current);
      endBeatTimerRef.current = null;
    }
  }, []);

  const loadLevel = useCallback(
    (idx: number, targetPhase: GamePhase = 'playing') => {
      clearPendingEndBeat();
      const clampedIdx = Math.max(0, Math.min(LEVELS.length - 1, idx));
      const lv = LEVELS[clampedIdx];
      const fresh = createInitialState(lv);

      setLevelIndex(clampedIdx);
      setPuzzleState(fresh);
      setUndoStack([]);
      setEndSnapshot(null);
      setShowLevelModal(false);
      setPhase(targetPhase);
      setFeedbackBanner(null);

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

      // Audio cues scaled to event
      soundEngine.playDispatch();
      if (outcome.spawnedFromTunnel && outcome.spawnedFromTunnel.length > 0) {
        window.setTimeout(() => soundEngine.playTunnelSpawn(), 140);
      }
      if (outcome.boardedCount && outcome.boardedCount > 0) {
        const count = Math.min(outcome.boardedCount, 6);
        for (let i = 0; i < count; i++) {
          window.setTimeout(() => soundEngine.playBoard(i), 220 + i * 75);
        }
      }
      if (outcome.departedBusIds && outcome.departedBusIds.length > 0) {
        window.setTimeout(() => soundEngine.playDepart(), 460);
      }

      // Clear active hint & trigger smooth visual animation
      rendererRef.current?.setHintBusId(null);
      rendererRef.current?.triggerBusDispatchAnimation(
        busBefore,
        outcome.assignedBay!,
        prevSnapshot,
        next,
        (outcome.spawnedFromTunnel ?? []).map((s) => s.bus),
        outcome.departedBusIds ?? []
      );

      setUndoStack((prev) => [...prev.slice(-29), prevSnapshot]);
      setPuzzleState(next);

      // Handle victory or gridlock after a crisp visual beat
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

        const snap: EndSnapshot = {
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
        clearPendingEndBeat();
        endBeatTimerRef.current = window.setTimeout(() => {
          soundEngine.playVictory();
          setEndSnapshot(snap);
          setPhase('gameover');
          rendererRef.current?.setPhase('gameover');
        }, 620);
      } else if (next.status === 'gridlock') {
        const snap: EndSnapshot = {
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
        clearPendingEndBeat();
        endBeatTimerRef.current = window.setTimeout(() => {
          soundEngine.playGridlock();
          setEndSnapshot(snap);
          setPhase('gameover');
          rendererRef.current?.setPhase('gameover');
        }, 560);
      }
    },
    [clearPendingEndBeat, showBanner]
  );

  const handleBusClickRef = useRef(handleBusClick);
  handleBusClickRef.current = handleBusClick;

  // Mount isolated 60fps canvas renderer ONCE
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new BusJamRenderer(canvas, {
      onBusClick: (id) => handleBusClickRef.current(id),
      onSignalLabelChange: (label) => setSignalLabel(label),
    });
    rendererRef.current = renderer;
    renderer.setTrafficDensity(levelRef.current.trafficDensity);
    renderer.setPhase(phaseRef.current);
    renderer.syncPuzzleState(stateRef.current, true);
    setSignalLabel(renderer.getTrafficLightLabel());

    return () => {
      renderer.destroy();
      rendererRef.current = null;
    };
  }, []);

  const handleStartFromTitle = useCallback(() => {
    soundEngine.playClick();
    const targetIdx = LEVELS.findIndex((l) => l.id === currentLevel.id);
    loadLevel(targetIdx >= 0 ? targetIdx : 0, 'playing');
  }, [currentLevel.id, loadLevel]);

  const handleUndo = useCallback(() => {
    clearPendingEndBeat();
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    soundEngine.playClick();
    const prev = stack[stack.length - 1];
    setUndoStack(stack.slice(0, -1));
    setPuzzleState(prev);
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

  const completedCount = Object.values(progress.levels).filter((r) => r.completed).length;

  return (
    <main
      className="relative w-screen h-screen overflow-hidden bg-[#DCE4DA]"
      data-level={currentLevel.id}
      data-moves={puzzleState.moves}
      data-remaining-passengers={puzzleState.passengers.length}
    >
      {/* Isolated Full-Viewport 60fps Live Traffic & Depot Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        aria-label="公交堵塞实时交通调度棋盘"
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
          undoCount={undoStack.length}
          muted={progress.muted}
          speedMultiplier={speedMultiplier}
          signalLabel={signalLabel}
          feedbackBanner={feedbackBanner}
          onUndo={handleUndo}
          onHint={handleHint}
          onUnlockBay={handleUnlockBay}
          onReorderQueue={handleReorderQueue}
          onToggleSignal={handleToggleSignal}
          onToggleSpeed={handleToggleSpeed}
          onOpenLevels={() => {
            soundEngine.playClick();
            setShowLevelModal(true);
          }}
          onToggleMute={handleToggleMute}
          onRestart={() => {
            soundEngine.playClick();
            loadLevel(levelIndex, 'playing');
          }}
          onPause={handlePauseToggle}
        />
      )}

      {/* Single Focused Modal Surface (Level Select / Pause / Victory / Gridlock) */}
      {showLevelModal ? (
        <StatusModal
          mode="levels"
          level={currentLevel}
          progress={progress}
          endSnapshot={endSnapshot}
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
        />
      ) : phase === 'paused' ? (
        <StatusModal
          mode="paused"
          level={currentLevel}
          progress={progress}
          endSnapshot={null}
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
        />
      ) : phase === 'gameover' && endSnapshot ? (
        <StatusModal
          mode={endSnapshot.outcome}
          level={currentLevel}
          progress={progress}
          endSnapshot={endSnapshot}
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
        />
      ) : null}
    </main>
  );
}
