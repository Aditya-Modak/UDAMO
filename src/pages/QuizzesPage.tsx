import {
  ArrowRight,
  CheckCircle2,
  GitBranch,
  Loader2,
  MessageSquare,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { ErrorBanner } from '../components/ErrorBanner';
import { generateQuiz, gradeShortAnswers, UdamoApiError } from '../services/aiService';
import type {
  ApiErrorInfo,
  ExplanationLevel,
  PendingHandoff,
  QuizAttempt,
  QuizDifficulty,
  QuizQuestion,
  QuizQuestionType,
  QuizSubmissionItem,
  StudySession,
} from '../types/udamo';
import { computeTopicBreakdown, normalizeAnswer } from '../utils/progress';

interface QuizzesPageProps {
  explanationLevel: ExplanationLevel;
  attempts: QuizAttempt[];
  onSaveAttempt: (attempt: QuizAttempt) => void;
  onSaveSession: (session: StudySession) => void;
  pendingHandoff: PendingHandoff | null;
  onConsumeHandoff: () => void;
  onHandoff: (handoff: PendingHandoff) => void;
}

export function QuizzesPage({
  explanationLevel,
  attempts,
  onSaveAttempt,
  onSaveSession,
  pendingHandoff,
  onConsumeHandoff,
  onHandoff,
}: QuizzesPageProps) {
  const [topic, setTopic] = useState('');
  const [material, setMaterial] = useState('');
  const [count, setCount] = useState(5);
  const [difficulty, setDifficulty] = useState<QuizDifficulty>('medium');
  const [questionType, setQuestionType] = useState<QuizQuestionType>('mcq');

  const [generating, setGenerating] = useState(false);
  const [grading, setGrading] = useState(false);
  const [error, setError] = useState<ApiErrorInfo | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [activeTitle, setActiveTitle] = useState('');
  const [activeTopic, setActiveTopic] = useState('');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [currentAttempt, setCurrentAttempt] = useState<QuizAttempt | null>(null);

  const startGeneration = useCallback(
    async (overrideTopic?: string) => {
      const targetTopic = (overrideTopic ?? topic).trim();
      if (!targetTopic && !material.trim()) {
        setValidationError('Enter a topic or paste study material to generate a quiz.');
        return;
      }

      setValidationError(null);
      setError(null);
      setGenerating(true);
      setCurrentAttempt(null);
      setQuestions([]);
      setAnswers({});

      try {
        const result = await generateQuiz({
          topic: targetTopic,
          material: material.trim(),
          count,
          difficulty,
          questionType,
          level: explanationLevel,
        });
        setActiveTitle(result.title);
        setActiveTopic(targetTopic || result.title);
        setQuestions(result.questions);
      } catch (err) {
        if (err instanceof UdamoApiError) {
          setError(err.info);
        } else {
          setError({
            code: 'QUIZ_ERROR',
            message: err instanceof Error ? err.message : 'Unable to generate quiz.',
          });
        }
      } finally {
        setGenerating(false);
      }
    },
    [count, difficulty, explanationLevel, material, questionType, topic]
  );

  useEffect(() => {
    if (!pendingHandoff || pendingHandoff.target !== 'quizzes') return;
    onConsumeHandoff();
    if (pendingHandoff.topic && pendingHandoff.prompt) {
      setTopic(pendingHandoff.topic);
      setMaterial(pendingHandoff.prompt);
      if (pendingHandoff.autoRun) {
        void startGeneration(pendingHandoff.topic);
      }
    } else if (pendingHandoff.topic || pendingHandoff.prompt) {
      const t = pendingHandoff.topic || pendingHandoff.prompt || '';
      setTopic(t);
      if (pendingHandoff.autoRun) {
        void startGeneration(t);
      }
    }
  }, [onConsumeHandoff, pendingHandoff, startGeneration]);

  const handleGenerate = (event: FormEvent) => {
    event.preventDefault();
    void startGeneration();
  };

  const handleSubmitQuiz = async () => {
    if (questions.length === 0) return;
    setGrading(true);
    setError(null);

    try {
      const submissions: QuizSubmissionItem[] = [];
      const shortItems: Array<{
        questionId: string;
        prompt: string;
        correctAnswer: string;
        userAnswer: string;
      }> = [];

      for (const q of questions) {
        const userAnswer = (answers[q.id] ?? '').trim();
        if (q.type === 'short_answer' && userAnswer) {
          shortItems.push({
            questionId: q.id,
            prompt: q.prompt,
            correctAnswer: q.correctAnswer,
            userAnswer,
          });
        } else if (q.type === 'mcq' || q.type === 'true_false') {
          const isCorrect =
            Boolean(userAnswer) &&
            userAnswer.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase();
          submissions.push({
            questionId: q.id,
            userAnswer,
            isCorrect,
            score: isCorrect ? 1 : 0,
          });
        } else {
          const isCorrect =
            Boolean(userAnswer) &&
            normalizeAnswer(userAnswer) === normalizeAnswer(q.correctAnswer);
          submissions.push({
            questionId: q.id,
            userAnswer,
            isCorrect,
            score: isCorrect ? 1 : 0,
          });
        }
      }

      if (shortItems.length > 0) {
        try {
          const graded = await gradeShortAnswers(shortItems);
          const gradedMap = new Map(graded.map((g) => [g.questionId, g]));
          for (const item of shortItems) {
            const g = gradedMap.get(item.questionId);
            if (g) {
              submissions.push({
                questionId: item.questionId,
                userAnswer: item.userAnswer,
                isCorrect: Boolean(g.isCorrect),
                score: Math.max(0, Math.min(1, Number(g.score) || 0)),
                feedback: g.feedback,
              });
            } else {
              submissions.push({
                questionId: item.questionId,
                userAnswer: item.userAnswer,
                isCorrect: false,
                score: 0,
                feedback: 'Compare your answer carefully with the model answer below.',
              });
            }
          }
        } catch {
          // Honest notice without faking AI grading
          for (const item of shortItems) {
            submissions.push({
              questionId: item.questionId,
              userAnswer: item.userAnswer,
              isCorrect: false,
              score: 0,
              feedback:
                'Automated short-answer grading was unavailable. Please compare your response against the model answer below.',
            });
          }
        }
      }

      const orderedSubmissions = questions.map((q) => {
        return (
          submissions.find((s) => s.questionId === q.id) ?? {
            questionId: q.id,
            userAnswer: (answers[q.id] ?? '').trim(),
            isCorrect: false,
            score: 0,
          }
        );
      });

      const totalScore = orderedSubmissions.reduce((acc, s) => acc + s.score, 0);
      const correctCount = orderedSubmissions.filter((s) => s.isCorrect).length;
      const scorePercent = Math.round((totalScore / questions.length) * 100);
      const { topicBreakdown, weakConcepts } = computeTopicBreakdown(
        questions,
        orderedSubmissions
      );

      const attempt: QuizAttempt = {
        id: `quiz-${Date.now()}`,
        title: activeTitle || `${activeTopic} Quiz`,
        topic: activeTopic || 'Practice Quiz',
        difficulty,
        questionType,
        questions,
        submissions: orderedSubmissions,
        scorePercent,
        correctCount,
        totalCount: questions.length,
        weakConcepts,
        topicBreakdown,
        createdAt: new Date().toISOString(),
      };

      setCurrentAttempt(attempt);
      onSaveAttempt(attempt);
      onSaveSession({
        id: `sess-${attempt.id}`,
        kind: 'quiz',
        title: attempt.title,
        topic: attempt.topic,
        preview: `Scored ${attempt.scorePercent}% (${attempt.correctCount}/${attempt.totalCount})`,
        createdAt: attempt.createdAt,
        updatedAt: attempt.createdAt,
        refId: attempt.id,
      });
    } finally {
      setGrading(false);
    }
  };

  const handleReset = () => {
    setQuestions([]);
    setAnswers({});
    setCurrentAttempt(null);
    setError(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[var(--ud-text)]">
            Quizzes
          </h1>
          <p className="text-sm text-[var(--ud-text-muted)]">
            Practice active recall on any topic or pasted notes. Every attempt saves to your Progress.
          </p>
        </div>
        {(questions.length > 0 || currentAttempt) && (
          <button
            type="button"
            onClick={handleReset}
            className="ud-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>New Quiz</span>
          </button>
        )}
      </div>

      {error && (
        <ErrorBanner
          error={error}
          onRetry={() => void startGeneration()}
          onDismiss={() => setError(null)}
        />
      )}

      {/* Setup Form */}
      {questions.length === 0 && !currentAttempt && (
        <form onSubmit={handleGenerate} className="ud-card p-5 sm:p-6 space-y-5">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="quiz-topic" className="block text-sm font-semibold text-[var(--ud-text)]">
                Topic
              </label>
              <input
                id="quiz-topic"
                type="text"
                value={topic}
                onChange={(e) => {
                  setTopic(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="e.g., Newton's Laws of Motion, Dynamic Programming, Photosynthesis"
                className="ud-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="quiz-material" className="block text-sm font-semibold text-[var(--ud-text)]">
                Or paste study material (optional)
              </label>
              <textarea
                id="quiz-material"
                rows={4}
                value={material}
                onChange={(e) => {
                  setMaterial(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="Paste lecture notes, textbook excerpts, or formulas to quiz directly from them..."
                className="ud-input w-full px-3.5 py-2.5 text-sm resize-y"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="quiz-count" className="block text-sm font-semibold text-[var(--ud-text)]">
                Number of questions
              </label>
              <select
                id="quiz-count"
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="ud-input w-full px-3.5 py-2.5 text-sm"
              >
                {[3, 5, 8, 10].map((n) => (
                  <option key={n} value={n}>
                    {n} questions
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="quiz-difficulty" className="block text-sm font-semibold text-[var(--ud-text)]">
                Difficulty
              </label>
              <select
                id="quiz-difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as QuizDifficulty)}
                className="ud-input w-full px-3.5 py-2.5 text-sm"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="quiz-type" className="block text-sm font-semibold text-[var(--ud-text)]">
                Question type
              </label>
              <select
                id="quiz-type"
                value={questionType}
                onChange={(e) => setQuestionType(e.target.value as QuizQuestionType)}
                className="ud-input w-full px-3.5 py-2.5 text-sm"
              >
                <option value="mcq">Multiple Choice</option>
                <option value="true_false">True / False</option>
                <option value="fill_blank">Fill in the Blank</option>
                <option value="short_answer">Short Answer</option>
                <option value="mixed">Mixed Formats</option>
              </select>
            </div>
          </div>

          {validationError && (
            <p role="alert" className="text-xs font-medium text-[var(--ud-danger)]">
              {validationError}
            </p>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={generating}
              className="ud-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm cursor-pointer"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Generating Quiz...</span>
                </>
              ) : (
                <>
                  <span>Generate Quiz</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Active Quiz Questions */}
      {questions.length > 0 && !currentAttempt && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-[var(--ud-text)]">{activeTitle}</h2>
              <p className="text-xs text-[var(--ud-text-muted)] capitalize tabular-nums">
                {questions.length} questions · {difficulty} · {questionType.replace('_', ' ')}
              </p>
            </div>
            <span className="text-xs font-medium font-mono tabular-nums text-[var(--ud-text-muted)]">
              {Object.values(answers).filter((v) => v.trim()).length}/{questions.length} answered
            </span>
          </div>

          <div className="space-y-4">
            {questions.map((q, idx) => (
              <article key={q.id} className="ud-card p-5 space-y-3.5">
                <div className="flex items-center gap-2 text-xs text-[var(--ud-text-muted)]">
                  <span className="font-mono font-semibold tabular-nums text-[var(--ud-text)]">
                    Q{idx + 1}
                  </span>
                  <span>·</span>
                  <span>{q.topic}</span>
                </div>
                <p className="text-sm sm:text-[15px] font-medium leading-relaxed text-[var(--ud-text)]">
                  {q.prompt}
                </p>

                {(q.type === 'mcq' || q.type === 'true_false') && q.options ? (
                  <div className="space-y-2">
                    {q.options.map((option) => {
                      const selected = answers[q.id] === option;
                      return (
                        <button
                          key={option}
                          type="button"
                          onClick={() =>
                            setAnswers((prev) => ({ ...prev, [q.id]: option }))
                          }
                          className={`w-full text-left px-4 py-2.5 rounded-[var(--ud-radius-sm)] border text-sm transition-colors cursor-pointer ${
                            selected
                              ? 'border-[var(--ud-primary)] bg-[var(--ud-highlight)] text-[var(--ud-highlight-fg)] font-medium'
                              : 'border-[var(--ud-border)] bg-[var(--ud-surface)] text-[var(--ud-text)] hover:bg-[var(--ud-surface-muted)]'
                          }`}
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>
                ) : q.type === 'fill_blank' ? (
                  <input
                    type="text"
                    value={answers[q.id] ?? ''}
                    onChange={(e) =>
                      setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                    }
                    placeholder="Type the missing word or value..."
                    aria-label={`Answer for question ${idx + 1}`}
                    className="ud-input w-full px-3.5 py-2.5 text-sm"
                  />
                ) : (
                  <textarea
                    rows={3}
                    value={answers[q.id] ?? ''}
                    onChange={(e) =>
                      setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                    }
                    placeholder="Write your short answer explaining the core idea..."
                    aria-label={`Answer for question ${idx + 1}`}
                    className="ud-input w-full px-3.5 py-2.5 text-sm resize-y"
                  />
                )}
              </article>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void handleSubmitQuiz()}
              disabled={grading}
              className="ud-btn-primary inline-flex items-center gap-2 px-6 py-3 text-sm cursor-pointer"
            >
              {grading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Grading &amp; Analyzing...</span>
                </>
              ) : (
                <span>Submit Quiz</span>
              )}
            </button>
          </div>
        </section>
      )}

      {/* Results Breakdown */}
      {currentAttempt && (
        <section className="space-y-6">
          <div className="ud-card p-6 grid sm:grid-cols-3 gap-6 items-center">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[var(--ud-text-muted)]">Score</p>
              <p className="text-4xl font-bold font-mono tabular-nums text-[var(--ud-primary)]">
                {currentAttempt.scorePercent}%
              </p>
              <p className="text-xs text-[var(--ud-text-muted)] tabular-nums">
                {currentAttempt.correctCount} of {currentAttempt.totalCount} correct
              </p>
            </div>

            <div className="sm:col-span-2 space-y-3">
              <p className="text-xs font-semibold text-[var(--ud-text)]">
                Topic-Wise Results
              </p>
              <div className="space-y-2.5">
                {currentAttempt.topicBreakdown.map((tb) => (
                  <div key={tb.topic} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--ud-text)]">{tb.topic}</span>
                      <span className="font-mono tabular-nums text-[var(--ud-text-muted)]">
                        {tb.accuracy}% ({tb.correct}/{tb.total})
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--ud-surface-muted)] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${tb.accuracy}%`,
                          backgroundColor:
                            tb.accuracy >= 75 ? 'var(--ud-primary)' : 'var(--ud-gold)',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {currentAttempt.weakConcepts.length > 0 && (
            <div className="rounded-[var(--ud-radius)] border border-[var(--ud-border-strong)] bg-[var(--ud-gold-bg)] p-5 space-y-3">
              <p className="text-sm font-semibold text-[var(--ud-gold-text)]">
                Weak Concepts to Revisit
              </p>
              <div className="flex flex-wrap gap-2">
                {currentAttempt.weakConcepts.map((wc) => (
                  <div
                    key={wc}
                    className="flex flex-wrap items-center gap-2 rounded-[var(--ud-radius-sm)] bg-[var(--ud-surface)] border border-[var(--ud-border)] px-3.5 py-2 text-xs"
                  >
                    <span className="font-semibold text-[var(--ud-text)]">{wc}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onHandoff({
                          target: 'tutor',
                          prompt: `Teach me ${wc} from the ground up with a clear analogy and a quick example.`,
                          topic: wc,
                        })
                      }
                      className="inline-flex items-center gap-1 font-semibold text-[var(--ud-primary)] hover:underline cursor-pointer"
                    >
                      <MessageSquare className="w-3 h-3" aria-hidden="true" />
                      <span>Tutor</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onHandoff({
                          target: 'visual',
                          prompt: wc,
                          autoRun: true,
                        })
                      }
                      className="inline-flex items-center gap-1 font-semibold text-[var(--ud-primary)] hover:underline cursor-pointer"
                    >
                      <GitBranch className="w-3 h-3" aria-hidden="true" />
                      <span>Diagram</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-[var(--ud-text)]">
              Detailed Review
            </h3>
            {currentAttempt.questions.map((q, idx) => {
              const sub =
                currentAttempt.submissions.find((s) => s.questionId === q.id) ??
                currentAttempt.submissions[idx];
              return (
                <article key={q.id} className="ud-card p-5 space-y-3">
                  <div className="flex items-start gap-2.5">
                    {sub?.isCorrect ? (
                      <CheckCircle2
                        className="w-5 h-5 text-[var(--ud-primary)] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : (
                      <XCircle
                        className="w-5 h-5 text-[var(--ud-danger)] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                    <div className="space-y-1 flex-1 min-w-0">
                      <p className="text-xs text-[var(--ud-text-muted)]">
                        Question {idx + 1} · {q.topic} ·{' '}
                        <span className="font-semibold text-[var(--ud-text)]">
                          {sub?.isCorrect ? 'Correct' : 'Needs review'}
                        </span>
                      </p>
                      <p className="text-sm sm:text-[15px] font-medium text-[var(--ud-text)]">
                        {q.prompt}
                      </p>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3 text-xs sm:text-sm pt-1">
                    <div className="rounded-[var(--ud-radius-sm)] bg-[var(--ud-surface-muted)] p-3">
                      <p className="font-semibold text-[var(--ud-text-muted)] mb-0.5">
                        Your Answer
                      </p>
                      <p className="text-[var(--ud-text)]">
                        {sub?.userAnswer || 'No answer provided'}
                      </p>
                    </div>
                    <div className="rounded-[var(--ud-radius-sm)] bg-[var(--ud-highlight)] p-3">
                      <p className="font-semibold text-[var(--ud-highlight-fg)] mb-0.5">
                        Correct / Model Answer
                      </p>
                      <p className="text-[var(--ud-highlight-fg)]">{q.correctAnswer}</p>
                    </div>
                  </div>

                  {sub?.feedback && (
                    <p className="text-xs sm:text-sm text-[var(--ud-text)] bg-[var(--ud-surface-muted)] rounded-[var(--ud-radius-sm)] px-3.5 py-2.5">
                      <strong>Feedback:</strong> {sub.feedback}
                    </p>
                  )}

                  <div className="pt-2 border-t border-[var(--ud-border)] space-y-2">
                    <p className="text-xs sm:text-sm leading-relaxed text-[var(--ud-text)]">
                      <strong>Why it works:</strong> {q.explanation}
                    </p>
                    {q.whyOthersWrong && Object.keys(q.whyOthersWrong).length > 0 && (
                      <ul className="text-xs text-[var(--ud-text-muted)] space-y-1 pl-4 list-disc">
                        {Object.entries(q.whyOthersWrong).map(([opt, reason]) => (
                          <li key={opt}>
                            <strong className="text-[var(--ud-text)]">{opt}:</strong> {reason}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Past Attempts List */}
      {questions.length === 0 && !currentAttempt && attempts.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-[var(--ud-text)]">
            Past Quiz Attempts
          </h2>
          <div className="ud-card divide-y divide-[var(--ud-border)] overflow-hidden">
            {attempts.slice(0, 8).map((att) => (
              <button
                key={att.id}
                type="button"
                onClick={() => setCurrentAttempt(att)}
                className="w-full text-left px-5 py-3.5 hover:bg-[var(--ud-surface-muted)] transition-colors flex items-center justify-between gap-4 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--ud-text)] truncate">
                    {att.title}
                  </p>
                  <p className="text-xs text-[var(--ud-text-muted)] tabular-nums capitalize">
                    {att.difficulty} · {att.correctCount}/{att.totalCount} correct ·{' '}
                    {new Date(att.createdAt).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </p>
                </div>
                <span className="text-sm font-bold font-mono tabular-nums text-[var(--ud-primary)] shrink-0">
                  {att.scorePercent}%
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
