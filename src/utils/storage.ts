import type {
  DiagramSpec,
  LessonModule,
  QuizAttempt,
  StudySession,
  TutorThread,
  UdamoSettings,
} from '../types/udamo';

export const STORAGE_KEYS = {
  theme: 'udamo_theme',
  settings: 'udamo_settings',
  sessions: 'udamo_sessions',
  threads: 'udamo_tutor_threads',
  quizzes: 'udamo_quiz_attempts',
  diagrams: 'udamo_diagrams',
  lessons: 'udamo_lessons',
} as const;

export const DEFAULT_SETTINGS: UdamoSettings = {
  theme: 'light',
  explanationLevel: 'standard',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quota or private mode fallback: keep app responsive without throwing
  }
}

export function loadSettings(): UdamoSettings {
  const stored = readJson<Partial<UdamoSettings>>(STORAGE_KEYS.settings, {});
  const themeCookie = (() => {
    try {
      const t = localStorage.getItem(STORAGE_KEYS.theme);
      return t === 'dark' || t === 'light' ? t : undefined;
    } catch {
      return undefined;
    }
  })();

  const level =
    stored.explanationLevel === 'beginner' ||
    stored.explanationLevel === 'standard' ||
    stored.explanationLevel === 'technical' ||
    stored.explanationLevel === 'exam'
      ? stored.explanationLevel
      : DEFAULT_SETTINGS.explanationLevel;

  const theme = themeCookie ?? (stored.theme === 'dark' ? 'dark' : 'light');
  return { theme, explanationLevel: level };
}

export function saveSettings(settings: UdamoSettings): void {
  writeJson(STORAGE_KEYS.settings, settings);
  try {
    localStorage.setItem(STORAGE_KEYS.theme, settings.theme);
  } catch {
    // ignore
  }
}

export function loadSessions(): StudySession[] {
  const data = readJson<StudySession[]>(STORAGE_KEYS.sessions, []);
  return Array.isArray(data) ? data : [];
}

export function saveSessions(sessions: StudySession[]): void {
  writeJson(STORAGE_KEYS.sessions, sessions.slice(0, 100));
}

export function loadTutorThreads(): TutorThread[] {
  const data = readJson<TutorThread[]>(STORAGE_KEYS.threads, []);
  return Array.isArray(data) ? data : [];
}

export function saveTutorThreads(threads: TutorThread[]): void {
  writeJson(STORAGE_KEYS.threads, threads.slice(0, 50));
}

export function loadQuizAttempts(): QuizAttempt[] {
  const data = readJson<QuizAttempt[]>(STORAGE_KEYS.quizzes, []);
  return Array.isArray(data) ? data : [];
}

export function saveQuizAttempts(attempts: QuizAttempt[]): void {
  writeJson(STORAGE_KEYS.quizzes, attempts.slice(0, 100));
}

export function loadDiagrams(): DiagramSpec[] {
  const data = readJson<DiagramSpec[]>(STORAGE_KEYS.diagrams, []);
  return Array.isArray(data) ? data : [];
}

export function saveDiagrams(diagrams: DiagramSpec[]): void {
  writeJson(STORAGE_KEYS.diagrams, diagrams.slice(0, 50));
}

export function loadLessons(): LessonModule[] {
  const data = readJson<LessonModule[]>(STORAGE_KEYS.lessons, []);
  return Array.isArray(data) ? data : [];
}

export function saveLessons(lessons: LessonModule[]): void {
  writeJson(STORAGE_KEYS.lessons, lessons.slice(0, 40));
}

function focusHistoryKey(uid: string): string {
  return `udamo_focus_history_${uid}`;
}

export function loadFocusHistory(uid: string): import('./focusAscent').FocusRecord[] {
  if (!uid) return [];
  const data = readJson<import('./focusAscent').FocusRecord[]>(focusHistoryKey(uid), []);
  return Array.isArray(data) ? data : [];
}

export function saveFocusHistory(
  uid: string,
  history: import('./focusAscent').FocusRecord[]
): void {
  if (!uid) return;
  writeJson(focusHistoryKey(uid), history.slice(0, 200));
}

export function clearFocusHistory(uid: string): void {
  if (!uid) return;
  try {
    localStorage.removeItem(focusHistoryKey(uid));
  } catch {
    // ignore
  }
}

export function clearAllUdamoData(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.sessions);
    localStorage.removeItem(STORAGE_KEYS.threads);
    localStorage.removeItem(STORAGE_KEYS.quizzes);
    localStorage.removeItem(STORAGE_KEYS.diagrams);
    localStorage.removeItem(STORAGE_KEYS.lessons);
  } catch {
    // ignore
  }
}
