import React, { useEffect, useState } from 'react';
import { SpotlightRect } from '../game/renderer';

export interface OnboardingStepDef {
  id: 'terminal' | 'bus' | 'depot' | 'toolbar';
  stepNumber: number;
  title: string;
  body: string;
  interactiveBusId?: string;
}

export const ONBOARDING_STEPS: OnboardingStepDef[] = [
  {
    id: 'terminal',
    stepNumber: 1,
    title: '观察候车队列与斜泊位',
    body: '人行道上排着彩色小人队伍，左侧蓝牌显示剩余人数，下方是 P 泊位和可扩展的 + 泊位。只有车辆停稳到泊位后，同色小人才会跑上车！',
  },
  {
    id: 'bus',
    stepNumber: 2,
    title: '点击高亮蓝色车辆发车',
    body: '车顶白色箭头代表行驶方向。这辆蓝色小车前方畅通且匹配队首小人，直接点击高亮框里的蓝色车辆，看它开进泊位并接走乘客吧！',
    interactiveBusId: 'b5',
  },
  {
    id: 'depot',
    stepNumber: 3,
    title: '按顺畅次序疏通停车场',
    body: '如果车头方向被其他车辆或施工路障挡住就无法驶出。多辆车同时进站时，需等当前颜色小人全部坐上车，下一批颜色的小人才会出发。',
  },
  {
    id: 'toolbar',
    stepNumber: 4,
    title: '善用底部道具化解僵局',
    body: '遇到棘手局面时，可使用底部的「撤回」「提示」「+1泊位」或「随机」道具，也能随时切换 2× 倍速加速疏通！',
  },
];

interface OnboardingOverlayProps {
  stepIndex: number;
  waitingForWatch: boolean;
  spotlightRect: SpotlightRect | null;
  onNext: () => void;
  onSkip: () => void;
  onDemoDispatchBus: (busId: string) => void;
}

