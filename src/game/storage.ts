import { SavedProgress } from './types';

const STORAGE_KEY = 'bus_jam_transit_progress_v1';

const DEFAULT_PROGRESS: SavedProgress = {
  highestUnlockedLevel: 1,
  levels: {},
  muted: false,
  tutorialCompleted: false,
  colorblindMode: false,
};

export function loadProgress(): SavedProgress {
  if (typeof window === 'undefined') return { ...DEFAULT_PROGRESS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS, levels: {} };
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    return {
      highestUnlockedLevel:
        typeof parsed.highestUnlockedLevel === 'number' && parsed.highestUnlockedLevel >= 1
          ? parsed.highestUnlockedLevel
          : 1,
      levels: parsed.levels && typeof parsed.levels === 'object' ? parsed.levels : {},
      muted: Boolean(parsed.muted),
      tutorialCompleted: Boolean(parsed.tutorialCompleted),
      colorblindMode: Boolean(parsed.colorblindMode),
    };
  } catch {
    return { ...DEFAULT_PROGRESS, levels: {} };
  }
}

export function saveProgress(progress: SavedProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

export function recordLevelClear(
  current: SavedProgress,
  levelId: number,
  moves: number,
  stars: number,
  totalLevels: number
): SavedProgress {
  const prev = current.levels[levelId];
  const updatedRecord = {
    completed: true,
    bestMoves: prev ? Math.min(prev.bestMoves, moves) : moves,
    stars: prev ? Math.max(prev.stars, stars) : stars,
  };
  const next: SavedProgress = {
    ...current,
    highestUnlockedLevel: Math.min(
      totalLevels,
      Math.max(current.highestUnlockedLevel, levelId + 1)
    ),
    levels: {
      ...current.levels,
      [levelId]: updatedRecord,
    },
  };
  saveProgress(next);
  return next;
}
