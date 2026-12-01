import React from 'react';
import { LevelConfig, PuzzleState } from '../game/types';

interface GameHudProps {
  level: LevelConfig;
  state: PuzzleState;
  undoCount: number;
  muted: boolean;
  speedMultiplier: 1 | 2;
  signalLabel: string;
  feedbackBanner: string | null;
  onUndo: () => void;
  onHint: () => void;
  onUnlockBay: () => void;
  onReorderQueue: () => void;
  onToggleSignal: () => void;
  onToggleSpeed: () => void;
  onOpenLevels: () => void;
  onToggleMute: () => void;
  onRestart: () => void;
  onPause: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  level,
  state,
  undoCount,
  muted,
  speedMultiplier,
  signalLabel,
  feedbackBanner,
  onUndo,
  onHint,
  onUnlockBay,
  onReorderQueue,
  onToggleSignal,
  onToggleSpeed,
  onOpenLevels,
  onToggleMute,
  onRestart,
  onPause,
}) => {
  const remainingPax = state.passengers.length;
  const openBays = state.bays.filter((b) => b === null).length;

  const handleUtilityClick = (
    e: React.MouseEvent<HTMLButtonElement>,
    action: () => void
  ) => {
    e.currentTarget.blur();
    action();
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top Perimeter Transit Signboard Cluster */}
      <div className="flex items-start justify-between gap-2">
        {/* Left: Level Identity & Core Metrics */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-x-4 gap-y-1 bg-[#FAF9F5]/95 border-2 border-[#1C232B] rounded-xl px-3.5 py-2 shadow-[0_6px_18px_rgba(28,35,43,0.14)]">
          <div className="flex items-baseline gap-2">
            <span className="font-mono-num text-xs font-bold text-[#D97706] whitespace-nowrap">
              L{String(level.id).padStart(2, '0')}
            </span>
            <h1 className="font-display text-sm sm:text-base font-extrabold text-[#1C232B] whitespace-nowrap">
              {level.name}
            </h1>
            <span className="hidden md:inline text-xs text-[#64748B] whitespace-nowrap">
              · {level.difficulty}
            </span>
          </div>

          <div className="h-4 w-px bg-[#1C232B]/15 hidden sm:block" aria-hidden="true" />

          <div className="flex items-center gap-3.5 text-xs sm:text-sm">
            <div className="flex items-baseline gap-1.5 whitespace-nowrap">
              <span className="text-[11px] font-semibold text-[#64748B]">候车</span>
              <span
                className="font-mono-num text-base sm:text-lg font-bold text-[#1C232B]"
                data-testid="remaining-passengers"
              >
                {remainingPax}
              </span>
              <span className="font-mono-num text-[11px] text-[#64748B]">
                /{state.totalPassengers}
              </span>
            </div>

            <div className="flex items-baseline gap-1.5 whitespace-nowrap">
              <span className="text-[11px] font-semibold text-[#64748B]">调度</span>
              <span
                className="font-mono-num text-base sm:text-lg font-bold text-[#1C232B]"
                data-testid="move-count"
              >
                {state.moves}
              </span>
            </div>

            <div className="hidden sm:flex items-baseline gap-1.5 whitespace-nowrap">
              <span className="text-[11px] font-semibold text-[#64748B]">空泊位</span>
              <span
                className={`font-mono-num text-base font-bold ${
                  openBays <= 1 && remainingPax > 0 ? 'text-[#DC2626]' : 'text-[#059669]'
                }`}
              >
                {openBays}/{state.bayCount}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Compact Square Utility Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => handleUtilityClick(e, onOpenLevels)}
            aria-label="打开关卡列表"
            title="关卡列表"
            className="h-10 px-3 rounded-xl bg-[#FAF9F5]/95 hover:bg-[#ECE9DF] border-2 border-[#1C232B] text-[#1C232B] text-xs font-bold flex items-center gap-1.5 shadow-[0_4px_12px_rgba(28,35,43,0.12)] cursor-pointer transition-transform duration-150 active:scale-95 whitespace-nowrap shrink-0"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
              <rect x="3" y="4" width="7" height="6" rx="1.5" />
              <rect x="14" y="4" width="7" height="6" rx="1.5" />
              <rect x="3" y="14" width="7" height="6" rx="1.5" />
              <rect x="14" y="14" width="7" height="6" rx="1.5" />
            </svg>
            <span className="hidden sm:inline">关卡</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => handleUtilityClick(e, onToggleMute)}
            aria-label={muted ? '取消静音' : '静音'}
            title={muted ? '取消静音 (M)' : '静音 (M)'}
            className="w-10 h-10 rounded-xl bg-[#FAF9F5]/95 hover:bg-[#ECE9DF] border-2 border-[#1C232B] text-[#1C232B] flex items-center justify-center shadow-[0_4px_12px_rgba(28,35,43,0.12)] cursor-pointer transition-transform duration-150 active:scale-95 shrink-0"
          >
            {muted ? (
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <line x1="22" y1="9" x2="16" y2="15" />
                <line x1="16" y1="9" x2="22" y2="15" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => handleUtilityClick(e, onRestart)}
            aria-label="重新开始本关"
            title="重玩本关 (R)"
            className="w-10 h-10 rounded-xl bg-[#FAF9F5]/95 hover:bg-[#ECE9DF] border-2 border-[#1C232B] text-[#1C232B] flex items-center justify-center shadow-[0_4px_12px_rgba(28,35,43,0.12)] cursor-pointer transition-transform duration-150 active:scale-95 shrink-0"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => handleUtilityClick(e, onPause)}
            aria-label="暂停游戏"
            title="暂停 (Esc / P)"
            className="w-10 h-10 rounded-xl bg-[#1C232B] hover:bg-[#2F3A47] border-2 border-[#1C232B] text-[#FAF9F5] flex items-center justify-center shadow-[0_4px_12px_rgba(28,35,43,0.16)] cursor-pointer transition-transform duration-150 active:scale-95 shrink-0"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          </button>
        </div>
      </div>

      {/* Transient Feedback Line (never blocks central grid) */}
      {feedbackBanner && (
        <div className="mx-auto mt-auto mb-2 px-4 py-1.5 rounded-lg bg-[#1C232B]/92 text-[#FAF9F5] text-xs sm:text-sm font-medium shadow-md">
          {feedbackBanner}
        </div>
      )}

      {/* Bottom Unified Dispatch Control Dock */}
      <div className="flex justify-center">
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 bg-[#FAF9F5]/95 border-2 border-[#1C232B] rounded-2xl p-1.5 shadow-[0_10px_28px_rgba(28,35,43,0.18)] max-w-full overflow-x-auto">
          {/* Undo */}
          <button
            type="button"
            tabIndex={-1}
            disabled={undoCount === 0}
            onClick={(e) => handleUtilityClick(e, onUndo)}
            aria-label="撤回上一步调度"
            className={`min-h-[42px] px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-transform duration-150 whitespace-nowrap shrink-0 ${
              undoCount === 0
                ? 'bg-[#ECE9DF]/60 text-[#94A3B8] cursor-not-allowed'
                : 'bg-[#ECE9DF] hover:bg-[#E2DEC9] active:scale-95 text-[#1C232B] cursor-pointer'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M9 14L4 9l5-5" />
              <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
            </svg>
            <span>撤回</span>
            <span className="font-mono-num text-[11px] opacity-70">[Z]</span>
          </button>

          {/* Solver Smart Hint */}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => handleUtilityClick(e, onHint)}
            aria-label="智能求解提示"
            className="min-h-[42px] px-3 sm:px-3.5 py-2 rounded-xl bg-[#FEF3C7] hover:bg-[#FDE68A] active:scale-95 text-[#92400E] border border-[#D97706]/30 text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-transform duration-150 cursor-pointer whitespace-nowrap shrink-0"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M9 18h6" />
              <path d="M10 22h4" />
              <path d="M12 2a7 7 0 0 0-4 12.7c.7.6 1 1.3 1 2.3h6c0-1 .3-1.7 1-2.3A7 7 0 0 0 12 2z" />
            </svg>
            <span>提示</span>
            <span className="font-mono-num text-[11px] opacity-75">[H]</span>
          </button>

          {/* Emergency +1 VIP Bay */}
          <button
            type="button"
            tabIndex={-1}
            disabled={state.extraBayUsed || state.bayCount >= state.maxBays}
            onClick={(e) => handleUtilityClick(e, onUnlockBay)}
            aria-label="扩容1个临时泊位"
            className={`min-h-[42px] px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-transform duration-150 whitespace-nowrap shrink-0 ${
              state.extraBayUsed || state.bayCount >= state.maxBays
                ? 'bg-[#ECE9DF]/60 text-[#94A3B8] cursor-not-allowed'
                : 'bg-[#DBEAFE] hover:bg-[#BFDBFE] active:scale-95 text-[#1E40AF] border border-[#2563EB]/25 cursor-pointer'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.4">
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span>+1泊位</span>
          </button>

          {/* Queue Smart Reorder */}
          <button
            type="button"
            tabIndex={-1}
            disabled={state.shuffleUsed}
            onClick={(e) => handleUtilityClick(e, onReorderQueue)}
            aria-label="优先重排匹配候车乘客"
            className={`min-h-[42px] px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-transform duration-150 whitespace-nowrap shrink-0 ${
              state.shuffleUsed
                ? 'bg-[#ECE9DF]/60 text-[#94A3B8] cursor-not-allowed'
                : 'bg-[#D1FAE5] hover:bg-[#A7F3D0] active:scale-95 text-[#065F46] border border-[#059669]/25 cursor-pointer'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M16 3h5v5" />
              <path d="M4 20L21 3" />
              <path d="M21 16v5h-5" />
              <path d="M15 15l6 6" />
              <path d="M4 4l5 5" />
            </svg>
            <span className="hidden xs:inline">重排候车</span>
            <span className="xs:hidden">重排</span>
          </button>

          <div className="h-6 w-px bg-[#1C232B]/15 hidden sm:block" aria-hidden="true" />

          {/* Live Traffic Light Priority Wave */}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => handleUtilityClick(e, onToggleSignal)}
            aria-label="切换路口绿波信号"
            title="手动切换外环路口信号灯放行方向"
            className="hidden sm:flex min-h-[42px] px-3 py-2 rounded-xl bg-[#ECE9DF] hover:bg-[#E2DEC9] active:scale-95 text-[#1C232B] text-xs font-bold items-center gap-1.5 transition-transform duration-150 cursor-pointer whitespace-nowrap shrink-0"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.1">
              <rect x="7" y="2" width="10" height="20" rx="3" />
              <circle cx="12" cy="7" r="1.6" fill="#EF4444" stroke="none" />
              <circle cx="12" cy="12" r="1.6" fill="#F59E0B" stroke="none" />
              <circle cx="12" cy="17" r="1.6" fill="#22C55E" stroke="none" />
            </svg>
            <span>{signalLabel}</span>
          </button>

          {/* Simulation Speed 1x / 2x */}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => handleUtilityClick(e, onToggleSpeed)}
            aria-label="切换模拟倍速"
            className={`min-h-[42px] px-3 py-2 rounded-xl font-mono-num text-xs font-bold transition-transform duration-150 active:scale-95 cursor-pointer whitespace-nowrap shrink-0 ${
              speedMultiplier === 2
                ? 'bg-[#1C232B] text-[#FDE047]'
                : 'bg-[#ECE9DF] hover:bg-[#E2DEC9] text-[#1C232B]'
            }`}
          >
            {speedMultiplier}×
          </button>
        </div>
      </div>
    </div>
  );
};
