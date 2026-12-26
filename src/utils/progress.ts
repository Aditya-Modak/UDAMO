import type {
  DiagramSpec,
  LessonModule,
  QuizAttempt,
  StudySession,
  TutorThread,
} from '../types/udamo';

export interface Achievement {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
}

export interface ProgressStats {
  totalSessions: number;
  totalQuizzes: number;
  totalDiagrams: number;
  totalTutorChats: number;
  totalLessons: number;
  averageAccuracy: number | null;
  streakDays: number;
  weakConcepts: Array<{
    topic: string;
    accuracy: number;
    attempts: number;
  }>;
  accuracyTimeline: Array<{
    id: string;
    label: string;
    date: string;
    accuracy: number;
    topic: string;
  }>;
  topicPerformance: Array<{
    topic: string;
    accuracy: number;
    totalQuestions: number;
    correctQuestions: number;
  }>;
  nextStudySuggestion: {
    topic: string;
    reason: string;
  } | null;
  achievements: Achievement[];
}

function toDayKey(isoDate: string): string | null {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return null;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Calculates consecutive study streak days ending today or yesterday
 * strictly from real saved timestamps.
 */
export function calculateStreakDays(isoDates: string[], now: Date = new Date()): number {
  const activeDays = new Set<string>();
  for (const iso of isoDates) {
    const key = toDayKey(iso);
    if (key) activeDays.add(key);
  }
  if (activeDays.size === 0) return 0;

  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = toDayKey(cursor.toISOString());

  if (todayKey && !activeDays.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
    const yesterdayKey = toDayKey(cursor.toISOString());
    if (!yesterdayKey || !activeDays.has(yesterdayKey)) {
      return 0;
    }
  }

  let streak = 0;
  while (true) {
    const key = toDayKey(cursor.toISOString());
    if (!key || !activeDays.has(key)) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function normalizeAnswer(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\s.-]/g, '').replace(/\s+/g, ' ').trim();
}

export function computeTopicBreakdown(
  questions: Array<{ id: string; topic: string }>,
  submissions: Array<{ questionId: string; score: number }>
): {
  topicBreakdown: Array<{ topic: string; correct: number; total: number; accuracy: number }>;
  weakConcepts: string[];
} {
  const scoreMap = new Map<string, number>();
  for (const s of submissions) {
    scoreMap.set(s.questionId, s.score);
  }

  const buckets = new Map<string, { correct: number; total: number }>();
  for (const q of questions) {
    const topic = q.topic.trim() || 'General Concept';
    const current = buckets.get(topic) ?? { correct: 0, total: 0 };
    current.total += 1;
    current.correct += scoreMap.get(q.id) ?? 0;
    buckets.set(topic, current);
  }

  const topicBreakdown = Array.from(buckets.entries()).map(([topic, stats]) => ({
    topic,
    correct: Math.round(stats.correct * 10) / 10,
    total: stats.total,
    accuracy: stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0,
  }));

  const weakConcepts = topicBreakdown
    .filter((t) => t.accuracy < 75)
    .sort((a, b) => a.accuracy - b.accuracy)
    .map((t) => t.topic);

  return { topicBreakdown, weakConcepts };
}

export function computeProgressStats(params: {
  sessions: StudySession[];
  quizzes: QuizAttempt[];
  threads: TutorThread[];
  diagrams: DiagramSpec[];
  lessons?: LessonModule[];
  now?: Date;
}): ProgressStats {
  const { sessions, quizzes, threads, diagrams, lessons = [], now } = params;

  const allDates = [
    ...sessions.map((s) => s.updatedAt || s.createdAt),
    ...quizzes.map((q) => q.createdAt),
    ...threads.map((t) => t.updatedAt || t.createdAt),
    ...diagrams.map((d) => d.createdAt),
    ...lessons.map((l) => l.updatedAt || l.createdAt),
  ];

  const streakDays = calculateStreakDays(allDates, now);

  const sortedQuizzes = [...quizzes].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  const averageAccuracy =
    sortedQuizzes.length > 0
      ? Math.round(
          sortedQuizzes.reduce((acc, q) => acc + q.scorePercent, 0) / sortedQuizzes.length
        )
      : null;

  const accuracyTimeline = sortedQuizzes.map((q, index) => {
    const d = new Date(q.createdAt);
    const shortDate = Number.isNaN(d.getTime())
      ? `#${index + 1}`
      : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return {
      id: q.id,
      label: `${shortDate}`,
      date: shortDate,
      accuracy: q.scorePercent,
      topic: q.topic,
    };
  });

  const topicMap = new Map<string, { correct: number; total: number }>();
  for (const quiz of sortedQuizzes) {
    for (const item of quiz.topicBreakdown) {
      const current = topicMap.get(item.topic) ?? { correct: 0, total: 0 };
      current.correct += item.correct;
      current.total += item.total;
      topicMap.set(item.topic, current);
    }
  }

  const topicPerformance = Array.from(topicMap.entries())
    .map(([topic, stats]) => ({
      topic,
      correctQuestions: Math.round(stats.correct * 10) / 10,
      totalQuestions: stats.total,
      accuracy: stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0,
    }))
    .sort((a, b) => a.accuracy - b.accuracy);

  const weakConcepts = topicPerformance
    .filter((t) => t.accuracy < 75)
    .map((t) => ({
      topic: t.topic,
      accuracy: t.accuracy,
      attempts: t.totalQuestions,
    }));

  const nextStudySuggestion =
    weakConcepts.length > 0
      ? {
          topic: weakConcepts[0].topic,
          reason: `Your accuracy on ${weakConcepts[0].topic} is ${weakConcepts[0].accuracy}% across ${weakConcepts[0].attempts} question${weakConcepts[0].attempts === 1 ? '' : 's'}. Review the fundamentals and practice a short quiz.`,
        }
      : topicPerformance.length > 0
        ? {
            topic: topicPerformance[topicPerformance.length - 1].topic,
            reason: 'You are scoring well across recorded topics. Try a harder quiz or explore a new concept in Visual Studio.',
          }
        : null;

  const achievements: Achievement[] = [
    {
      id: 'first-session',
      title: 'First Step',
      description: 'Complete your first learning session.',
      unlocked:
        sessions.length > 0 ||
        quizzes.length > 0 ||
        threads.length > 0 ||
        diagrams.length > 0 ||
        lessons.length > 0,
    },
    {
      id: 'quiz-starter',
      title: 'Active Recall',
      description: 'Finish 3 quizzes to test real understanding.',
      unlocked: quizzes.length >= 3,
    },
    {
      id: 'streak-3',
      title: 'Steady Rhythm',
      description: 'Maintain a 3-day study streak.',
      unlocked: streakDays >= 3,
    },
    {
      id: 'mastery-90',
      title: 'Clear Mastery',
      description: 'Score 90% or higher on a quiz.',
      unlocked: quizzes.some((q) => q.scorePercent >= 90),
    },
  ];

  return {
    totalSessions: sessions.length,
    totalQuizzes: quizzes.length,
    totalDiagrams: diagrams.length,
    totalTutorChats: threads.length,
    totalLessons: lessons.length,
    averageAccuracy,
    streakDays,
    weakConcepts,
    accuracyTimeline,
    topicPerformance,
    nextStudySuggestion,
    achievements,
  };
}