export const OnboardingOverlay: React.FC<OnboardingOverlayProps> = ({
  stepIndex,
  waitingForWatch,
  spotlightRect,
  onNext,
  onSkip,
  onDemoDispatchBus,
}) => {
  const [viewport, setViewport] = useState({
    w: typeof window !== 'undefined' ? window.innerWidth : 1440,
    h: typeof window !== 'undefined' ? window.innerHeight : 900,
  });

  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const step = ONBOARDING_STEPS[stepIndex];
  if (!step) return null;

  if (waitingForWatch) {
    return (
      <div
        className="fixed inset-x-0 bottom-24 z-30 pointer-events-none flex justify-center px-4"
        role="status"
        aria-live="polite"
      >
        <div className="bg-[#162744]/95 text-white border-2 border-[#FACC15] rounded-2xl px-4 py-2.5 shadow-lg text-xs sm:text-sm font-extrabold flex items-center gap-2.5">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#FACC15]" aria-hidden="true" />
          <span>观察蓝色车辆停入泊位，等待同色小人依次跑上车...</span>
        </div>
      </div>
    );
  }

  const rect = spotlightRect ?? {
    x: viewport.w / 2 - 140,
    y: viewport.h / 2 - 60,
    w: 280,
    h: 120,
  };

  const isInteractiveHole = Boolean(step.interactiveBusId);
  const cardWidth = Math.min(368, viewport.w - 32);
  const cardEstHeight = 208;

  const spaceBelow = viewport.h - (rect.y + rect.h);
  const spaceAbove = rect.y;

  let cardTop: number;
  if (step.id === 'toolbar' || (spaceBelow < cardEstHeight + 24 && spaceAbove > spaceBelow)) {
    cardTop = Math.max(16, rect.y - cardEstHeight - 16);
  } else if (spaceBelow >= cardEstHeight + 20) {
    cardTop = Math.min(viewport.h - cardEstHeight - 16, rect.y + rect.h + 16);
  } else {
    cardTop = Math.max(16, Math.min(rect.y + 12, viewport.h - cardEstHeight - 16));
  }

  const targetCenterX = rect.x + rect.w / 2;
  const cardLeft = Math.max(
    16,
    Math.min(viewport.w - cardWidth - 16, targetCenterX - cardWidth / 2)
  );

  const holeTop = Math.max(0, rect.y);
  const holeLeft = Math.max(0, rect.x);
  const holeRight = Math.min(viewport.w, rect.x + rect.w);
  const holeBottom = Math.min(viewport.h, rect.y + rect.h);

  return (
    <div
      className="fixed inset-0 z-30 pointer-events-none"
      role="dialog"
      aria-modal="true"
      aria-label={`新手调度引导 第 ${step.stepNumber} 步`}
      data-testid="onboarding-overlay"
      data-step={step.id}
    >
      {/* SVG Spotlight Mask (no backdrop-filter, crisp rounded cutout) */}
      <svg
        className="fixed inset-0 w-full h-full pointer-events-none"
        viewBox={`0 0 ${viewport.w} ${viewport.h}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <mask id="bus-jam-spotlight-mask">
            <rect x="0" y="0" width={viewport.w} height={viewport.h} fill="white" />
            <rect
              x={rect.x}
              y={rect.y}
              width={rect.w}
              height={rect.h}
              rx={16}
              ry={16}
              fill="black"
            />
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width={viewport.w}
          height={viewport.h}
          fill="rgba(13, 26, 47, 0.68)"
          mask="url(#bus-jam-spotlight-mask)"
        />
        <rect
          x={rect.x - 2}
          y={rect.y - 2}
          width={rect.w + 4}
          height={rect.h + 4}
          rx={17}
          ry={17}
          fill="none"
          stroke="#FACC15"
          strokeWidth={3.5}
        />
      </svg>

      {/* Click blockers: 4-pane cutout on interactive bus step so clicks hit Canvas directly! */}
      {isInteractiveHole ? (
        <>
          <div className="fixed left-0 top-0 right-0 pointer-events-auto" style={{ height: holeTop }} />
          <div className="fixed left-0 bottom-0 right-0 pointer-events-auto" style={{ top: holeBottom }} />
          <div
            className="fixed left-0 pointer-events-auto"
            style={{ top: holeTop, height: Math.max(0, holeBottom - holeTop), width: holeLeft }}
          />
          <div
            className="fixed right-0 pointer-events-auto"
            style={{ top: holeTop, height: Math.max(0, holeBottom - holeTop), left: holeRight }}
          />
          <div
            className="fixed pointer-events-none flex items-center gap-1 bg-[#FACC15] border-2 border-[#162744] text-[#162744] font-black text-xs px-2.5 py-1 rounded-xl shadow-[0_3px_0_#162744]"
            style={{
              left: Math.min(viewport.w - 110, holeRight + 10),
              top: Math.max(12, holeTop + (holeBottom - holeTop) / 2 - 14),
            }}
          >
            <span>点此发车</span>
          </div>
        </>
      ) : (
        <div className="fixed inset-0 pointer-events-auto" />
      )}

      {/* Glossy Blue Cartoon Guide Card */}
      <div
        className="fixed pointer-events-auto glossy-panel-blue rounded-3xl p-5"
        style={{
          top: cardTop,
          left: cardLeft,
          width: cardWidth,
        }}
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="font-mono-num text-xs font-black text-[#FFE652] cartoon-stroke-sm">
            新手引导 {step.stepNumber}/{ONBOARDING_STEPS.length}
          </span>
          <button
            type="button"
            onClick={onSkip}
            className="text-xs font-extrabold text-[#DBEAFE] hover:text-white px-2 py-1 rounded-lg bg-[#1C498C]/60 cursor-pointer"
          >
            跳过引导
          </button>
        </div>

        <h2 className="font-display text-lg font-black text-white cartoon-stroke-sm mb-1.5">
          {step.title}
        </h2>
        <p className="text-xs sm:text-sm font-semibold text-[#EAF3FF] leading-relaxed mb-4">
          {step.body}
        </p>

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {ONBOARDING_STEPS.map((s, idx) => (
              <span
                key={s.id}
                className={`h-2 rounded-full transition-all duration-150 border border-[#153466] ${
                  idx === stepIndex
                    ? 'w-6 bg-[#FACC15]'
                    : idx < stepIndex
                      ? 'w-2.5 bg-[#4ADE80]'
                      : 'w-2.5 bg-[#245399]'
                }`}
              />
            ))}
          </div>

          {step.interactiveBusId ? (
            <button
              type="button"
              onClick={() => onDemoDispatchBus(step.interactiveBusId!)}
              className="min-h-[42px] px-4 py-2 rounded-xl glossy-btn-yellow text-white text-xs sm:text-sm font-black cartoon-stroke-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              点击蓝色车辆 / 演示
            </button>
          ) : (
            <button
              type="button"
              onClick={onNext}
              className="min-h-[42px] px-5 py-2 rounded-xl glossy-btn-green text-white text-xs sm:text-sm font-black cartoon-stroke-green cursor-pointer whitespace-nowrap shrink-0"
            >
              {stepIndex === ONBOARDING_STEPS.length - 1 ? '开始疏通' : '下一步'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
