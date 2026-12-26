import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileSearch,
  GitBranch,
  Loader2,
  MessageSquare,
  Play,
  Square,
} from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { AttachmentPicker } from '../components/AttachmentPicker';
import { ErrorBanner } from '../components/ErrorBanner';
import { SafeMarkdown } from '../components/SafeMarkdown';
import {
  extractPaperQuestions,
  streamQuestionSolution,
  UdamoApiError,
} from '../services/aiService';
import type {
  AnswerMode,
  ApiErrorInfo,
  DetectedQuestion,
  ExplanationLevel,
  PendingHandoff,
  StudySession,
  UploadedAttachment,
} from '../types/udamo';

interface QuestionSolverPageProps {
  explanationLevel: ExplanationLevel;
  sessions: StudySession[];
  pendingHandoff: PendingHandoff | null;
  onConsumeHandoff: () => void;
  onSaveSession: (session: StudySession) => void;
  onHandoff: (handoff: PendingHandoff) => void;
}

const ANSWER_MODES: Array<{ id: AnswerMode; label: string; hint: string }> = [
  { id: 'quick', label: 'Quick Answer', hint: 'Direct result with concise why' },
  { id: 'step_by_step', label: 'Step-by-Step', hint: 'Every step and why it works' },
  { id: 'basics', label: 'Teach Me From Basics', hint: 'Built from first principles' },
  { id: 'exam_ready', label: 'Exam-Ready', hint: 'Full-marks structured format' },
];

