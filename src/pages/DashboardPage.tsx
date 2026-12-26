import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Flame,
  HelpCircle,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { AttachmentPicker } from '../components/AttachmentPicker';
import {
  FocusAscentTimer,
  type ActiveFocusState,
} from '../components/FocusAscentTimer';
import type {
  AppRoute,
  PendingHandoff,
  StudySession,
  UploadedAttachment,
} from '../types/udamo';
import type { FocusRecord } from '../utils/focusAscent';
import type { ProgressStats } from '../utils/progress';

interface DashboardPageProps {
  stats: ProgressStats;
  sessions: StudySession[];
  focus: ActiveFocusState;
  focusHistory: FocusRecord[];
  topicSuggestions: string[];
  lockNotice: string | null;
  onDismissLockNotice: () => void;
  onStartFocus: (params: {
    topic: string;
    durationMinutes: number;
    lockEnabled: boolean;
  }) => void;
  onToggleFocusPause: () => void;
  onCompleteFocusTopic: () => void;
  onAbandonFocus: () => void;
  onResetFocus: () => void;
  onUpdateDraftFocusLock: (lockEnabled: boolean) => void;
  onHandoff: (handoff: PendingHandoff) => void;
  onNavigate: (route: AppRoute) => void;
}

const SESSION_KIND_LABEL: Record<StudySession['kind'], string> = {
  solver: 'Question Solver',
  tutor: 'AI Tutor',
  quiz: 'Quiz',
  visual: 'Visual Studio',
  lesson: 'Learn Studio',
};

