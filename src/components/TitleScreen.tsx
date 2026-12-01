import React from 'react';

interface TitleScreenProps {
  currentLevelId: number;
  completedCount: number;
  totalLevels: number;
  onStart: () => void;
  onOpenLevels: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  currentLevelId,
  completedCount,
  totalLevels,
  onStart,
  onOpenLevels,
}) => {
  return (
    <div
      className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-5 sm:p-8"
      role="region"
      aria-label="公交堵塞主菜单"
    >
      {/* Top quiet transit route line marker */}
      <div className="flex items-center justify-between text-xs font-medium text-[#1C232B]/75">
        <div className="flex items-center gap-2 bg-[#FAF9F5]/90 px-3 py-1.5 rounded-md border border-[#1C232B]/12">
          <span className="font-mono-num font-bold text-[#1C232B]">BRT-01</span>
          <span aria-hidden="true">·</span>
          <span>城市公交实时调度模拟</span>
        </div>
        {completedCount > 0 && (
          <div className="bg-[#FAF9F5]/90 px-3 py-1.5 rounded-md border border-[#1C232B]/12 font-mono-num">
            已通关 {completedCount}/{totalLevels} 枢纽
          </div>
        )}
      </div>

      {/* Center focal architectural transit signboard lockup over calm scrim */}
      <div className="flex items-center justify-center my-auto">
        <div className="pointer-events-auto w-full max-w-[460px] bg-[#FAF9F5]/95 border-2 border-[#1C232B] rounded-2xl shadow-[0_20px_50px_rgba(28,35,43,0.22)] px-7 py-8 sm:px-9 sm:py-9 text-center">
          {/* Bespoke Inline SVG Title Emblem Lockup */}
          <div className="flex justify-center mb-5">
            <svg
              viewBox="0 0 360 116"
              className="w-full max-w-[330px] h-auto"
              role="img"
              aria-label="公交堵塞游戏徽标"
            >
              {/* Transit map route rails */}
              <path
                d="M 18 28 H 92 L 108 14 H 252 L 268 28 H 342"
                fill="none"
                stroke="#CBD5E1"
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M 30 98 H 330"
                fill="none"
                stroke="#1C232B"
                strokeWidth="2.5"
                strokeDasharray="8 6"
                strokeOpacity="0.25"
              />

              {/* Colored transit line station nodes */}
              <circle cx="34" cy="28" r="6" fill="#DC2626" stroke="#1C232B" strokeWidth="2" />
              <circle cx="72" cy="28" r="6" fill="#2563EB" stroke="#1C232B" strokeWidth="2" />
              <circle cx="288" cy="28" r="6" fill="#059669" stroke="#1C232B" strokeWidth="2" />
              <circle cx="326" cy="28" r="6" fill="#D97706" stroke="#1C232B" strokeWidth="2" />

              {/* Center stylized top-down BRT bus emblem */}
              <g transform="translate(132, 4)">
                <rect x="0" y="3" width="96" height="24" rx="7" fill="#1C232B" opacity="0.16" />
                <rect x="0" y="0" width="96" height="24" rx="7" fill="#DC2626" stroke="#1C232B" strokeWidth="2.2" />
                <rect x="7" y="4" width="66" height="16" rx="4" fill="#EF4444" />
                {/* Windshield */}
                <rect x="78" y="3.5" width="11" height="17" rx="2.5" fill="#1E293B" />
                {/* Headlights */}
                <rect x="93" y="4" width="3" height="4.5" rx="1" fill="#FEF08A" />
                <rect x="93" y="15.5" width="3" height="4.5" rx="1" fill="#FEF08A" />
                {/* Forward arrow */}
                <path d="M 55 12 L 45 7 L 45 17 Z" fill="#FFFFFF" />
                {/* Route 1 dot */}
                <circle cx="25" cy="12" r="5.5" fill="#FFFFFF" />
                <text
                  x="25"
                  y="15.5"
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="800"
                  fill="#DC2626"
                  fontFamily="JetBrains Mono, monospace"
                >
                  1
                </text>
              </g>

              {/* Main Display Wordmark */}
              <text
                x="180"
                y="78"
                textAnchor="middle"
                fontSize="48"
                fontWeight="900"
                letterSpacing="6"
                fill="#1C232B"
                fontFamily="Noto Sans SC, Plus Jakarta Sans, sans-serif"
              >
                公交堵塞
              </text>

              {/* Subtitle line integrated into SVG lockup */}
              <text
                x="180"
                y="107"
                textAnchor="middle"
                fontSize="12.5"
                fontWeight="700"
                letterSpacing="3.5"
                fill="#475569"
                fontFamily="Plus Jakarta Sans, Noto Sans SC, sans-serif"
              >
                实时交通模拟 · 逻辑调度拼图
              </text>
            </svg>
          </div>

          <p className="text-sm text-[#475569] leading-relaxed mb-7 max-w-[34ch] mx-auto">
            疏通受阻的公交枢纽，让对应线路的车辆驶入站台接驳候车乘客，避免泊位爆满造成全线瘫痪。
          </p>

          {/* Primary & Secondary Actions (<= 2 actions) */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="w-full sm:w-auto min-w-[180px] min-h-[48px] px-7 py-3 rounded-xl bg-[#1C232B] hover:bg-[#2E3844] active:scale-[0.98] text-[#FAF9F5] font-bold text-base tracking-wide transition-transform duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D97706] whitespace-nowrap shrink-0"
            >
              {completedCount > 0 ? `继续第 ${currentLevelId} 关` : '开始调度'}
            </button>

            <button
              type="button"
              onClick={onOpenLevels}
              className="w-full sm:w-auto min-h-[48px] px-5 py-3 rounded-xl bg-[#ECE9DF] hover:bg-[#E2DEC9] active:scale-[0.98] text-[#1C232B] font-semibold text-sm border border-[#1C232B]/15 transition-transform duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1C232B] whitespace-nowrap shrink-0"
            >
              选择关卡
            </button>
          </div>
        </div>
      </div>

      {/* Single flat, borderless control-hint line in bottom safe margin */}
      <div className="-mx-5 sm:-mx-8 -mb-5 sm:-mb-8 px-5 pt-6 pb-4 bg-gradient-to-t from-[#DCE4DA] via-[#DCE4DA]/95 to-transparent text-center text-xs sm:text-[13px] font-semibold text-[#1C232B] tracking-wide">
        点击公交发车 · Z 撤回 · H 智能提示 · Esc 暂停 · M 静音 · Enter 开始
      </div>
    </div>
  );
};
