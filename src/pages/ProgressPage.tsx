import {
  Award,
  BarChart3,
  Flame,
  GitBranch,
  HelpCircle,
  MessageSquare,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AppRoute, PendingHandoff } from '../types/udamo';
import type { ProgressStats } from '../utils/progress';

interface ProgressPageProps {
  stats: ProgressStats;
  onNavigate: (route: AppRoute) => void;
  onHandoff: (handoff: PendingHandoff) => void;
}

export function ProgressPage({
  stats,
  onNavigate,
  onHandoff,
}: ProgressPageProps) {
  const hasActivity =
    stats.totalQuizzes > 0 ||
    stats.totalSessions > 0 ||
    stats.totalLessons > 0 ||
    stats.totalDiagrams > 0 ||
    stats.totalTutorChats > 0;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[var(--ud-text)]">
          Progress
        </h1>
        <p className="text-sm text-[var(--ud-text-muted)]">
          Built exclusively from your saved quizzes and study sessions.
        </p>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="ud-card p-5 space-y-1">
          <p className="text-xs font-medium text-[var(--ud-text-muted)]">Quizzes Taken</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[var(--ud-text)]">
            {stats.totalQuizzes}
          </p>
        </div>

        <div className="ud-card p-5 space-y-1">
          <p className="text-xs font-medium text-[var(--ud-text-muted)]">Average Accuracy</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[var(--ud-text)]">
            {stats.averageAccuracy === null ? '—' : `${stats.averageAccuracy}%`}
          </p>
        </div>

        <div className="ud-card p-5 space-y-1">
          <p className="text-xs font-medium text-[var(--ud-text-muted)]">Saved Sessions</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[var(--ud-text)]">
            {stats.totalSessions}
          </p>
        </div>

        <div className="ud-card p-5 space-y-1">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--ud-text-muted)]">Study Streak</p>
            <Flame
              className="w-4 h-4"
              style={{ color: stats.streakDays > 0 ? 'var(--ud-gold)' : 'var(--ud-olive)' }}
              aria-hidden="true"
            />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[var(--ud-text)]">
            {stats.streakDays} <span className="text-sm font-sans font-medium text-[var(--ud-text-muted)]">{stats.streakDays === 1 ? 'day' : 'days'}</span>
          </p>
        </div>
      </section>

      {!hasActivity ? (
        <div className="ud-card p-10 text-center space-y-4">
          <BarChart3 className="w-6 h-6 text-[var(--ud-olive)] mx-auto" aria-hidden="true" />
          <div className="space-y-1.5">
            <p className="text-base font-semibold text-[var(--ud-text)]">
              No progress data yet
            </p>
            <p className="text-sm text-[var(--ud-text-muted)] max-w-md mx-auto leading-relaxed">
              We never display placeholder charts or fake scores. Complete a quiz or solve a question to start tracking your accuracy and weak concepts.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('quizzes')}
              className="ud-btn-primary px-5 py-2.5 text-sm cursor-pointer"
            >
              Take Your First Quiz
            </button>
            <button
              type="button"
              onClick={() => onNavigate('solver')}
              className="ud-btn-secondary px-5 py-2.5 text-sm cursor-pointer"
            >
              Open Question Solver
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Recommended Next Step from real weak concepts */}
          {stats.nextStudySuggestion && (
            <section className="rounded-[var(--ud-radius)] border border-[var(--ud-primary)] bg-[var(--ud-highlight)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <p className="text-xs font-semibold text-[var(--ud-highlight-fg)]">
                  Recommended Next Study Focus
                </p>
                <h2 className="text-lg font-bold text-[var(--ud-highlight-fg)]">
                  {stats.nextStudySuggestion.topic}
                </h2>
                <p className="text-sm text-[var(--ud-highlight-fg)] opacity-90 leading-relaxed">
                  {stats.nextStudySuggestion.reason}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onHandoff({
                      target: 'tutor',
                      prompt: `Help me strengthen my understanding of ${stats.nextStudySuggestion?.topic}. Start with the core idea and walk me through an example.`,
                      topic: stats.nextStudySuggestion?.topic,
                    })
                  }
                  className="ud-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Review with Tutor</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onHandoff({
                      target: 'quizzes',
                      topic: stats.nextStudySuggestion?.topic,
                    })
                  }
                  className="ud-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Practice Quiz</span>
                </button>
              </div>
            </section>
          )}

          {/* Charts */}
          {stats.totalQuizzes > 0 ? (
            <div className="grid lg:grid-cols-2 gap-6">
              <section className="ud-card p-5 space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-[var(--ud-text)]">
                    Accuracy Over Time
                  </h2>
                  <p className="text-xs text-[var(--ud-text-muted)]">
                    Percentage score for each saved quiz attempt.
                  </p>
                </div>
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={stats.accuracyTimeline}
                      margin={{ top: 10, right: 16, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid stroke="var(--ud-border)" strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: 'var(--ud-text-muted)', fontSize: 12 }}
                        axisLine={{ stroke: 'var(--ud-border)' }}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 100]}
                        tick={{ fill: 'var(--ud-text-muted)', fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                        unit="%"
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--ud-surface)',
                          borderColor: 'var(--ud-border)',
                          borderRadius: '8px',
                          color: 'var(--ud-text)',
                          fontSize: '12px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="accuracy"
                        name="Accuracy"
                        stroke="var(--ud-primary)"
                        strokeWidth={2}
                        fill="var(--ud-highlight)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <section className="ud-card p-5 space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-[var(--ud-text)]">
                    Topic Accuracy
                  </h2>
                  <p className="text-xs text-[var(--ud-text-muted)]">
                    Combined performance across every quiz topic recorded.
                  </p>
                </div>
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={stats.topicPerformance.slice(0, 8)}
                      margin={{ top: 10, right: 16, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid stroke="var(--ud-border)" strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="topic"
                        tick={{ fill: 'var(--ud-text-muted)', fontSize: 11 }}
                        axisLine={{ stroke: 'var(--ud-border)' }}
                        tickLine={false}
                        interval={0}
                        tickFormatter={(val: string) =>
                          val.length > 12 ? `${val.slice(0, 11)}…` : val
                        }
                      />
                      <YAxis
                        domain={[0, 100]}
                        tick={{ fill: 'var(--ud-text-muted)', fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                        unit="%"
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--ud-surface)',
                          borderColor: 'var(--ud-border)',
                          borderRadius: '8px',
                          color: 'var(--ud-text)',
                          fontSize: '12px',
                        }}
                      />
                      <Bar
                        dataKey="accuracy"
                        name="Accuracy %"
                        fill="var(--ud-primary)"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>
            </div>
          ) : (
            <div className="ud-card p-6 text-center space-y-2">
              <p className="text-sm font-semibold text-[var(--ud-text)]">
                Complete a quiz to unlock accuracy charts
              </p>
              <p className="text-xs text-[var(--ud-text-muted)]">
                You have saved {stats.totalSessions} study session{stats.totalSessions === 1 ? '' : 's'}. Take one quiz to plot your accuracy curve and topic breakdown.
              </p>
            </div>
          )}

          {/* Weak Concepts + Milestones */}
          <div className="grid lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 space-y-3">
              <h2 className="text-lg font-semibold text-[var(--ud-text)]">
                Weak Concepts
              </h2>
              {stats.weakConcepts.length === 0 ? (
                <div className="ud-card p-6 text-sm text-[var(--ud-text-muted)]">
                  {stats.totalQuizzes === 0
                    ? 'No quiz data recorded yet.'
                    : 'No weak concepts detected yet — all recorded topics are at 75% accuracy or higher.'}
                </div>
              ) : (
                <div className="ud-card divide-y divide-[var(--ud-border)] overflow-hidden">
                  {stats.weakConcepts.map((wc) => (
                    <div
                      key={wc.topic}
                      className="px-5 py-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5">
                        <p className="text-sm font-semibold text-[var(--ud-text)]">
                          {wc.topic}
                        </p>
                        <p className="text-xs text-[var(--ud-text-muted)] tabular-nums">
                          {wc.accuracy}% accuracy across {wc.attempts} question
                          {wc.attempts === 1 ? '' : 's'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onHandoff({
                              target: 'visual',
                              prompt: wc.topic,
                              autoRun: true,
                            })
                          }
                          className="ud-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs cursor-pointer"
                        >
                          <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Visualize</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onHandoff({
                              target: 'quizzes',
                              topic: wc.topic,
                            })
                          }
                          className="ud-btn-secondary px-3 py-1.5 text-xs cursor-pointer"
                        >
                          Quiz
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="lg:col-span-5 space-y-3">
              <h2 className="text-lg font-semibold text-[var(--ud-text)]">
                Milestones
              </h2>
              <div className="ud-card divide-y divide-[var(--ud-border)] overflow-hidden">
                {stats.achievements.map((ach) => (
                  <div
                    key={ach.id}
                    className="px-5 py-3.5 flex items-start gap-3"
                  >
                    <Award
                      className="w-5 h-5 shrink-0 mt-0.5"
                      style={{
                        color: ach.unlocked ? 'var(--ud-gold)' : 'var(--ud-border-strong)',
                      }}
                      aria-hidden="true"
                    />
                    <div className="space-y-0.5">
                      <p
                        className={`text-sm font-semibold ${
                          ach.unlocked ? 'text-[var(--ud-text)]' : 'text-[var(--ud-text-muted)]'
                        }`}
                      >
                        {ach.title}
                      </p>
                      <p className="text-xs text-[var(--ud-text-muted)]">
                        {ach.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
