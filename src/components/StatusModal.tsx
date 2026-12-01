import React from 'react';
import { LEVELS } from '../game/levels';
import { LevelConfig, SavedProgress } from '../game/types';

export interface EndSnapshot {
  outcome: 'victory' | 'gridlock';
  levelId: number;
  levelName: string;
  moves: number;
  parMoves: number;
  boardedPassengers: number;
  totalPassengers: number;
  stars: number;
  canRescueWithBay: boolean;
  canUndo: boolean;
}

interface StatusModalProps {
  mode: 'paused' | 'victory' | 'gridlock' | 'levels';
  level: LevelConfig;
  progress: SavedProgress;
  endSnapshot: EndSnapshot | null;
  speedMultiplier: 1 | 2;
  signalLabel: string;
  onResume: () => void;
  onRestart: () => void;
  onNextLevel: () => void;
  onUndoFromGridlock: () => void;
  onRescueBayFromGridlock: () => void;
  onSelectLevel: (levelId: number) => void;
  onReturnTitle: () => void;
  onCloseLevels: () => void;
  onReplayTutorial: () => void;
  onToggleMute: () => void;
  onToggleColorblind: () => void;
  onToggleSpeed: () => void;
  onToggleSignal: () => void;
  onOpenLevelsFromPause: () => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  mode,
  level,
  progress,
  endSnapshot,
  speedMultiplier,
  signalLabel,
  onResume,
  onRestart,
  onNextLevel,
  onUndoFromGridlock,
  onRescueBayFromGridlock,
  onSelectLevel,
  onReturnTitle,
  onCloseLevels,
  onReplayTutorial,
  onToggleMute,
  onToggleColorblind,
  onToggleSpeed,
  onToggleSignal,
  onOpenLevelsFromPause,
}) => {
  if (mode === 'levels') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0D1A2F]/68"
        role="dialog"
        aria-modal="true"
        aria-label="选择调度枢纽关卡"
      >
        <div className="w-full max-w-[640px] max-h-[86vh] flex flex-col glossy-panel-blue rounded-3xl overflow-hidden">
          {/* Glossy Royal Blue Header */}
          <div className="relative flex items-center justify-center px-6 py-4 bg-gradient-to-b from-[#2E94FF] to-[#1A73E8] border-b-[3px] border-[#153466]">
            <h2 className="font-display text-2xl font-black text-white cartoon-stroke tracking-wider">
              选择关卡
            </h2>
            <button
              type="button"
              onClick={onCloseLevels}
              aria-label="关闭关卡列表"
              className="absolute right-4 w-10 h-10 rounded-full glossy-btn-red text-white flex items-center justify-center cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
            {LEVELS.map((lv) => {
              const locked = lv.id > progress.highestUnlockedLevel;
              const rec = progress.levels[lv.id];
              const isCurrent = lv.id === level.id;
              return (
                <button
                  key={lv.id}
                  type="button"
                  disabled={locked}
                  onClick={() => onSelectLevel(lv.id)}
                  className={`text-left p-3.5 rounded-2xl border-[2.5px] transition-transform duration-100 ${
                    locked
                      ? 'bg-[#295596]/70 border-[#173668] text-[#A5C3EB] cursor-not-allowed'
                      : isCurrent
                        ? 'bg-gradient-to-b from-[#FFF3B0] to-[#FDE047] border-[#7C3B08] text-[#162744] shadow-[0_4px_0_#7C3B08] cursor-pointer active:translate-y-0.5'
                        : 'bg-[#2B63B2] hover:bg-[#3370C7] border-[#153466] text-white shadow-[0_4px_0_#153466] cursor-pointer active:translate-y-0.5'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <span
                        className={`font-mono-num text-xs font-black px-2 py-0.5 rounded-lg ${
                          isCurrent ? 'bg-[#7C3B08] text-[#FEF08A]' : 'bg-[#16366B] text-[#7DD3FC]'
                        }`}
                      >
                        关卡 {lv.id}
                      </span>
                      <span className="font-extrabold text-sm truncate">{lv.name}</span>
                    </div>
                    <span className={`text-xs font-bold shrink-0 ${isCurrent ? 'text-[#7C3B08]' : 'text-[#BFDBFE]'}`}>
                      {locked ? '未解锁' : lv.difficulty}
                    </span>
                  </div>

                  <div className="flex items-center justify-between mt-2.5 text-xs">
                    <span className={`font-mono-num font-bold ${isCurrent ? 'text-[#475569]' : 'text-[#DBEAFE]'}`}>
                      {lv.cols}×{lv.rows} · {lv.passengers.length}位乘客
                    </span>
                    <div className="flex items-center gap-0.5" aria-label={rec ? `${rec.stars}星` : '未通关'}>
                      {[1, 2, 3].map((s) => (
                        <svg
                          key={s}
                          viewBox="0 0 24 24"
                          className={`w-4 h-4 ${
                            rec && rec.stars >= s ? 'text-[#FACC15]' : 'text-[#16366B]/55'
                          }`}
                          fill="currentColor"
                        >
                          <path d="M12 2l2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.1-1.01L12 2z" />
                        </svg>
                      ))}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Glossy Sky-Blue Pause Modal (faithful to Screenshot 2!)
  if (mode === 'paused') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0D1A2F]/68"
        role="dialog"
        aria-modal="true"
        aria-label="游戏已暂停"
      >
        <div className="w-full max-w-[368px] glossy-panel-blue rounded-3xl overflow-hidden">
          {/* Top Bright Blue Header with Bold White Outlined "暂停" + Red X */}
          <div className="relative flex items-center justify-center px-6 py-4 bg-gradient-to-b from-[#2E94FF] to-[#1A73E8] border-b-[3px] border-[#153466]">
            <h2 className="font-display text-3xl font-black text-white cartoon-stroke tracking-widest">
              暂停
            </h2>
            <button
              type="button"
              onClick={onResume}
              aria-label="关闭暂停弹窗"
              className="absolute right-3.5 w-10 h-10 rounded-full glossy-btn-red text-white flex items-center justify-center cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="p-5 flex flex-col gap-4">
            {/* 3 Glossy Round Blue Icon Buttons (Audio, Speed, Traffic Signal) */}
            <div className="flex items-center justify-around px-2">
              {/* Sound Toggle */}
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={progress.muted ? '开启音效' : '关闭音效'}
                title={progress.muted ? '开启音效' : '关闭音效'}
                className={`w-16 h-16 rounded-full flex items-center justify-center cursor-pointer text-white transition-transform duration-100 ${
                  progress.muted ? 'bg-[#3B6CB0] border-[2.5px] border-[#153466] opacity-75' : 'glossy-btn-blue'
                }`}
              >
                {progress.muted ? (
                  <svg viewBox="0 0 24 24" className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                    <path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor" />
                    <line x1="22" y1="9" x2="16" y2="15" />
                    <line x1="16" y1="9" x2="22" y2="15" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                    <path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor" />
                    <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                    <path d="M19 5.5a9.5 9.5 0 0 1 0 13" />
                  </svg>
                )}
              </button>

              {/* Speed Multiplier Toggle */}
              <button
                type="button"
                onClick={onToggleSpeed}
                aria-label="切换仿真倍速"
                title="切换仿真倍速"
                className="w-16 h-16 rounded-full glossy-btn-blue flex flex-col items-center justify-center cursor-pointer text-white transition-transform duration-100"
              >
                <span className="font-mono-num text-xl font-black leading-none">{speedMultiplier}×</span>
                <span className="text-[10px] font-bold opacity-90 mt-0.5">倍速</span>
              </button>

              {/* Traffic Signal Wave Toggle */}
              <button
                type="button"
                onClick={onToggleSignal}
                aria-label="切换路口绿波信号"
                title={signalLabel}
                className="w-16 h-16 rounded-full glossy-btn-blue flex flex-col items-center justify-center cursor-pointer text-white transition-transform duration-100"
              >
                <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <rect x="7" y="2" width="10" height="20" rx="3" fill="#153466" />
                  <circle cx="12" cy="7" r="1.7" fill="#EF4444" stroke="none" />
                  <circle cx="12" cy="12" r="1.7" fill="#FACC15" stroke="none" />
                  <circle cx="12" cy="17" r="1.7" fill="#4ADE80" stroke="none" />
                </svg>
                <span className="text-[10px] font-bold leading-none mt-0.5">绿波</span>
              </button>
            </div>

            {/* Recessed Deep-Blue Settings Card (matching Screenshot 2!) */}
            <div className="bg-[#2D67B5] border-2 border-[#173B75] rounded-2xl px-4 py-1 shadow-[inset_0_3px_6px_rgba(12,32,68,0.35)]">
              {/* Row 1: Colorblind Mode Toggle */}
              <div className="flex items-center justify-between py-3 border-b border-white/15">
                <div className="flex items-center gap-3 text-white font-extrabold text-base">
                  <svg viewBox="0 0 24 24" className="w-6 h-6 text-white" fill="currentColor">
                    <path d="M12 5C6.5 5 2 12 2 12s4.5 7 10 7 10-7 10-7-4.5-7-10-7zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm0-6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" />
                  </svg>
                  <span>色盲模式</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={progress.colorblindMode}
                  aria-label="切换色盲模式"
                  onClick={onToggleColorblind}
                  className={`relative w-14 h-8 rounded-full border-2 border-[#122D5C] transition-colors cursor-pointer ${
                    progress.colorblindMode ? 'bg-[#44C80A]' : 'bg-[#1D4888]'
                  }`}
                >
                  <span
                    className={`absolute left-0 top-0.5 w-6 h-6 rounded-full bg-white border border-[#16366B] shadow transition-transform ${
                      progress.colorblindMode ? 'translate-x-6' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              {/* Row 2: Replay Interactive Tutorial */}
              <button
                type="button"
                onClick={onReplayTutorial}
                className="w-full flex items-center justify-between py-3 border-b border-white/15 text-white font-extrabold text-base cursor-pointer hover:opacity-90"
              >
                <div className="flex items-center gap-3">
                  <svg viewBox="0 0 24 24" className="w-6 h-6" fill="currentColor">
                    <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm1 15h-2v-2h2zm1.9-6.6-.9.9A2.9 2.9 0 0 0 13 14h-2v-.5a3.9 3.9 0 0 1 1.2-2.8l1.2-1.3A2 2 0 1 0 10 8H8a4 4 0 1 1 6.9 2.4z" />
                  </svg>
                  <span>重看新手引导</span>
                </div>
                <span className="text-white/80 text-sm">▶</span>
              </button>

              {/* Row 3: Open Level Selector */}
              <button
                type="button"
                onClick={onOpenLevelsFromPause}
                className="w-full flex items-center justify-between py-3 text-white font-extrabold text-base cursor-pointer hover:opacity-90"
              >
                <div className="flex items-center gap-3">
                  <svg viewBox="0 0 24 24" className="w-6 h-6" fill="currentColor">
                    <rect x="3" y="3" width="7" height="7" rx="1.8" />
                    <rect x="14" y="3" width="7" height="7" rx="1.8" />
                    <rect x="3" y="14" width="7" height="7" rx="1.8" />
                    <rect x="14" y="14" width="7" height="7" rx="1.8" />
                  </svg>
                  <span>选择关卡（当前第 {level.id} 关）</span>
                </div>
                <span className="text-white/80 text-sm">▶</span>
              </button>
            </div>

            {/* Two Side-by-Side Glossy Buttons: Yellow Restart + Red Home (matching Screenshot 2!) */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onRestart}
                aria-label="重新开始本关"
                title="重新开始本关"
                className="h-14 rounded-2xl glossy-btn-yellow text-white flex items-center justify-center cursor-pointer transition-transform duration-100"
              >
                <svg viewBox="0 0 24 24" className="w-8 h-8 drop-shadow-[0_2px_0_#7C3B08]" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                  <path d="M3 3v5h5" />
                </svg>
              </button>

              <button
                type="button"
                onClick={onReturnTitle}
                aria-label="返回主界面"
                title="返回主界面"
                className="h-14 rounded-2xl glossy-btn-red text-white flex items-center justify-center cursor-pointer transition-transform duration-100"
              >
                <svg viewBox="0 0 24 24" className="w-8 h-8 drop-shadow-[0_2px_0_#691410]" fill="currentColor">
                  <path d="M12 3.2L3 11h2.5v8.5h5v-5.5h3v5.5h5V11H21L12 3.2z" />
                </svg>
              </button>
            </div>

            {/* Big Chunky Glossy Green "继续" CTA (exact match to Screenshot 2!) */}
            <button
              type="button"
              onClick={onResume}
              className="w-full h-16 rounded-2xl glossy-btn-green text-white font-display font-black text-2xl cartoon-stroke-green tracking-widest cursor-pointer transition-transform duration-100"
            >
              继续
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'victory' && endSnapshot) {
    const hasNext = endSnapshot.levelId < LEVELS.length;
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0D1A2F]/72"
        role="dialog"
        aria-modal="true"
        aria-label="调度通关"
      >
        <div className="w-full max-w-[400px] glossy-panel-blue rounded-3xl overflow-hidden text-center">
          <div className="px-6 py-4 bg-gradient-to-b from-[#2E94FF] to-[#1A73E8] border-b-[3px] border-[#153466]">
            <h2 className="font-display text-3xl font-black text-[#FFE652] cartoon-stroke-gold tracking-wider">
              关卡 {endSnapshot.levelId} 通关!
            </h2>
          </div>

          <div className="p-6">
            {/* 3 Oversized Glossy Golden Stars */}
            <div className="flex items-center justify-center gap-3 my-2" aria-label={`获得 ${endSnapshot.stars} 颗星`}>
              {[1, 2, 3].map((s) => (
                <svg
                  key={s}
                  viewBox="0 0 36 36"
                  className={`${s === 2 ? 'w-14 h-14 -mt-3' : 'w-11 h-11'} drop-shadow-[0_3px_0_#7C2D08]`}
                >
                  <path
                    d="M18 3.2l4.4 9 9.9 1.4-7.2 7 1.7 9.8-8.8-4.6-8.8 4.6 1.7-9.8-7.2-7 9.9-1.4z"
                    fill={endSnapshot.stars >= s ? '#FACC15' : '#254C8A'}
                    stroke={endSnapshot.stars >= s ? '#7C2D08' : '#153466'}
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                  />
                </svg>
              ))}
            </div>

            <p className="text-sm font-extrabold text-[#EAF3FF] mb-4">
              {endSnapshot.levelName} · 停车场全线畅通
            </p>

            {/* 3 Recessed Deep-Blue Stat Tiles */}
            <div className="grid grid-cols-3 gap-2.5 mb-5">
              <div className="bg-[#2D67B5] border-2 border-[#173B75] rounded-2xl p-2.5">
                <div className="text-[11px] font-bold text-[#BFDBFE]">发车次数</div>
                <div className="font-mono-num text-xl font-black text-white mt-0.5">
                  {endSnapshot.moves}
                </div>
              </div>
              <div className="bg-[#2D67B5] border-2 border-[#173B75] rounded-2xl p-2.5">
                <div className="text-[11px] font-bold text-[#BFDBFE]">标准参考</div>
                <div className="font-mono-num text-xl font-black text-white mt-0.5">
                  {endSnapshot.parMoves}
                </div>
              </div>
              <div className="bg-[#2D67B5] border-2 border-[#173B75] rounded-2xl p-2.5">
                <div className="text-[11px] font-bold text-[#BFDBFE]">接驳乘客</div>
                <div className="font-mono-num text-xl font-black text-[#FFE652] mt-0.5">
                  {endSnapshot.totalPassengers}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              {hasNext ? (
                <button
                  type="button"
                  data-start="true"
                  onClick={onNextLevel}
                  className="w-full h-14 rounded-2xl glossy-btn-green text-white font-display font-black text-xl cartoon-stroke-green tracking-wider cursor-pointer"
                >
                  下一关 · 关卡 {endSnapshot.levelId + 1}
                </button>
              ) : (
                <button
                  type="button"
                  data-start="true"
                  onClick={onReturnTitle}
                  className="w-full h-14 rounded-2xl glossy-btn-green text-white font-display font-black text-xl cartoon-stroke-green tracking-wider cursor-pointer"
                >
                  全关卡制霸 · 返回主页
                </button>
              )}
              <button
                type="button"
                onClick={onRestart}
                className="w-full h-12 rounded-2xl glossy-btn-yellow text-white font-extrabold text-base cartoon-stroke-sm cursor-pointer"
              >
                再玩一次
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'gridlock' && endSnapshot) {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0D1A2F]/72"
        role="dialog"
        aria-modal="true"
        aria-label="站台发生堵塞"
      >
        <div className="w-full max-w-[390px] glossy-panel-blue rounded-3xl overflow-hidden text-center">
          <div className="px-6 py-4 bg-gradient-to-b from-[#FF6961] to-[#DC2626] border-b-[3px] border-[#691410]">
            <h2 className="font-display text-2xl font-black text-white cartoon-stroke tracking-wider">
              泊位已满!
            </h2>
          </div>

          <div className="p-6">
            <p className="text-sm font-bold text-[#EAF3FF] mb-4 leading-relaxed">
              所有泊位均被非队首颜色的车辆占满，候车乘客暂时无法上车。
            </p>

            <div className="grid grid-cols-2 gap-2.5 mb-5">
              <div className="bg-[#2D67B5] border-2 border-[#173B75] rounded-2xl p-3">
                <div className="text-[11px] font-bold text-[#BFDBFE]">已接驳乘客</div>
                <div className="font-mono-num text-xl font-black text-white mt-0.5">
                  {endSnapshot.boardedPassengers}/{endSnapshot.totalPassengers}
                </div>
              </div>
              <div className="bg-[#2D67B5] border-2 border-[#173B75] rounded-2xl p-3">
                <div className="text-[11px] font-bold text-[#BFDBFE]">已发车次数</div>
                <div className="font-mono-num text-xl font-black text-white mt-0.5">
                  {endSnapshot.moves}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              {endSnapshot.canRescueWithBay && (
                <button
                  type="button"
                  onClick={onRescueBayFromGridlock}
                  className="w-full h-13 rounded-2xl glossy-btn-green text-white font-black text-base cartoon-stroke-green cursor-pointer"
                >
                  解锁 +1 VIP 泊位继续
                </button>
              )}
              {endSnapshot.canUndo && (
                <button
                  type="button"
                  onClick={onUndoFromGridlock}
                  className="w-full h-12 rounded-2xl glossy-btn-yellow text-white font-black text-base cartoon-stroke-sm cursor-pointer"
                >
                  撤回上一步
                </button>
              )}
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="w-full h-12 rounded-2xl glossy-btn-red text-white font-black text-base cartoon-stroke-sm cursor-pointer"
              >
                重新开始本关
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
