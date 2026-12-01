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
      className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-6"
      role="region"
      aria-label="汽车堵塞主菜单"
    >
      {/* Top Row: Compact Glossy Progress Badge */}
      <div className="flex items-center justify-between">
        <div className="pointer-events-auto flex items-center gap-2 bg-[#18263D]/90 border-2 border-[#0E1A2D] text-white px-3.5 py-1.5 rounded-2xl shadow-[0_3px_0_rgba(14,26,45,0.65)] text-xs font-extrabold">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#4ADE80]" aria-hidden="true" />
          <span>停车场疏通 · 实时交通拼图</span>
        </div>

        {completedCount > 0 && (
          <div className="bg-[#18263D]/90 border-2 border-[#0E1A2D] text-[#FFE652] px-3.5 py-1.5 rounded-2xl shadow-[0_3px_0_rgba(14,26,45,0.65)] font-mono-num text-xs font-black">
            已通关 {completedCount}/{totalLevels}
          </div>
        )}
      </div>

      {/* Center Focal Toy-3D Title Lockup + Glossy Play CTA (inspired by Screenshot 1!) */}
      <div className="flex items-center justify-center my-auto">
        <div className="pointer-events-auto w-full max-w-[420px] glossy-panel-blue rounded-3xl px-6 py-7 sm:px-8 sm:py-8 text-center">
          {/* Bespoke Glossy Toy-3D Bus Emblem SVG */}
          <div className="flex justify-center mb-3">
            <svg
              viewBox="0 0 320 118"
              className="w-full max-w-[295px] h-auto"
              role="img"
              aria-label="汽车堵塞游戏徽标"
            >
              <defs>
                <radialGradient id="title-sunburst" cx="50%" cy="42%" r="50%">
                  <stop offset="0%" stopColor="#FFF7B0" stopOpacity="0.88" />
                  <stop offset="100%" stopColor="#FFE047" stopOpacity="0" />
                </radialGradient>
                <linearGradient id="title-bus-yellow" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FFE963" />
                  <stop offset="100%" stopColor="#F5A60A" />
                </linearGradient>
              </defs>

              {/* Soft sunlit glow behind toy bus */}
              <ellipse cx="160" cy="40" rx="92" ry="38" fill="url(#title-sunburst)" />

              {/* Cute 3D Glossy Yellow Bus Illustration */}
              <g transform="translate(102, 8)">
                <ellipse cx="58" cy="46" rx="50" ry="7" fill="rgba(16,38,78,0.34)" />
                {/* Rear pink mini-car peeking */}
                <rect x="-14" y="18" width="34" height="22" rx="7" fill="#EC3A9F" stroke="#162744" strokeWidth="2.6" />
                <rect x="-8" y="21" width="22" height="7" rx="3" fill="#FF85CF" />
                <circle cx="-4" cy="41" r="5" fill="#1E293B" stroke="#162744" strokeWidth="2" />
                {/* Right blue mini-car peeking */}
                <rect x="96" y="18" width="34" height="22" rx="7" fill="#1E82FA" stroke="#162744" strokeWidth="2.6" />
                <rect x="102" y="21" width="22" height="7" rx="3" fill="#60B3FF" />
                <circle cx="118" cy="41" r="5" fill="#1E293B" stroke="#162744" strokeWidth="2" />

                {/* Hero Yellow Toy Bus */}
                <rect x="10" y="6" width="96" height="36" rx="10" fill="url(#title-bus-yellow)" stroke="#162744" strokeWidth="3" />
                <rect x="18" y="10" width="80" height="8" rx="4" fill="#FFF49C" opacity="0.85" />
                {/* Side windows */}
                <rect x="20" y="20" width="14" height="10" rx="2.5" fill="#223D6B" stroke="#162744" strokeWidth="1.6" />
                <rect x="38" y="20" width="14" height="10" rx="2.5" fill="#223D6B" stroke="#162744" strokeWidth="1.6" />
                <rect x="56" y="20" width="14" height="10" rx="2.5" fill="#223D6B" stroke="#162744" strokeWidth="1.6" />
                <rect x="75" y="19" width="21" height="12" rx="3" fill="#3B6AA8" stroke="#162744" strokeWidth="1.6" />
                {/* Headlight */}
                <circle cx="101" cy="34" r="3.4" fill="#FEF08A" stroke="#162744" strokeWidth="1.4" />
                {/* Chunky wheels */}
                <circle cx="32" cy="42" r="7" fill="#1E293B" stroke="#162744" strokeWidth="2.4" />
                <circle cx="32" cy="42" r="2.8" fill="#CBD5E1" />
                <circle cx="84" cy="42" r="7" fill="#1E293B" stroke="#162744" strokeWidth="2.4" />
                <circle cx="84" cy="42" r="2.8" fill="#CBD5E1" />
              </g>

              {/* Main Bold Cartoon Outlined Wordmark */}
              <text
                x="160"
                y="98"
                textAnchor="middle"
                fontSize="46"
                fontWeight="900"
                letterSpacing="4"
                fill="#FFFFFF"
                stroke="#162744"
                strokeWidth="7"
                paintOrder="stroke fill"
                fontFamily="Noto Sans SC, Plus Jakarta Sans, sans-serif"
              >
                汽车堵塞
              </text>
            </svg>
          </div>

          <p className="text-xs sm:text-sm font-bold text-[#EAF3FF] leading-relaxed mb-6 max-w-[34ch] mx-auto drop-shadow-[0_1.5px_0_rgba(16,45,98,0.7)]">
            点击畅通的彩色车辆驶入上方斜泊位，接走同色乘客，疏通拥堵停车场！
          </p>

          {/* Juicy Play & Level Select Actions */}
          <div className="flex flex-col gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="w-full h-16 rounded-2xl glossy-btn-purple text-white font-display font-black text-2xl cartoon-stroke tracking-wider cursor-pointer transition-transform duration-100 flex items-center justify-center gap-2.5"
            >
              <span>{completedCount > 0 ? `关卡 ${currentLevelId}` : '开始疏通'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenLevels}
              className="w-full h-12 rounded-2xl glossy-btn-yellow text-white font-extrabold text-base cartoon-stroke-sm cursor-pointer transition-transform duration-100"
            >
              选择关卡
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Clean Control Hint Strip */}
      <div className="-mx-4 sm:-mx-6 -mb-4 sm:-mb-6 px-4 pt-5 pb-3.5 bg-gradient-to-t from-[#162744]/85 via-[#162744]/55 to-transparent text-center text-xs font-bold text-white/95 tracking-wide">
        点击车辆发车 · Z 撤回 · H 提示 · Esc 暂停 · Enter 开始
      </div>
    </div>
  );
};