export function QuestionSolverPage({
  explanationLevel,
  sessions,
  pendingHandoff,
  onConsumeHandoff,
  onSaveSession,
  onHandoff,
}: QuestionSolverPageProps) {
  const [prompt, setPrompt] = useState('');
  const [attachment, setAttachment] = useState<UploadedAttachment | null>(null);
  const [mode, setMode] = useState<AnswerMode>('step_by_step');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiErrorInfo | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Multi-question paper state
  const [detecting, setDetecting] = useState(false);
  const [detectProgress, setDetectProgress] = useState<{ current: number; total: number } | null>(null);
  const [batchCount, setBatchCount] = useState<number>(0);
  const [detectedQuestions, setDetectedQuestions] = useState<DetectedQuestion[]>([]);
  const [unreadableNotes, setUnreadableNotes] = useState<string[]>([]);
  const [solvingAll, setSolvingAll] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const stopAllRef = useRef(false);
  const lastActionRef = useRef<'solve' | 'detect'>('solve');

  const runSolve = useCallback(
    async (overridePrompt?: string, overrideAttachment?: UploadedAttachment | null, overrideMode?: AnswerMode) => {
      const activePrompt = (overridePrompt ?? prompt).trim();
      const activeAttachment = overrideAttachment !== undefined ? overrideAttachment : attachment;
      const activeMode = overrideMode ?? mode;

      if (!activePrompt && !activeAttachment) {
        setValidationError('Enter a question, paste study text, or upload a .txt, .pdf, or image file.');
        return;
      }

      lastActionRef.current = 'solve';
      setValidationError(null);
      setError(null);
      setOutput('');
      setLoading(true);

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const result = await streamQuestionSolution({
          prompt: activePrompt,
          attachment: activeAttachment,
          mode: activeMode,
          level: explanationLevel,
          signal: controller.signal,
          onUpdate: (text) => setOutput(text),
        });

        const titleSource = activePrompt || activeAttachment?.name || 'Solved Question';
        const now = new Date().toISOString();
        onSaveSession({
          id: `solver-${Date.now()}`,
          kind: 'solver',
          title: titleSource.slice(0, 72),
          topic: titleSource.slice(0, 48),
          preview: result.replace(/[#*`]/g, '').slice(0, 120),
          createdAt: now,
          updatedAt: now,
          mode: activeMode,
          prompt: activePrompt,
          response: result,
        });
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        if (err instanceof UdamoApiError) {
          setError(err.info);
        } else {
          setError({
            code: 'UNKNOWN',
            message: err instanceof Error ? err.message : 'Unable to solve this question.',
          });
        }
      } finally {
        setLoading(false);
      }
    },
    [attachment, explanationLevel, mode, onSaveSession, prompt]
  );

  // Consume handoffs from Dashboard / Recent Sessions
  useEffect(() => {
    if (!pendingHandoff || pendingHandoff.target !== 'solver') return;
    onConsumeHandoff();

    if (pendingHandoff.sessionId) {
      const existing = sessions.find((s) => s.id === pendingHandoff.sessionId);
      if (existing) {
        setPrompt(existing.prompt || existing.title);
        setOutput(existing.response || '');
        if (existing.mode) setMode(existing.mode);
        setError(null);
      }
      return;
    }

    const nextPrompt = pendingHandoff.prompt ?? '';
    const nextAtt = pendingHandoff.attachment ?? null;
    const nextMode = pendingHandoff.mode ?? 'step_by_step';
    setPrompt(nextPrompt);
    setAttachment(nextAtt);
    setMode(nextMode);
    if (pendingHandoff.autoRun && (nextPrompt.trim() || nextAtt)) {
      void runSolve(nextPrompt, nextAtt, nextMode);
    }
  }, [onConsumeHandoff, pendingHandoff, runSolve, sessions]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopAllRef.current = true;
    };
  }, []);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void runSolve();
  };

  const handleDetectPaper = async () => {
    if (!prompt.trim() && !attachment) {
      setValidationError('Paste a multi-question paper or upload a .txt, .pdf, or image file first.');
      return;
    }
    lastActionRef.current = 'detect';
    setValidationError(null);
    setError(null);
    setDetecting(true);
    setDetectProgress(null);
    setDetectedQuestions([]);
    setUnreadableNotes([]);

    try {
      const extracted = await extractPaperQuestions({
        text: prompt,
        attachment,
        onProgress: (current, total) => setDetectProgress({ current, total }),
      });
      setDetectedQuestions(extracted.questions);
      setUnreadableNotes(extracted.unreadableNotes);
      setBatchCount(extracted.batchCount);
    } catch (err) {
      if (err instanceof UdamoApiError) {
        setError(err.info);
      } else {
        setError({
          code: 'DETECT_FAILED',
          message: err instanceof Error ? err.message : 'Unable to detect questions.',
        });
      }
    } finally {
      setDetecting(false);
      setDetectProgress(null);
    }
  };

  const solveSingleDetected = async (index: number) => {
    const target = detectedQuestions[index];
    if (!target) return;

    setDetectedQuestions((prev) =>
      prev.map((q, idx) =>
        idx === index ? { ...q, solving: true, error: undefined } : q
      )
    );

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const fullText = await streamQuestionSolution({
        prompt: `Question ${target.number}: ${target.text}${
          target.issue ? `\nNote about readability/missing info: ${target.issue}` : ''
        }`,
        mode,
        level: explanationLevel,
        signal: controller.signal,
        onUpdate: (partial) => {
          setDetectedQuestions((prev) =>
            prev.map((q, idx) => (idx === index ? { ...q, solution: partial } : q))
          );
        },
      });

      setDetectedQuestions((prev) =>
        prev.map((q, idx) =>
          idx === index ? { ...q, solving: false, solution: fullText } : q
        )
      );

      const now = new Date().toISOString();
      onSaveSession({
        id: `solver-q-${Date.now()}-${index}`,
        kind: 'solver',
        title: `Q${target.number}: ${target.text.slice(0, 60)}`,
        topic: target.category,
        preview: fullText.replace(/[#*`]/g, '').slice(0, 120),
        createdAt: now,
        updatedAt: now,
        mode,
        prompt: target.text,
        response: fullText,
      });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        setDetectedQuestions((prev) =>
          prev.map((q, idx) => (idx === index ? { ...q, solving: false } : q))
        );
        return;
      }
      const message = err instanceof Error ? err.message : 'Failed to solve this question.';
      setDetectedQuestions((prev) =>
        prev.map((q, idx) =>
          idx === index ? { ...q, solving: false, error: message } : q
        )
      );
    }
  };

  const handleSolveAll = async () => {
    stopAllRef.current = false;
    setSolvingAll(true);
    for (let i = 0; i < detectedQuestions.length; i++) {
      if (stopAllRef.current) break;
      if (detectedQuestions[i].solution) continue;
      await solveSingleDetected(i);
    }
    setSolvingAll(false);
  };

  const handleStopStream = () => {
    abortRef.current?.abort();
    stopAllRef.current = true;
    setLoading(false);
    setSolvingAll(false);
  };

  const solverHistory = sessions.filter((s) => s.kind === 'solver').slice(0, 6);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[var(--ud-text)]">
            Question Solver
          </h1>
          <p className="text-sm text-[var(--ud-text-muted)]">
            Every solution explains why each step works. Upload single questions or multi-question papers.
          </p>
        </div>
        <p className="text-xs font-medium text-[var(--ud-text-muted)]">
          Depth level: <span className="text-[var(--ud-text)] capitalize">{explanationLevel}</span>
        </p>
      </div>

      {/* Mode Selector */}
      <div
        role="radiogroup"
        aria-label="Answer mode"
        className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5"
      >
        {ANSWER_MODES.map((m) => {
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setMode(m.id)}
              className={`text-left px-4 py-3 rounded-[var(--ud-radius-sm)] border transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--ud-primary)] bg-[var(--ud-highlight)] text-[var(--ud-highlight-fg)]'
                  : 'border-[var(--ud-border)] bg-[var(--ud-surface)] text-[var(--ud-text)] hover:bg-[var(--ud-surface-muted)]'
              }`}
            >
              <p className="text-sm font-semibold">{m.label}</p>
              <p className="text-xs opacity-80 mt-0.5">{m.hint}</p>
            </button>
          );
        })}
      </div>

      {/* Input Card */}
      <form onSubmit={handleSubmit} className="ud-card p-5 space-y-4">
        <label htmlFor="solver-input" className="block text-sm font-semibold text-[var(--ud-text)]">
          Question or pasted paper
        </label>
        <textarea
          id="solver-input"
          rows={5}
          value={prompt}
          onChange={(e) => {
            setPrompt(e.target.value);
            if (validationError) setValidationError(null);
          }}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              void runSolve();
            }
          }}
          placeholder="Paste a numerical problem, coding question, MCQ with options, or an entire multi-question sheet..."
          className="ud-input w-full px-4 py-3 text-sm sm:text-[15px] leading-relaxed resize-y min-h-[130px]"
        />

        {validationError && (
          <p role="alert" className="text-xs font-medium text-[var(--ud-danger)]">
            {validationError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <AttachmentPicker
            attachment={attachment}
            onChange={(file) => {
              setAttachment(file);
              if (validationError) setValidationError(null);
            }}
            onError={(msg) => setValidationError(msg)}
            disabled={loading || detecting}
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDetectPaper}
              disabled={loading || detecting || solvingAll}
              className="ud-btn-secondary inline-flex items-center gap-2 px-4 py-2.5 text-sm whitespace-nowrap cursor-pointer"
            >
              {detecting ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <FileSearch className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {detecting && detectProgress
                  ? `Scanning ${detectProgress.current}/${detectProgress.total}`
                  : 'Detect All Questions'}
              </span>
            </button>

            {loading || solvingAll ? (
              <button
                type="button"
                onClick={handleStopStream}
                className="ud-btn-secondary inline-flex items-center gap-2 px-4 py-2.5 text-sm whitespace-nowrap cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                className="ud-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm whitespace-nowrap cursor-pointer"
              >
                <span>Solve &amp; Explain</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </form>

      {error && (
        <ErrorBanner
          error={error}
          onRetry={() => {
            if (lastActionRef.current === 'detect') {
              void handleDetectPaper();
            } else {
              void runSolve();
            }
          }}
          onDismiss={() => setError(null)}
        />
      )}

      {/* Multi-Question Paper Results */}
      {detectedQuestions.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-[var(--ud-text)]">
                Detected Questions ({detectedQuestions.length})
              </h2>
              <p className="text-xs text-[var(--ud-text-muted)] tabular-nums">
                Scanned across {batchCount} {batchCount === 1 ? 'batch' : 'batches'} without dropping text.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSolveAll}
              disabled={solvingAll}
              className="ud-btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm whitespace-nowrap cursor-pointer"
            >
              {solvingAll ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{solvingAll ? 'Solving batch...' : 'Solve All Questions'}</span>
            </button>
          </div>

          {unreadableNotes.length > 0 && (
            <div className="rounded-[var(--ud-radius-sm)] border border-[var(--ud-border-strong)] bg-[var(--ud-gold-bg)] p-4 text-sm text-[var(--ud-text)] space-y-1">
              <p className="font-semibold flex items-center gap-2 text-[var(--ud-gold-text)]">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Unreadable or missing parts flagged</span>
              </p>
              <ul className="list-disc pl-5 text-xs space-y-1">
                {unreadableNotes.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-4">
            {detectedQuestions.map((q, idx) => (
              <article key={`${q.number}-${idx}`} className="ud-card p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ud-text-muted)]">
                      <span className="font-semibold font-mono tabular-nums text-[var(--ud-text)]">
                        Question {q.number}
                      </span>
                      <span>·</span>
                      <span className="capitalize">{q.category}</span>
                      {q.status !== 'readable' && (
                        <>
                          <span>·</span>
                          <span className="font-semibold text-[var(--ud-gold-text)] capitalize">
                            {q.status}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-sm sm:text-[15px] leading-relaxed text-[var(--ud-text)] whitespace-pre-wrap">
                      {q.text}
                    </p>
                    {q.issue && (
                      <p className="text-xs text-[var(--ud-gold-text)]">
                        Note: {q.issue}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => void solveSingleDetected(idx)}
                    disabled={q.solving || solvingAll}
                    className="ud-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {q.solving ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        <span>Solving...</span>
                      </>
                    ) : q.solution ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-[var(--ud-olive)]" aria-hidden="true" />
                        <span>Re-solve</span>
                      </>
                    ) : (
                      <span>Solve Question</span>
                    )}
                  </button>
                </div>

                {q.error && (
                  <p role="alert" className="text-xs text-[var(--ud-danger)]">
                    {q.error}
                  </p>
                )}

                {q.solution && (
                  <div className="pt-4 border-t border-[var(--ud-border)]">
                    <SafeMarkdown content={q.solution} />
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Single Solution Streaming Output */}
      {(loading || output) && (
        <section className="ud-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--ud-border)]">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ud-text)]">
              {loading && <Loader2 className="w-4 h-4 animate-spin text-[var(--ud-olive)]" aria-hidden="true" />}
              <span>{loading ? 'Teaching step by step...' : 'Explanation'}</span>
            </div>

            {!loading && output && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const contextText = (prompt.trim() || attachment?.name || output.replace(/[#*`]/g, '')).slice(0, 600);
                    onHandoff({
                      target: 'tutor',
                      prompt: `Help me understand this question further:\n\n${contextText}`,
                      topic: (prompt.trim() || attachment?.name || 'Solved Question').slice(0, 50),
                    });
                  }}
                  className="ud-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ask AI Tutor</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const conceptText = (prompt.trim() || attachment?.name || output.replace(/[#*`]/g, '')).slice(0, 140);
                    onHandoff({
                      target: 'visual',
                      prompt: conceptText,
                      autoRun: true,
                    });
                  }}
                  className="ud-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
                >
                  <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Visualize Concept</span>
                </button>
              </div>
            )}
          </div>

          {output ? (
            <SafeMarkdown content={output} />
          ) : (
            <div className="space-y-3 py-2" aria-busy="true">
              <div className="h-4 w-2/5 rounded bg-[var(--ud-surface-muted)] animate-pulse" />
              <div className="h-3.5 w-full rounded bg-[var(--ud-surface-muted)] animate-pulse" />
              <div className="h-3.5 w-5/6 rounded bg-[var(--ud-surface-muted)] animate-pulse" />
            </div>
          )}
        </section>
      )}

      {/* Recent Solver History */}
      {!output && detectedQuestions.length === 0 && solverHistory.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-[var(--ud-text)]">
            Recent Solutions
          </h2>
          <div className="ud-card divide-y divide-[var(--ud-border)] overflow-hidden">
            {solverHistory.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPrompt(item.prompt || item.title);
                  setOutput(item.response || '');
                  if (item.mode) setMode(item.mode);
                  setError(null);
                }}
                className="w-full text-left px-5 py-3.5 hover:bg-[var(--ud-surface-muted)] transition-colors flex items-center justify-between gap-4 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--ud-text)] truncate">
                    {item.title}
                  </p>
                  <p className="text-xs text-[var(--ud-text-muted)] truncate mt-0.5">
                    {item.preview}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-[var(--ud-olive)] shrink-0" aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
