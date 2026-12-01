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
  onResume: () => void;
  onRestart: () => void;
  onNextLevel: () => void;
  onUndoFromGridlock: () => void;
  onRescueBayFromGridlock: () => void;
  onSelectLevel: (levelId: number) => void;
  onReturnTitle: () => void;
  onCloseLevels: () => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  mode,
  level,
  progress,
  endSnapshot,
  onResume,
  onRestart,
  onNextLevel,
  onUndoFromGridlock,
  onRescueBayFromGridlock,
  onSelectLevel,
  onReturnTitle,
  onCloseLevels,
}) => {
  if (mode === 'levels') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#1C232B]/55"
        role="dialog"
        aria-modal="true"
        aria-label="选择调度枢纽关卡"
      >
        <div className="w-full max-w-[680px] max-h-[86vh] flex flex-col bg-[#FAF9F5] border-2 border-[#1C232B] rounded-2xl shadow-[0_24px_60px_rgba(15,23,36,0.32)] overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-[#1C232B]/12">
            <div>
              <h2 className="font-display text-lg font-extrabold text-[#1C232B]">
                城市公交枢纽关卡
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                共 {LEVELS.length} 关 · 逐级解锁双节铰接公交、施工路障与地下隧道
              </p>
            </div>
            <button
              type="button"
              onClick={onCloseLevels}
              aria-label="关闭关卡列表"
              className="w-9 h-9 rounded-lg bg-[#ECE9DF] hover:bg-[#E2DEC9] text-[#1C232B] flex items-center justify-center cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.4">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                  className={`text-left p-3.5 rounded-xl border-2 transition-transform duration-150 ${
                    locked
                      ? 'bg-[#ECE9DF]/55 border-[#1C232B]/10 text-[#94A3B8] cursor-not-allowed'
                      : isCurrent
                        ? 'bg-[#FEF3C7]/70 border-[#D97706] text-[#1C232B] cursor-pointer hover:scale-[1.01]'
                        : 'bg-white border-[#1C232B]/15 hover:border-[#1C232B] text-[#1C232B] cursor-pointer hover:scale-[1.01]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <span className="font-mono-num text-xs font-bold text-[#D97706] shrink-0">
                        {String(lv.id).padStart(2, '0')}
                      </span>
                      <span className="font-bold text-sm truncate">{lv.name}</span>
                    </div>
                    <span className="text-xs font-medium text-[#64748B] shrink-0">
                      {locked ? '未解锁' : lv.difficulty}
                    </span>
                  </div>

                  <p className="text-xs text-[#64748B] mt-1 line-clamp-1">{lv.subtitle}</p>

                  <div className="flex items-center justify-between mt-2.5 text-xs">
                    <span className="font-mono-num text-[#475569]">
                      {lv.cols}×{lv.rows} · {lv.passengers.length}人
                    </span>
                    <div className="flex items-center gap-0.5" aria-label={rec ? `${rec.stars}星` : '未通关'}>
                      {[1, 2, 3].map((s) => (
                        <svg
                          key={s}
                          viewBox="0 0 24 24"
                          className={`w-3.5 h-3.5 ${
                            rec && rec.stars >= s ? 'text-[#F59E0B]' : 'text-[#CBD5E1]'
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

  if (mode === 'paused') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#1C232B]/55"
        role="dialog"
        aria-modal="true"
        aria-label="游戏已暂停"
      >
        <div className="w-full max-w-[380px] bg-[#FAF9F5] border-2 border-[#1C232B] rounded-2xl shadow-[0_24px_60px_rgba(15,23,36,0.3)] p-7 text-center">
          <p className="font-mono-num text-xs font-bold text-[#64748B] tracking-wider">
            第 {level.id} 关 · {level.name}
          </p>
          <h2 className="font-display text-2xl font-extrabold text-[#1C232B] mt-1 mb-6">
            调度已暂停
          </h2>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#1C232B] hover:bg-[#2F3A47] text-[#FAF9F5] font-bold text-sm cursor-pointer transition-transform duration-150 active:scale-[0.98]"
            >
              继续调度
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-[#ECE9DF] hover:bg-[#E2DEC9] text-[#1C232B] font-semibold text-sm cursor-pointer transition-transform duration-150 active:scale-[0.98]"
            >
              重新开始本关
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-transparent hover:bg-[#ECE9DF]/70 text-[#475569] font-semibold text-sm cursor-pointer transition-colors"
            >
              返回主界面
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
        className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#1C232B]/55"
        role="dialog"
        aria-modal="true"
        aria-label="调度通关"
      >
        <div className="w-full max-w-[420px] bg-[#FAF9F5] border-2 border-[#1C232B] rounded-2xl shadow-[0_24px_60px_rgba(15,23,36,0.34)] p-7 text-center">
          <p className="font-mono-num text-xs font-bold text-[#059669] tracking-wider">
            第 {endSnapshot.levelId} 关 · {endSnapshot.levelName}
          </p>
          <h2 className="font-display text-2xl font-extrabold text-[#1C232B] mt-1">
            枢纽全线畅通
          </h2>

          {/* Star mastery display */}
          <div className="flex items-center justify-center gap-2 my-5" aria-label={`获得 ${endSnapshot.stars} 颗星`}>
            {[1, 2, 3].map((s) => (
              <svg
                key={s}
                viewBox="0 0 24 24"
                className={`w-10 h-10 ${
                  endSnapshot.stars >= s ? 'text-[#F59E0B]' : 'text-[#CBD5E1]'
                }`}
                fill="currentColor"
              >
                <path d="M12 2l2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.1-1.01L12 2z" />
              </svg>
            ))}
          </div>

          {/* 3 Clean Tabular Stat Tiles */}
          <div className="grid grid-cols-3 gap-2.5 mb-6">
            <div className="bg-[#ECE9DF]/80 rounded-xl p-3">
              <div className="text-[11px] font-semibold text-[#64748B]">总调度次数</div>
              <div className="font-mono-num text-xl font-extrabold text-[#1C232B] mt-0.5">
                {endSnapshot.moves}
              </div>
            </div>
            <div className="bg-[#ECE9DF]/80 rounded-xl p-3">
              <div className="text-[11px] font-semibold text-[#64748B]">标准参考</div>
              <div className="font-mono-num text-xl font-extrabold text-[#1C232B] mt-0.5">
                {endSnapshot.parMoves}
              </div>
            </div>
            <div className="bg-[#ECE9DF]/80 rounded-xl p-3">
              <div className="text-[11px] font-semibold text-[#64748B]">接驳乘客</div>
              <div className="font-mono-num text-xl font-extrabold text-[#059669] mt-0.5">
                {endSnapshot.totalPassengers}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            {hasNext ? (
              <button
                type="button"
                data-start="true"
                onClick={onNextLevel}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#059669] hover:bg-[#047857] text-white font-bold text-base cursor-pointer transition-transform duration-150 active:scale-[0.98]"
              >
                进入第 {endSnapshot.levelId + 1} 关
              </button>
            ) : (
              <button
                type="button"
                data-start="true"
                onClick={onReturnTitle}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#059669] hover:bg-[#047857] text-white font-bold text-base cursor-pointer transition-transform duration-150 active:scale-[0.98]"
              >
                全关卡制霸 · 返回主界面
              </button>
            )}
            <button
              type="button"
              onClick={onRestart}
              className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-[#ECE9DF] hover:bg-[#E2DEC9] text-[#1C232B] font-semibold text-sm cursor-pointer"
            >
              再玩一次本关
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'gridlock' && endSnapshot) {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#1C232B]/55"
        role="dialog"
        aria-modal="true"
        aria-label="站台发生堵塞"
      >
        <div className="w-full max-w-[420px] bg-[#FAF9F5] border-2 border-[#1C232B] rounded-2xl shadow-[0_24px_60px_rgba(15,23,36,0.34)] p-7 text-center">
          <p className="font-mono-num text-xs font-bold text-[#DC2626] tracking-wider">
            第 {endSnapshot.levelId} 关 · 站台泊位已满
          </p>
          <h2 className="font-display text-2xl font-extrabold text-[#1C232B] mt-1">
            公交站台堵塞
          </h2>
          <p className="text-sm text-[#475569] mt-2 mb-5">
            所有泊位均被非队首线路的公交占满，当前候车乘客无法上车。
          </p>

          <div className="grid grid-cols-2 gap-2.5 mb-6">
            <div className="bg-[#ECE9DF]/80 rounded-xl p-3">
              <div className="text-[11px] font-semibold text-[#64748B]">接驳进度</div>
              <div className="font-mono-num text-xl font-extrabold text-[#1C232B] mt-0.5">
                {endSnapshot.boardedPassengers}/{endSnapshot.totalPassengers}
              </div>
            </div>
            <div className="bg-[#ECE9DF]/80 rounded-xl p-3">
              <div className="text-[11px] font-semibold text-[#64748B]">已调度车次</div>
              <div className="font-mono-num text-xl font-extrabold text-[#1C232B] mt-0.5">
                {endSnapshot.moves}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            {endSnapshot.canRescueWithBay && (
              <button
                type="button"
                onClick={onRescueBayFromGridlock}
                className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-sm cursor-pointer transition-transform duration-150 active:scale-[0.98]"
              >
                启用 +1 临时泊位继续
              </button>
            )}
            {endSnapshot.canUndo && (
              <button
                type="button"
                onClick={onUndoFromGridlock}
                className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#ECE9DF] hover:bg-[#E2DEC9] text-[#1C232B] font-bold text-sm cursor-pointer"
              >
                撤回上一步
              </button>
            )}
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#1C232B] hover:bg-[#2F3A47] text-[#FAF9F5] font-bold text-sm cursor-pointer transition-transform duration-150 active:scale-[0.98]"
            >
              重新开始本关
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
