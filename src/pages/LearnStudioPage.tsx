import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  FileText,
  GitBranch,
  GraduationCap,
  HelpCircle,
  Loader2,
  MessageSquare,
  PlayCircle,
  Trash2,
  XCircle,
} from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { AttachmentPicker } from '../components/AttachmentPicker';
import { ErrorBanner } from '../components/ErrorBanner';
import { SafeMarkdown } from '../components/SafeMarkdown';
import {
  buildStructuredLesson,
  ingestYouTubeTranscript,
  UdamoApiError,
} from '../services/aiService';
import type {
  ApiErrorInfo,
  ExplanationLevel,
  LessonModule,
  PendingHandoff,
  StudySession,
  UploadedAttachment,
} from '../types/udamo';

interface LearnStudioPageProps {
  explanationLevel: ExplanationLevel;
  lessons: LessonModule[];
  onSaveLessons: (lessons: LessonModule[]) => void;
  onSaveSession: (session: StudySession) => void;
  pendingHandoff: PendingHandoff | null;
  onConsumeHandoff: () => void;
  onHandoff: (handoff: PendingHandoff) => void;
}

type SourceTab = 'youtube' | 'document' | 'topic';

export function LearnStudioPage({
  explanationLevel,
  lessons,
  onSaveLessons,
  onSaveSession,
  pendingHandoff,
  onConsumeHandoff,
  onHandoff,
}: LearnStudioPageProps) {
  const [sourceTab, setSourceTab] = useState<SourceTab>('youtube');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [topicInput, setTopicInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [attachment, setAttachment] = useState<UploadedAttachment | null>(null);

  const [activeLessonId, setActiveLessonId] = useState<string | null>(
    lessons[0]?.id ?? null
  );
  const [activeConceptId, setActiveConceptId] = useState<string | null>(
    lessons[0]?.concepts[0]?.id ?? null
  );

  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<ApiErrorInfo | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const activeLesson =
    lessons.find((l) => l.id === activeLessonId) ?? lessons[0] ?? null;
  const activeConcept =
    activeLesson?.concepts.find((c) => c.id === activeConceptId) ??
    activeLesson?.concepts[0] ??
    null;

  // Keep active pointers valid after sync/logout/deletes
  useEffect(() => {
    if (!activeLesson && lessons.length > 0) {
      setActiveLessonId(lessons[0].id);
      setActiveConceptId(lessons[0].concepts[0]?.id ?? null);
    }
  }, [activeLesson, lessons]);

  useEffect(() => {
    if (!pendingHandoff || pendingHandoff.target !== 'learn') return;
    onConsumeHandoff();

    if (pendingHandoff.sessionId) {
      const found = lessons.find((l) => l.id === pendingHandoff.sessionId);
      if (found) {
        setActiveLessonId(found.id);
        setActiveConceptId(found.concepts[0]?.id ?? null);
        return;
      }
    }

    if (pendingHandoff.prompt) {
      if (
        pendingHandoff.prompt.includes('youtube.com') ||
        pendingHandoff.prompt.includes('youtu.be')
      ) {
        setSourceTab('youtube');
        setYoutubeUrl(pendingHandoff.prompt);
      } else {
        setSourceTab('topic');
        setTopicInput(pendingHandoff.prompt);
      }
    }
  }, [lessons, onConsumeHandoff, pendingHandoff]);

  const runBuildLesson = useCallback(async () => {
    setError(null);
    setValidationError(null);

    try {
      setLoading(true);
      let topic = '';
      let sourceText = '';
      let sourceKind: 'youtube' | 'document' | 'topic' = sourceTab;
      let sourceLabel = '';
      let sourceUrl: string | undefined;
      let activeAttachment: UploadedAttachment | null = null;

      if (sourceTab === 'youtube') {
        const trimmed = youtubeUrl.trim();
        if (!trimmed) {
          setValidationError('Paste a public YouTube lecture link first.');
          setLoading(false);
          return;
        }
        setStatusMessage('Fetching public captions from YouTube...');
        const yt = await ingestYouTubeTranscript(trimmed);
        topic = yt.title;
        sourceText = yt.transcript;
        sourceLabel = yt.author ? `${yt.title} · ${yt.author}` : yt.title;
        sourceUrl = yt.url;
        setStatusMessage(
          `Loaded transcript (${yt.wordCount.toLocaleString()} words). Analyzing concepts...`
        );
      } else if (sourceTab === 'document') {
        const text = notesInput.trim() || attachment?.textContent?.trim() || '';
        if (!text && !attachment) {
          setValidationError('Paste lecture notes or upload a .txt, .md, or .pdf file.');
          setLoading(false);
          return;
        }
        topic = topicInput.trim() || attachment?.name.replace(/\.[^.]+$/, '') || 'Study Notes';
        sourceText = text;
        sourceLabel = attachment?.name || topic;
        activeAttachment = attachment && attachment.kind !== 'text' ? attachment : null;
      } else {
        const trimmed = topicInput.trim();
        if (!trimmed) {
          setValidationError('Enter a topic you want to learn from first principles.');
          setLoading(false);
          return;
        }
        topic = trimmed;
        sourceLabel = trimmed;
      }

      const mod = await buildStructuredLesson({
        topic,
        sourceText,
        sourceKind,
        sourceLabel,
        sourceUrl,
        attachment: activeAttachment,
        level: explanationLevel,
        onStatus: (msg) => setStatusMessage(msg),
      });

      const nextLessons = [mod, ...lessons].slice(0, 30);
      onSaveLessons(nextLessons);
      setActiveLessonId(mod.id);
      setActiveConceptId(mod.concepts[0]?.id ?? null);

      onSaveSession({
        id: `sess-${mod.id}`,
        kind: 'lesson',
        title: mod.title,
        topic: mod.sourceLabel,
        preview: `${mod.concepts.length} concepts · ${mod.chunkCount} chunk${mod.chunkCount === 1 ? '' : 's'}`,
        createdAt: mod.createdAt,
        updatedAt: mod.updatedAt,
        refId: mod.id,
      });

      setStatusMessage(null);
    } catch (err) {
      setStatusMessage(null);
      if (err instanceof UdamoApiError) {
        setError(err.info);
      } else {
        setError({
          code: 'LESSON_ERROR',
          message: err instanceof Error ? err.message : 'Unable to build lesson module.',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [
    attachment,
    explanationLevel,
    lessons,
    notesInput,
    onSaveLessons,
    onSaveSession,
    sourceTab,
    topicInput,
    youtubeUrl,
  ]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void runBuildLesson();
  };

  const updateConcept = (
    lessonId: string,
    conceptId: string,
    patch: Partial<LessonModule['concepts'][number]>
  ) => {
    const updatedAt = new Date().toISOString();
    const next = lessons.map((lesson) => {
      if (lesson.id !== lessonId) return lesson;
      return {
        ...lesson,
        updatedAt,
        concepts: lesson.concepts.map((c) =>
          c.id === conceptId ? { ...c, ...patch } : c
        ),
      };
    });
    onSaveLessons(next);
  };

  const handleSelectOption = (option: string) => {
    if (!activeLesson || !activeConcept) return;
    const isCorrect = option === activeConcept.checkQuestion.correctAnswer;
    updateConcept(activeLesson.id, activeConcept.id, {
      selectedOption: option,
      ...(isCorrect ? { mastered: true } : {}),
    });
  };

  const handleToggleMastered = () => {
    if (!activeLesson || !activeConcept) return;
    updateConcept(activeLesson.id, activeConcept.id, {
      mastered: !activeConcept.mastered,
    });
  };

  const handleDeleteLesson = (id: string) => {
    const remaining = lessons.filter((l) => l.id !== id);
    onSaveLessons(remaining);
    if (activeLessonId === id) {
      setActiveLessonId(remaining[0]?.id ?? null);
      setActiveConceptId(remaining[0]?.concepts[0]?.id ?? null);
    }
  };

  const masteredCount = activeLesson
    ? activeLesson.concepts.filter((c) => c.mastered).length
    : 0;
  const masteryPct =
    activeLesson && activeLesson.concepts.length > 0
      ? Math.round((masteredCount / activeLesson.concepts.length) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[var(--ud-text)]">
          Learn Studio
        </h1>
        <p className="text-sm text-[var(--ud-text-muted)]">
          Turn a YouTube lecture, long document, or topic into a structured concept-by-concept lesson with examples, diagrams, and knowledge checks.
        </p>
      </div>

      {/* Ingestion Form */}
      <form onSubmit={handleSubmit} className="ud-card p-5 space-y-4">
        <div
          role="tablist"
          aria-label="Lesson source"
          className="inline-flex flex-wrap gap-1 p-1 rounded-[var(--ud-radius-sm)] bg-[var(--ud-surface-muted)] border border-[var(--ud-border)]"
        >
          {(
            [
              { id: 'youtube', label: 'YouTube Lecture', icon: PlayCircle },
              { id: 'document', label: 'Notes / PDF / Text', icon: FileText },
              { id: 'topic', label: 'Topic Deep Dive', icon: BookOpen },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = sourceTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  setSourceTab(tab.id);
                  setValidationError(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-[6px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--ud-surface)] text-[var(--ud-text)] shadow-sm'
                    : 'text-[var(--ud-text-muted)] hover:text-[var(--ud-text)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {sourceTab === 'youtube' && (
          <div className="space-y-2">
            <label htmlFor="learn-youtube-url" className="block text-sm font-semibold text-[var(--ud-text)]">
              YouTube video link
            </label>
            <input
              id="learn-youtube-url"
              type="url"
              value={youtubeUrl}
              onChange={(e) => {
                setYoutubeUrl(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="https://www.youtube.com/watch?v=..."
              className="ud-input w-full px-3.5 py-2.5 text-sm"
            />
            <p className="text-xs text-[var(--ud-text-muted)]">
              UDAMO reads the video&apos;s public caption transcript in chunks so long lectures are covered without silently dropping content.
            </p>
          </div>
        )}

        {sourceTab === 'document' && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="learn-doc-title" className="block text-sm font-semibold text-[var(--ud-text)]">
                Lesson title (optional)
              </label>
              <input
                id="learn-doc-title"
                type="text"
                value={topicInput}
                onChange={(e) => setTopicInput(e.target.value)}
                placeholder="e.g., Chapter 4 — Thermodynamics"
                className="ud-input w-full px-3.5 py-2 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="learn-notes" className="block text-sm font-semibold text-[var(--ud-text)]">
                Paste notes, transcript, or textbook text
              </label>
              <textarea
                id="learn-notes"
                rows={4}
                value={notesInput}
                onChange={(e) => {
                  setNotesInput(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="Paste as much study material as you need — long passages are automatically split into overlapping chunks..."
                className="ud-input w-full px-3.5 py-2.5 text-sm leading-relaxed resize-y"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <AttachmentPicker
                attachment={attachment}
                onChange={(file) => {
                  setAttachment(file);
                  if (validationError) setValidationError(null);
                }}
                onError={(msg) => setValidationError(msg)}
              />
              {notesInput.trim().length > 0 && (
                <span className="text-xs text-[var(--ud-text-muted)] font-mono tabular-nums">
                  {notesInput.trim().length.toLocaleString()} chars
                </span>
              )}
            </div>
          </div>
        )}

        {sourceTab === 'topic' && (
          <div className="space-y-2">
            <label htmlFor="learn-topic" className="block text-sm font-semibold text-[var(--ud-text)]">
              Topic or concept to master
            </label>
            <input
              id="learn-topic"
              type="text"
              value={topicInput}
              onChange={(e) => {
                setTopicInput(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="e.g., How gradient descent works, Photosynthesis light & dark cycles, Dynamic Programming"
              className="ud-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
        )}

        {validationError && (
          <p role="alert" className="text-xs font-medium text-[var(--ud-danger)]">
            {validationError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="text-xs text-[var(--ud-text-muted)]">
            {statusMessage ? (
              <span className="inline-flex items-center gap-2 font-medium text-[var(--ud-primary)]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                {statusMessage}
              </span>
            ) : (
              <span>Generates ordered concepts, intuition, examples, and mastery checks.</span>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="ud-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm whitespace-nowrap cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Building Lesson...</span>
              </>
            ) : (
              <>
                <span>Build Interactive Lesson</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </form>

      {error && (
        <ErrorBanner
          error={error}
          onRetry={() => void runBuildLesson()}
          onDismiss={() => setError(null)}
        />
      )}

      {/* Active Learning Workspace */}
      {activeLesson ? (
        <div className="space-y-5">
          {/* Module Overview & Mastery Bar */}
          <section className="ud-card p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1.5 max-w-3xl">
                <p className="text-xs font-medium text-[var(--ud-olive)] capitalize">
                  {activeLesson.sourceKind === 'youtube'
                    ? 'YouTube Lecture'
                    : activeLesson.sourceKind === 'document'
                      ? 'Document Module'
                      : 'Topic Module'}{' '}
                  · {activeLesson.estimatedMinutes} min · {activeLesson.chunkCount} chunk{activeLesson.chunkCount === 1 ? '' : 's'} processed
                  {activeLesson.totalCharsProcessed > 0
                    ? ` (${activeLesson.totalCharsProcessed.toLocaleString()} chars)`
                    : ''}
                </p>
                <h2 className="text-xl sm:text-2xl font-bold text-[var(--ud-text)]">
                  {activeLesson.title}
                </h2>
                <p className="text-sm leading-relaxed text-[var(--ud-text-muted)]">
                  {activeLesson.overview}
                </p>
              </div>

              <div className="shrink-0 sm:text-right space-y-1">
                <p className="text-xs font-medium text-[var(--ud-text-muted)]">
                  Mastery Progress
                </p>
                <p className="text-2xl font-bold font-mono tabular-nums text-[var(--ud-text)]">
                  {masteredCount}/{activeLesson.concepts.length}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <div
                className="h-2 rounded-full bg-[var(--ud-surface-muted)] overflow-hidden"
                role="progressbar"
                aria-valuenow={masteryPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Lesson mastery progress"
              >
                <div
                  className="h-full bg-[var(--ud-primary)] transition-[width] duration-300"
                  style={{ width: `${masteryPct}%` }}
                />
              </div>
            </div>
          </section>

          {/* Concept Roadmap + Active Teaching Canvas */}
          <div className="grid lg:grid-cols-12 gap-5 items-start">
            <aside className="lg:col-span-4 space-y-4">
              <div className="ud-card overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--ud-border)]">
                  <p className="text-xs font-semibold text-[var(--ud-text)]">
                    Concept Roadmap
                  </p>
                </div>
                <div className="divide-y divide-[var(--ud-border)]">
                  {activeLesson.concepts.map((concept) => {
                    const isSelected = activeConcept?.id === concept.id;
                    const prereqTitles = concept.prerequisiteIds
                      .map((pid) => activeLesson.concepts.find((x) => x.id === pid)?.title)
                      .filter(Boolean);
                    return (
                      <button
                        key={concept.id}
                        type="button"
                        onClick={() => setActiveConceptId(concept.id)}
                        className={`w-full text-left px-4 py-3.5 transition-colors flex items-start gap-3 cursor-pointer ${
                          isSelected
                            ? 'bg-[var(--ud-highlight)]'
                            : 'hover:bg-[var(--ud-surface-muted)]'
                        }`}
                      >
                        <span
                          className={`w-6 h-6 rounded-full shrink-0 text-xs font-bold font-mono inline-flex items-center justify-center mt-0.5 ${
                            concept.mastered
                              ? 'bg-[var(--ud-primary)] text-[var(--ud-primary-fg)]'
                              : 'border border-[var(--ud-border-strong)] text-[var(--ud-text-muted)]'
                          }`}
                        >
                          {concept.mastered ? (
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            concept.order
                          )}
                        </span>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-sm font-semibold text-[var(--ud-text)]">
                            {concept.title}
                          </p>
                          {prereqTitles.length > 0 && (
                            <p className="text-[11px] text-[var(--ud-text-muted)] truncate">
                              Builds on: {prereqTitles.join(', ')}
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {lessons.length > 1 && (
                <div className="ud-card overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-[var(--ud-border)]">
                    <p className="text-xs font-semibold text-[var(--ud-text-muted)]">
                      Saved Modules ({lessons.length})
                    </p>
                  </div>
                  <div className="divide-y divide-[var(--ud-border)] max-h-[240px] overflow-y-auto ud-scrollbar">
                    {lessons.map((lesson) => (
                      <div
                        key={lesson.id}
                        className={`flex items-center gap-1 px-3 py-2.5 ${
                          lesson.id === activeLesson.id
                            ? 'bg-[var(--ud-highlight)]'
                            : 'hover:bg-[var(--ud-surface-muted)]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveLessonId(lesson.id);
                            setActiveConceptId(lesson.concepts[0]?.id ?? null);
                          }}
                          className="flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <p className="text-xs font-semibold text-[var(--ud-text)] truncate">
                            {lesson.title}
                          </p>
                          <p className="text-[11px] text-[var(--ud-text-muted)] capitalize">
                            {lesson.concepts.filter((c) => c.mastered).length}/{lesson.concepts.length} mastered
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteLesson(lesson.id)}
                          aria-label={`Delete lesson ${lesson.title}`}
                          className="ud-btn-ghost p-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </aside>

            {activeConcept && (
              <section className="lg:col-span-8 ud-card p-6 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--ud-border)]">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[var(--ud-olive)] font-mono">
                      CONCEPT {activeConcept.order} OF {activeLesson.concepts.length}
                    </p>
                    <h3 className="text-xl font-bold text-[var(--ud-text)]">
                      {activeConcept.title}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={handleToggleMastered}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs rounded-[var(--ud-radius-sm)] font-semibold cursor-pointer ${
                      activeConcept.mastered
                        ? 'bg-[var(--ud-primary)] text-[var(--ud-primary-fg)]'
                        : 'ud-btn-secondary'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{activeConcept.mastered ? 'Mastered' : 'Mark mastered'}</span>
                  </button>
                </div>

                {/* Core Explanation */}
                <div className="space-y-2">
                  <h4 className="text-sm font-semibold text-[var(--ud-text)]">
                    Core Idea
                  </h4>
                  <SafeMarkdown content={activeConcept.summary} />
                </div>

                {/* Why It Works */}
                <div className="rounded-[var(--ud-radius-sm)] bg-[var(--ud-highlight)] p-5 space-y-1.5">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-[var(--ud-highlight-fg)]">
                    Why It Works
                  </h4>
                  <SafeMarkdown content={activeConcept.whyItWorks} />
                </div>

                {/* Worked Example */}
                {activeConcept.example && (
                  <div className="rounded-[var(--ud-radius-sm)] border border-[var(--ud-border)] bg-[var(--ud-surface-muted)] p-5 space-y-1.5">
                    <h4 className="text-xs font-bold uppercase tracking-wide text-[var(--ud-text)]">
                      Worked Example
                    </h4>
                    <SafeMarkdown content={activeConcept.example} />
                  </div>
                )}

                {/* Common Misconception */}
                {activeConcept.misconception && (
                  <div className="rounded-[var(--ud-radius-sm)] border border-[var(--ud-border)] bg-[var(--ud-gold-bg)] p-4 flex items-start gap-3">
                    <AlertTriangle
                      className="w-4 h-4 shrink-0 mt-0.5"
                      style={{ color: 'var(--ud-gold-text)' }}
                      aria-hidden="true"
                    />
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-xs font-semibold" style={{ color: 'var(--ud-gold-text)' }}>
                        Common Misconception to Avoid
                      </p>
                      <p className="text-sm text-[var(--ud-text)] leading-relaxed">
                        {activeConcept.misconception}
                      </p>
                    </div>
                  </div>
                )}

                {/* Interactive Knowledge Check */}
                <div className="border-t border-[var(--ud-border)] pt-5 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wide text-[var(--ud-olive)]">
                    Knowledge Check
                  </p>
                  <p className="text-sm sm:text-[15px] font-semibold text-[var(--ud-text)]">
                    {activeConcept.checkQuestion.prompt}
                  </p>

                  <div className="space-y-2">
                    {activeConcept.checkQuestion.options.map((opt) => {
                      const chosen = activeConcept.selectedOption === opt;
                      const isCorrectOpt = opt === activeConcept.checkQuestion.correctAnswer;
                      const answered = Boolean(activeConcept.selectedOption);
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => handleSelectOption(opt)}
                          className={`w-full text-left px-4 py-3 rounded-[var(--ud-radius-sm)] border text-sm transition-colors flex items-start justify-between gap-3 cursor-pointer ${
                            answered && isCorrectOpt
                              ? 'border-[var(--ud-primary)] bg-[var(--ud-highlight)] text-[var(--ud-highlight-fg)] font-medium'
                              : chosen && !isCorrectOpt
                                ? 'border-[var(--ud-danger-border)] bg-[var(--ud-danger-bg)] text-[var(--ud-text)]'
                                : 'border-[var(--ud-border)] bg-[var(--ud-surface)] hover:bg-[var(--ud-surface-muted)] text-[var(--ud-text)]'
                          }`}
                        >
                          <span>{opt}</span>
                          {answered && isCorrectOpt && (
                            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                          )}
                          {chosen && !isCorrectOpt && (
                            <XCircle className="w-4 h-4 text-[var(--ud-danger)] shrink-0 mt-0.5" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {activeConcept.selectedOption && (
                    <div className="rounded-[var(--ud-radius-sm)] bg-[var(--ud-surface-muted)] p-4 space-y-1.5 text-sm">
                      <p className="font-semibold text-[var(--ud-text)]">
                        {activeConcept.selectedOption === activeConcept.checkQuestion.correctAnswer
                          ? 'Correct — concept marked mastered.'
                          : 'Not quite — review why:'}
                      </p>
                      <p className="text-[var(--ud-text-muted)] leading-relaxed">
                        {activeConcept.checkQuestion.explanation}
                      </p>
                      {activeConcept.selectedOption !== activeConcept.checkQuestion.correctAnswer &&
                        activeConcept.checkQuestion.whyOthersWrong?.[
                          activeConcept.selectedOption
                        ] && (
                          <p className="text-xs text-[var(--ud-text-muted)] pt-1">
                            Why that choice fails:{' '}
                            {
                              activeConcept.checkQuestion.whyOthersWrong[
                                activeConcept.selectedOption
                              ]
                            }
                          </p>
                        )}
                    </div>
                  )}
                </div>

                {/* Deep-Dive Handoffs */}
                <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--ud-border)]">
                  <button
                    type="button"
                    onClick={() =>
                      onHandoff({
                        target: 'visual',
                        prompt: activeConcept.diagramHint || activeConcept.title,
                        diagramType: 'flowchart',
                        autoRun: true,
                      })
                    }
                    className="ud-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs cursor-pointer"
                  >
                    <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Visualize Concept</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onHandoff({
                        target: 'tutor',
                        prompt: `Teach me "${activeConcept.title}" (from "${activeLesson.title}") with another analogy and ask me a follow-up question.`,
                        topic: activeConcept.title,
                      })
                    }
                    className="ud-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Ask AI Tutor</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onHandoff({
                        target: 'quizzes',
                        topic: activeConcept.title,
                        prompt: `${activeConcept.summary}\n${activeConcept.whyItWorks}`,
                      })
                    }
                    className="ud-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Quiz This Concept</span>
                  </button>
                </div>
              </section>
            )}
          </div>
        </div>
      ) : (
        <div className="ud-card p-10 text-center space-y-4">
          <GraduationCap className="w-6 h-6 text-[var(--ud-olive)] mx-auto" aria-hidden="true" />
          <div className="space-y-1.5">
            <p className="text-base font-semibold text-[var(--ud-text)]">
              No lesson modules yet
            </p>
            <p className="text-sm text-[var(--ud-text-muted)] max-w-md mx-auto leading-relaxed">
              Import a YouTube lecture, paste long study notes, or upload a PDF above. UDAMO breaks it into ordered concepts with explanations, intuition, and mastery checks.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            {['How Neural Networks Learn', 'Newton’s Laws of Motion', 'HTTP & REST APIs'].map(
              (sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => {
                    setSourceTab('topic');
                    setTopicInput(sample);
                  }}
                  className="ud-btn-secondary px-3.5 py-1.5 text-xs cursor-pointer"
                >
                  Try &ldquo;{sample}&rdquo;
                </button>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
