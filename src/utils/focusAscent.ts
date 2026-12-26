export interface FocusRecord {
  id: string;
  topic: string;
  durationMinutes: number;
  completedMinutes: number;
  distractions: number;
  locked: boolean;
  completedAt: string;
}

export interface AscentStage {
  index: number;
  label: string;
  subtitle: string;
  minProgress: number;
  elevationLabel: string;
}

export interface CareerRank {
  index: number;
  title: string;
  minMinutes: number;
  nextMinutes: number | null;
  progressToNext: number;
}

export const ASCENT_STAGES: readonly AscentStage[] = [
  {
    index: 0,
    label: 'Foundation',
    subtitle: 'Set your footing and begin',
    minProgress: 0,
    elevationLabel: 'Step 1',
  },
  {
    index: 1,
    label: 'Momentum',
    subtitle: 'Noise fades, rhythm starts',
    minProgress: 0.2,
    elevationLabel: 'Step 2',
  },
  {
    index: 2,
    label: 'Craft',
    subtitle: 'Deep understanding takes shape',
    minProgress: 0.45,
    elevationLabel: 'Step 3',
  },
  {
    index: 3,
    label: 'Mastery',
    subtitle: 'Connecting ideas under pressure',
    minProgress: 0.72,
    elevationLabel: 'Step 4',
  },
  {
    index: 4,
    label: 'Summit',
    subtitle: 'Goal reached — real progress earned',
    minProgress: 0.999,
    elevationLabel: 'Peak',
  },
];

export const CAREER_RANKS: readonly Omit<CareerRank, 'progressToNext'>[] = [
  { index: 0, title: 'Base Camp', minMinutes: 0, nextMinutes: 30 },
  { index: 1, title: 'Apprentice', minMinutes: 30, nextMinutes: 120 },
  { index: 2, title: 'Builder', minMinutes: 120, nextMinutes: 300 },
  { index: 3, title: 'Specialist', minMinutes: 300, nextMinutes: 600 },
  { index: 4, title: 'Strategist', minMinutes: 600, nextMinutes: 1200 },
  { index: 5, title: 'Trailblazer', minMinutes: 1200, nextMinutes: null },
];

export function computeFocusProgress(durationSec: number, remainingSec: number): number {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return 0;
  const clampedRemaining = Math.max(0, Math.min(durationSec, remainingSec));
  return Math.max(0, Math.min(1, (durationSec - clampedRemaining) / durationSec));
}

export function getAscentStage(progressRatio: number): {
  current: AscentStage;
  next: AscentStage | null;
} {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progressRatio) ? progressRatio : 0));
  let currentIndex = 0;
  for (let i = 0; i < ASCENT_STAGES.length; i += 1) {
    if (clamped >= ASCENT_STAGES[i].minProgress) {
      currentIndex = i;
    }
  }
  return {
    current: ASCENT_STAGES[currentIndex],
    next: currentIndex < ASCENT_STAGES.length - 1 ? ASCENT_STAGES[currentIndex + 1] : null,
  };
}

export function formatFocusTime(remainingSec: number): string {
  const safe = Math.max(0, Math.ceil(Number.isFinite(remainingSec) ? remainingSec : 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function computeTotalFocusMinutes(history: readonly FocusRecord[]): number {
  return history.reduce((sum, rec) => {
    const mins = Number.isFinite(rec.completedMinutes) ? Math.max(0, rec.completedMinutes) : 0;
    return sum + mins;
  }, 0);
}

export function computeTodayFocusMinutes(
  history: readonly FocusRecord[],
  now: Date = new Date()
): number {
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();

  return history.reduce((sum, rec) => {
    const dt = new Date(rec.completedAt);
    if (Number.isNaN(dt.getTime())) return sum;
    if (dt.getFullYear() === year && dt.getMonth() === month && dt.getDate() === day) {
      return sum + Math.max(0, rec.completedMinutes || 0);
    }
    return sum;
  }, 0);
}

export function computeCareerRank(totalMinutes: number): CareerRank {
  const safeMins = Math.max(0, Number.isFinite(totalMinutes) ? totalMinutes : 0);
  let active = CAREER_RANKS[0];
  for (const rank of CAREER_RANKS) {
    if (safeMins >= rank.minMinutes) {
      active = rank;
    }
  }
  if (active.nextMinutes === null) {
    return { ...active, progressToNext: 1 };
  }
  const span = active.nextMinutes - active.minMinutes;
  const progressToNext = span > 0 ? Math.max(0, Math.min(1, (safeMins - active.minMinutes) / span)) : 1;
  return { ...active, progressToNext };
}

export function clampDurationMinutes(value: number): number {
  if (!Number.isFinite(value)) return 25;
  return Math.max(5, Math.min(180, Math.round(value)));
}
