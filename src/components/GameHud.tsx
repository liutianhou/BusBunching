import React from 'react';
import { LevelConfig, PuzzleState } from '../game/types';

interface GameHudProps {
  level: LevelConfig;
  state: PuzzleState;
  remainingVisiblePassengers: number;
  undoCount: number;
  speedMultiplier: 1 | 2;
  feedbackBanner: string | null;
  onUndo: () => void;
  onHint: () => void;
  onUnlockBay: () => void;
  onReorderQueue: () => void;
  onToggleSpeed: () => void;
  onOpenLevels: () => void;
  onPause: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  level,
  state,
  remainingVisiblePassengers,
  undoCount,
  speedMultiplier,
  feedbackBanner,
  onUndo,
  onHint,
  onUnlockBay,
  onReorderQueue,
  onToggleSpeed,
  onOpenLevels,
  onPause,
}) => {
  const boardedVisible = Math.max(0, state.totalPassengers - remainingVisiblePassengers);
  const progressPct =
    state.totalPassengers > 0
      ? Math.min(100, Math.round((boardedVisible / state.totalPassengers) * 100))
      : 100;

  const handleUtilityClick = (
    e: React.MouseEvent<HTMLButtonElement>,
    action: () => void
  ) => {
    e.currentTarget.blur();
    action();
  };

  const canUnlockBay = !state.extraBayUsed && state.bayCount < state.maxBays;
  const canReorder = !state.shuffleUsed;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between px-3 pt-2.5 pb-3 sm:px-5 sm:pt-3.5 sm:pb-4">
      {/* Top Cartoon Mobile HUD Row (Settings Gear | Level X | 0% Star Pill) */}
      <div className="flex items-center justify-between gap-2">
        {/* Top-Left: Glossy Blue Gear Settings + Levels Button */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => handleUtilityClick(e, onPause)}
            aria-label="打开设置与暂停菜单"
            title="暂停与设置 (Esc / P)"
            className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl glossy-btn-blue text-white flex items-center justify-center cursor-pointer transition-transform duration-100 shrink-0"
          >
            <svg viewBox="0 0 24 24" className="w-6 h-6 drop-shadow-[0_1.5px_0_rgba(16,45,98,0.8)]" fill="currentColor">
              <path d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7.1 7.1 0 0 0-1.63-.94l-.36-2.54a.49.49 0 0 0-.49-.42h-3.84a.49.49 0 0 0-.49.42l-.36 2.54c-.59.24-1.13.56-1.63.94l-2.39-.96a.5.5 0 0 0-.61.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32a.5.5 0 0 0 .61.22l2.39-.96c.5.38 1.04.7 1.63.94l.36 2.54a.49.49 0 0 0 .49.42h3.84a.49.49 0 0 0 .49-.42l.36-2.54c.59-.24 1.13-.56 1.63-.94l2.39.96a.5.5 0 0 0 .61-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7z" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => handleUtilityClick(e, onOpenLevels)}
            aria-label="打开关卡列表"
            title="选择关卡"
            className="h-11 sm:h-12 px-3 rounded-2xl glossy-btn-blue text-white font-extrabold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer transition-transform duration-100 whitespace-nowrap shrink-0"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
              <rect x="3" y="3" width="7" height="7" rx="1.8" />
              <rect x="14" y="3" width="7" height="7" rx="1.8" />
              <rect x="3" y="14" width="7" height="7" rx="1.8" />
              <rect x="14" y="14" width="7" height="7" rx="1.8" />
            </svg>
            <span className="hidden sm:inline cartoon-stroke-sm">关卡</span>
          </button>
        </div>

        {/* Top-Center: Bold Cartoon-Stroked Level Title */}
        <div className="flex flex-col items-center pointer-events-none select-none">
          <h1 className="font-display text-2xl sm:text-3xl font-black text-white cartoon-stroke tracking-wider leading-none">
            关卡 {level.id}
          </h1>
          <span className="sr-only" data-testid="remaining-passengers">
            {remainingVisiblePassengers}
          </span>
          <span className="sr-only" data-testid="move-count">
            {state.moves}
          </span>
        </div>

        {/* Top-Right: Dark Progress Pill + Oversized Glossy Golden Star (matching Screenshot 3!) */}
        <div className="pointer-events-auto flex items-center">
          <div className="relative flex items-center bg-[#18263D]/90 border-2 border-[#0E1A2D] rounded-xl pl-3.5 pr-7 py-1.5 shadow-[0_3px_0_rgba(14,26,45,0.65)]">
            <span className="font-mono-num text-sm sm:text-base font-black text-white tracking-tight">
              {progressPct}%
            </span>
            {/* Oversized 3D Golden Star overlapping right edge */}
            <svg
              viewBox="0 0 36 36"
              className="w-9 h-9 sm:w-10 sm:h-10 absolute -right-4 -top-2 drop-shadow-[0_3px_0_#7C2D08]"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="hud-gold-star" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FFF078" />
                  <stop offset="55%" stopColor="#FACC15" />
                  <stop offset="100%" stopColor="#EA8C00" />
                </linearGradient>
              </defs>
              <path
                d="M18 3.2l4.4 9 9.9 1.4-7.2 7 1.7 9.8-8.8-4.6-8.8 4.6 1.7-9.8-7.2-7 9.9-1.4z"
                fill="url(#hud-gold-star)"
                stroke="#7C2D08"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div className="w-3" aria-hidden="true" />
        </div>
      </div>

      {/* Transient Feedback Banner */}
      {feedbackBanner && (
        <div className="mx-auto mt-auto mb-2 px-4 py-1.5 rounded-xl bg-[#162744]/95 border-2 border-[#60A5FA] text-white text-xs sm:text-sm font-bold shadow-lg">
          {feedbackBanner}
        </div>
      )}

      {/* Bottom Glossy Blue 3D Booster Pedestals (matching Screenshot 3!) */}
      <div className="flex justify-center">
        <div
          data-tutorial-target="toolbar"
          className="pointer-events-auto flex items-end justify-center gap-3 sm:gap-5 px-2 py-1"
        >
          {/* Pedestal 1: Undo [Z] */}
          <button
            type="button"
            tabIndex={-1}
            disabled={undoCount === 0}
            onClick={(e) => handleUtilityClick(e, onUndo)}
            aria-label="撤回上一步调度"
            className={`group relative flex flex-col items-center transition-transform duration-100 ${
              undoCount === 0 ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer active:translate-y-1'
            }`}
          >
            <div className="relative w-14 h-11 sm:w-16 sm:h-12 flex items-center justify-center">
              {/* 3D Blue Pedestal Disc */}
              <div className="absolute bottom-0 inset-x-0 h-7 sm:h-8 rounded-full bg-gradient-to-b from-[#49A5FF] to-[#1D73E6] border-[2.5px] border-[#133163] shadow-[0_4px_0_#133163,inset_0_2px_0_rgba(255,255,255,0.55)]" />
              {/* Floating Undo Icon */}
              <svg
                viewBox="0 0 32 32"
                className="relative z-10 w-8 h-8 sm:w-9 sm:h-9 -mt-3 drop-shadow-[0_2px_0_#133163]"
                fill="none"
              >
                <path
                  d="M12 19L6 13l6-6"
                  stroke="#FDE047"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M7 13h12.5a6.5 6.5 0 0 1 0 13H15"
                  stroke="#FDE047"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              </svg>
              {undoCount > 0 && (
                <span className="absolute -top-2 -right-1 z-20 min-w-[22px] h-[22px] px-1 rounded-lg bg-[#EC3A9F] border-2 border-[#162744] text-white font-mono-num text-[11px] font-black flex items-center justify-center shadow-sm">
                  {undoCount}
                </span>
              )}
            </div>
            <span className="mt-1 text-xs sm:text-sm font-black text-white cartoon-stroke-sm whitespace-nowrap">
              撤回
            </span>
          </button>

          {/* Pedestal 2: Smart Solver Hint [H] */}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => handleUtilityClick(e, onHint)}
            aria-label="智能求解提示"
            className="group relative flex flex-col items-center cursor-pointer transition-transform duration-100 active:translate-y-1"
          >
            <div className="relative w-14 h-11 sm:w-16 sm:h-12 flex items-center justify-center">
              <div className="absolute bottom-0 inset-x-0 h-7 sm:h-8 rounded-full bg-gradient-to-b from-[#49A5FF] to-[#1D73E6] border-[2.5px] border-[#133163] shadow-[0_4px_0_#133163,inset_0_2px_0_rgba(255,255,255,0.55)]" />
              <svg
                viewBox="0 0 36 36"
                className="relative z-10 w-9 h-9 sm:w-10 sm:h-10 -mt-4 drop-shadow-[0_2.5px_0_#7C2D08]"
                fill="none"
              >
                <path
                  d="M18 5a9 9 0 0 0-5.4 16.2c1 .8 1.6 1.8 1.8 3.3h7.2c.2-1.5.8-2.5 1.8-3.3A9 9 0 0 0 18 5z"
                  fill="#FDE047"
                  stroke="#7C2D08"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />
                <rect x="14" y="25.5" width="8" height="3" rx="1.5" fill="#CBD5E1" stroke="#162744" strokeWidth="1.6" />
                <rect x="15.5" y="29" width="5" height="2.4" rx="1.2" fill="#94A3B8" stroke="#162744" strokeWidth="1.4" />
              </svg>
            </div>
            <span className="mt-1 text-xs sm:text-sm font-black text-white cartoon-stroke-sm whitespace-nowrap">
              提示
            </span>
          </button>

          {/* Pedestal 3: Emergency +1 VIP Bay */}
          <button
            type="button"
            tabIndex={-1}
            disabled={!canUnlockBay}
            onClick={(e) => handleUtilityClick(e, onUnlockBay)}
            aria-label="扩容1个临时泊位"
            className={`group relative flex flex-col items-center transition-transform duration-100 ${
              !canUnlockBay ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer active:translate-y-1'
            }`}
          >
            <div className="relative w-14 h-11 sm:w-16 sm:h-12 flex items-center justify-center">
              <div className="absolute bottom-0 inset-x-0 h-7 sm:h-8 rounded-full bg-gradient-to-b from-[#49A5FF] to-[#1D73E6] border-[2.5px] border-[#133163] shadow-[0_4px_0_#133163,inset_0_2px_0_rgba(255,255,255,0.55)]" />
              <div className="relative z-10 -mt-4 w-9 h-9 rounded-full bg-gradient-to-b from-[#5EE82A] to-[#22B50E] border-2 border-[#144E0A] flex items-center justify-center shadow-[0_3px_0_#144E0A]">
                <svg viewBox="0 0 24 24" className="w-5 h-5 text-white" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round">
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </div>
              {canUnlockBay && (
                <span className="absolute -top-2 -right-1 z-20 min-w-[22px] h-[22px] px-1 rounded-lg bg-[#EC3A9F] border-2 border-[#162744] text-white font-mono-num text-[11px] font-black flex items-center justify-center shadow-sm">
                  1
                </span>
              )}
            </div>
            <span className="mt-1 text-xs sm:text-sm font-black text-white cartoon-stroke-sm whitespace-nowrap">
              +1泊位
            </span>
          </button>

          {/* Pedestal 4: Shuffle / Reorder Queue (Yellow Toy Bus + Swap Icon from Screenshot 1 & 3!) */}
          <button
            type="button"
            tabIndex={-1}
            disabled={!canReorder}
            onClick={(e) => handleUtilityClick(e, onReorderQueue)}
            aria-label="优先重排匹配候车乘客"
            className={`group relative flex flex-col items-center transition-transform duration-100 ${
              !canReorder ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer active:translate-y-1'
            }`}
          >
            <div className="relative w-14 h-11 sm:w-16 sm:h-12 flex items-center justify-center">
              <div className="absolute bottom-0 inset-x-0 h-7 sm:h-8 rounded-full bg-gradient-to-b from-[#49A5FF] to-[#1D73E6] border-[2.5px] border-[#133163] shadow-[0_4px_0_#133163,inset_0_2px_0_rgba(255,255,255,0.55)]" />
              {/* Cute Yellow Toy Bus + Swap Arrows SVG */}
              <svg
                viewBox="0 0 44 34"
                className="relative z-10 w-11 h-9 -mt-4 drop-shadow-[0_2.5px_0_#162744]"
              >
                {/* Yellow bus body */}
                <rect x="8" y="6" width="30" height="19" rx="5" fill="#FACC15" stroke="#162744" strokeWidth="2.4" />
                <rect x="11" y="9" width="24" height="6" rx="2" fill="#FFE875" />
                {/* Bus windows */}
                <rect x="12" y="13" width="6" height="5" rx="1" fill="#1E3A5F" />
                <rect x="20" y="13" width="6" height="5" rx="1" fill="#1E3A5F" />
                <rect x="28" y="13" width="6" height="5" rx="1" fill="#1E3A5F" />
                {/* Wheels */}
                <circle cx="15" cy="25" r="3.4" fill="#1E293B" stroke="#162744" strokeWidth="1.5" />
                <circle cx="31" cy="25" r="3.4" fill="#1E293B" stroke="#162744" strokeWidth="1.5" />
                {/* Crisp white swap badge */}
                <circle cx="11" cy="18" r="7.5" fill="#FFFFFF" stroke="#162744" strokeWidth="2.2" />
                <path
                  d="M7.8 16.8c.8-2 3.2-2.8 5-1.6M14.2 19.2c-.8 2-3.2 2.8-5 1.6"
                  fill="none"
                  stroke="#162744"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                />
              </svg>
              {canReorder && (
                <span className="absolute -top-2 -right-1 z-20 min-w-[22px] h-[22px] px-1 rounded-lg bg-[#EC3A9F] border-2 border-[#162744] text-white font-mono-num text-[11px] font-black flex items-center justify-center shadow-sm">
                  1
                </span>
              )}
            </div>
            <span className="mt-1 text-xs sm:text-sm font-black text-white cartoon-stroke-sm whitespace-nowrap">
              随机
            </span>
          </button>

          {/* Compact Speed Multiplier Pedestal (1x / 2x) */}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => handleUtilityClick(e, onToggleSpeed)}
            aria-label="切换模拟倍速"
            className="group relative flex flex-col items-center cursor-pointer transition-transform duration-100 active:translate-y-1"
          >
            <div className="relative w-12 h-11 sm:w-14 sm:h-12 flex items-center justify-center">
              <div
                className={`absolute bottom-0 inset-x-0 h-7 sm:h-8 rounded-full border-[2.5px] border-[#133163] shadow-[0_4px_0_#133163,inset_0_2px_0_rgba(255,255,255,0.55)] ${
                  speedMultiplier === 2
                    ? 'bg-gradient-to-b from-[#FDE047] to-[#EA9B08]'
                    : 'bg-gradient-to-b from-[#49A5FF] to-[#1D73E6]'
                }`}
              />
              <span className="relative z-10 -mt-2 font-mono-num text-base sm:text-lg font-black text-white cartoon-stroke-sm">
                {speedMultiplier}×
              </span>
            </div>
            <span className="mt-1 text-xs sm:text-sm font-black text-white cartoon-stroke-sm whitespace-nowrap">
              倍速
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