export function DashboardPage({
  stats,
  sessions,
  focus,
  focusHistory,
  topicSuggestions,
  lockNotice,
  onDismissLockNotice,
  onStartFocus,
  onToggleFocusPause,
  onCompleteFocusTopic,
  onAbandonFocus,
  onResetFocus,
  onUpdateDraftFocusLock,
  onHandoff,
  onNavigate,
}: DashboardPageProps) {
  const [prompt, setPrompt] = useState('');
  const [attachment, setAttachment] = useState<UploadedAttachment | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!prompt.trim() && !attachment) {
      setValidationError('Enter a question, paste study text, or upload a file to begin.');
      return;
    }
    setValidationError(null);
    onHandoff({
      target: 'solver',
      prompt: prompt.trim(),
      attachment,
      autoRun: true,
      mode: 'step_by_step',
    });
  };

  const handleOpenSession = (session: StudySession) => {
    if (session.kind === 'solver') {
      onHandoff({
        target: 'solver',
        sessionId: session.id,
      });
    } else if (session.kind === 'tutor') {
      onHandoff({
        target: 'tutor',
        sessionId: session.refId || session.id,
      });
    } else if (session.kind === 'quiz') {
      onNavigate('quizzes');
    } else if (session.kind === 'lesson') {
      onHandoff({
        target: 'learn',
        sessionId: session.refId || session.id,
      });
    } else {
      onHandoff({
        target: 'visual',
        sessionId: session.refId || session.id,
      });
    }
  };

  return (
    <div className="space-y-8">
      {/* Header Greeting */}
      <div className="space-y-2">
        <h1
          className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[var(--ud-text)]"
          style={{ textWrap: 'balance' }}
        >
          Welcome back! What would you like to understand today?
        </h1>
        <p className="text-sm sm:text-base text-[var(--ud-text-muted)]">
          Ask any question, paste notes, or upload a worksheet to walk through why every step works.
        </p>
      </div>

      {/* Main Composer Card */}
      <form onSubmit={handleSubmit} className="ud-card p-5 sm:p-6 space-y-4">
        <label htmlFor="dashboard-prompt" className="sr-only">
          Enter a question or paste study material
        </label>
        <textarea
          id="dashboard-prompt"
          value={prompt}
          onChange={(e) => {
            setPrompt(e.target.value);
            if (validationError) setValidationError(null);
          }}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              if (!prompt.trim() && !attachment) {
                setValidationError('Enter a question, paste study text, or upload a file to begin.');
                return;
              }
              setValidationError(null);
              onHandoff({
                target: 'solver',
                prompt: prompt.trim(),
                attachment,
                autoRun: true,
                mode: 'step_by_step',
              });
            }
          }}
          rows={4}
          placeholder="Example: Why does binary search run in O(log n) time? Or paste a physics problem, code snippet, or full question sheet..."
          className="ud-input w-full px-4 py-3 text-sm sm:text-[15px] leading-relaxed resize-y min-h-[120px]"
        />

        {validationError && (
          <p role="alert" className="text-xs font-medium text-[var(--ud-danger)]">
            {validationError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <AttachmentPicker
            attachment={attachment}
            onChange={(file) => {
              setAttachment(file);
              if (validationError) setValidationError(null);
            }}
            onError={(msg) => setValidationError(msg)}
          />

          <button
            type="submit"
            className="ud-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm whitespace-nowrap cursor-pointer"
          >
            <span>Start Understanding</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </form>

      {/* Real Stats Strip — strictly from saved data */}
      <section aria-label="Study summary" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="ud-card p-5 space-y-1.5">
          <div className="flex items-center justify-between text-[var(--ud-text-muted)]">
            <span className="text-xs font-medium">Sessions</span>
            <BookOpen className="w-4 h-4 text-[var(--ud-olive)]" aria-hidden="true" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[var(--ud-text)]">
            {stats.totalSessions}
          </p>
        </div>

        <div className="ud-card p-5 space-y-1.5">
          <div className="flex items-center justify-between text-[var(--ud-text-muted)]">
            <span className="text-xs font-medium">Quizzes Taken</span>
            <HelpCircle className="w-4 h-4 text-[var(--ud-olive)]" aria-hidden="true" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[var(--ud-text)]">
            {stats.totalQuizzes}
          </p>
        </div>

        <div className="ud-card p-5 space-y-1.5">
          <div className="flex items-center justify-between text-[var(--ud-text-muted)]">
            <span className="text-xs font-medium">Quiz Accuracy</span>
            <BarChart3 className="w-4 h-4 text-[var(--ud-olive)]" aria-hidden="true" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[var(--ud-text)]">
            {stats.averageAccuracy === null ? '—' : `${stats.averageAccuracy}%`}
          </p>
        </div>

        <div className="ud-card p-5 space-y-1.5">
          <div className="flex items-center justify-between text-[var(--ud-text-muted)]">
            <span className="text-xs font-medium">Study Streak</span>
            <Flame
              className="w-4 h-4"
              style={{ color: stats.streakDays > 0 ? 'var(--ud-gold)' : 'var(--ud-olive)' }}
              aria-hidden="true"
            />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[var(--ud-text)]">
            {stats.streakDays}{' '}
            <span className="text-sm font-sans font-medium text-[var(--ud-text-muted)]">
              {stats.streakDays === 1 ? 'day' : 'days'}
            </span>
          </p>
        </div>
      </section>

      {/* Career Ascent Focus Timer + Recent Sessions */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 order-1 lg:order-2">
          <FocusAscentTimer
            focus={focus}
            history={focusHistory}
            topicSuggestions={topicSuggestions}
            lockNotice={lockNotice}
            onDismissLockNotice={onDismissLockNotice}
            onStart={onStartFocus}
            onTogglePause={onToggleFocusPause}
            onCompleteTopic={onCompleteFocusTopic}
            onAbandon={onAbandonFocus}
            onReset={onResetFocus}
            onUpdateDraftLock={onUpdateDraftFocusLock}
          />
        </div>

        <section className="lg:col-span-6 order-2 lg:order-1 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-[var(--ud-text)]">
              Recent Sessions
            </h2>
            {sessions.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('progress')}
                className="text-xs font-semibold text-[var(--ud-primary)] hover:underline cursor-pointer"
              >
                View Progress
              </button>
            )}
          </div>

          {sessions.length === 0 ? (
            <div className="ud-card p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-[var(--ud-text)]">
                No study sessions yet
              </p>
              <p className="text-sm text-[var(--ud-text-muted)] max-w-sm mx-auto leading-relaxed">
                Ask your first question above or generate a practice quiz. Everything you finish will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="ud-card divide-y divide-[var(--ud-border)] overflow-hidden">
              {sessions.slice(0, 6).map((session) => (
                <button
                  key={session.id}
                  type="button"
                  onClick={() => handleOpenSession(session)}
                  className="w-full text-left px-5 py-4 hover:bg-[var(--ud-surface-muted)] transition-colors flex items-start justify-between gap-4 cursor-pointer"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-semibold text-[var(--ud-text)] truncate">
                      {session.title}
                    </p>
                    <p className="text-xs text-[var(--ud-text-muted)] line-clamp-1">
                      {session.preview}
                    </p>
                    <p className="text-xs text-[var(--ud-text-muted)] tabular-nums">
                      {SESSION_KIND_LABEL[session.kind]} ·{' '}
                      {new Date(session.updatedAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </p>
                  </div>
                  <ArrowRight
                    className="w-4 h-4 text-[var(--ud-olive)] shrink-0 mt-1"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          )}

          {focusHistory.length > 0 && (
            <div className="ud-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--ud-text)]">
                  Completed Climbs
                </h3>
                <span className="text-[11px] font-mono tabular-nums text-[var(--ud-text-muted)]">
                  {focusHistory.length} total
                </span>
              </div>
              <div className="divide-y divide-[var(--ud-border)]">
                {focusHistory.slice(0, 3).map((item) => (
                  <div
                    key={item.id}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--ud-text)] truncate">
                        {item.topic || 'Deep Focus Session'}
                      </p>
                      <p className="text-[11px] text-[var(--ud-text-muted)]">
                        {new Date(item.completedAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                        })}
                        {item.distractions > 0
                          ? ` · ${item.distractions} switch${item.distractions === 1 ? '' : 'es'}`
                          : ' · Undistracted'}
                      </p>
                    </div>
                    <span className="text-xs font-mono font-semibold tabular-nums text-[var(--ud-primary)] shrink-0">
                      {item.completedMinutes}m
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
