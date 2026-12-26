import {
  GitBranch,
  Loader2,
  Plus,
  Send,
  Square,
  Trash2,
} from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { ErrorBanner } from '../components/ErrorBanner';
import { SafeMarkdown } from '../components/SafeMarkdown';
import { streamTutorReply, UdamoApiError } from '../services/aiService';
import type {
  ApiErrorInfo,
  ExplanationLevel,
  PendingHandoff,
  StudySession,
  TutorMessage,
  TutorQuickAction,
  TutorThread,
} from '../types/udamo';

interface AiTutorPageProps {
  explanationLevel: ExplanationLevel;
  threads: TutorThread[];
  onSaveThreads: (threads: TutorThread[]) => void;
  onSaveSession: (session: StudySession) => void;
  pendingHandoff: PendingHandoff | null;
  onConsumeHandoff: () => void;
  onHandoff: (handoff: PendingHandoff) => void;
}

const QUICK_ACTIONS: Array<{
  id: TutorQuickAction;
  label: string;
  userText: string;
}> = [
  {
    id: 'explain_differently',
    label: 'Explain differently',
    userText: 'Explain that from a completely different angle without repeating yourself.',
  },
  {
    id: 'another_example',
    label: 'Another example',
    userText: 'Give me another fresh worked example and explain why each step works.',
  },
  {
    id: 'simplify',
    label: 'Simplify',
    userText: 'Simplify this into the core intuition using an everyday analogy.',
  },
  {
    id: 'explain_with_diagram',
    label: 'Explain with a diagram',
    userText: 'Explain this with a clear diagram flow showing how the parts connect.',
  },
  {
    id: 'test_understanding',
    label: 'Test my understanding',
    userText: 'Ask me one focused question to check if I truly understand this.',
  },
];

function extractVisualSuggestion(text: string): string | undefined {
  const match = text.match(/Visualize:\s*(.+)$/im);
  return match?.[1]?.trim().slice(0, 80) || undefined;
}

export function AiTutorPage({
  explanationLevel,
  threads,
  onSaveThreads,
  onSaveSession,
  pendingHandoff,
  onConsumeHandoff,
  onHandoff,
}: AiTutorPageProps) {
  const [activeThreadId, setActiveThreadId] = useState<string | null>(
    threads[0]?.id ?? null
  );
  const [input, setInput] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiErrorInfo | null>(null);
  const [lastRetryPayload, setLastRetryPayload] = useState<{
    text: string;
    action?: TutorQuickAction;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const activeThread = threads.find((t) => t.id === activeThreadId) ?? null;

  useEffect(() => {
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [activeThread?.messages.length, streamingText]);

  const sendMessage = useCallback(
    async (
      text: string,
      action?: TutorQuickAction,
      forceNewThread?: boolean,
      isRetry?: boolean
    ) => {
      const cleaned = text.trim();
      if (!cleaned || loading) return;

      setError(null);
      setInput('');
      setLastRetryPayload({ text: cleaned, action });

      const now = new Date().toISOString();
      const userMessage: TutorMessage = {
        id: `m-u-${Date.now()}`,
        role: 'user',
        content: cleaned,
        createdAt: now,
        action,
      };

      let targetThread: TutorThread;
      let nextThreads: TutorThread[];

      if (!activeThread || forceNewThread) {
        targetThread = {
          id: `thread-${Date.now()}`,
          title: cleaned.slice(0, 56),
          topic: cleaned.slice(0, 48),
          messages: [userMessage],
          createdAt: now,
          updatedAt: now,
        };
        nextThreads = [targetThread, ...threads];
      } else {
        const lastMsg = activeThread.messages[activeThread.messages.length - 1];
        const reuseTrailing = Boolean(
          isRetry && lastMsg && lastMsg.role === 'user' && lastMsg.content === cleaned
        );
        targetThread = {
          ...activeThread,
          messages: reuseTrailing
            ? activeThread.messages
            : [...activeThread.messages, userMessage],
          updatedAt: now,
        };
        nextThreads = threads.map((t) => (t.id === targetThread.id ? targetThread : t));
      }

      setActiveThreadId(targetThread.id);
      onSaveThreads(nextThreads);
      setStreamingText('');
      setLoading(true);

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const reply = await streamTutorReply({
          messages: targetThread.messages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          level: explanationLevel,
          action,
          signal: controller.signal,
          onUpdate: (partial) => setStreamingText(partial),
        });

        const assistantMsg: TutorMessage = {
          id: `m-a-${Date.now()}`,
          role: 'assistant',
          content: reply,
          createdAt: new Date().toISOString(),
          action,
          suggestedVisualConcept: extractVisualSuggestion(reply) || (action === 'explain_with_diagram' ? targetThread.topic : undefined),
        };

        const finalizedThread: TutorThread = {
          ...targetThread,
          messages: [...targetThread.messages, assistantMsg],
          updatedAt: assistantMsg.createdAt,
        };

        onSaveThreads(
          nextThreads.map((t) => (t.id === finalizedThread.id ? finalizedThread : t))
        );

        onSaveSession({
          id: `sess-tutor-${finalizedThread.id}`,
          kind: 'tutor',
          title: finalizedThread.title,
          topic: finalizedThread.topic,
          preview: reply.replace(/[#*`]/g, '').slice(0, 120),
          createdAt: finalizedThread.createdAt,
          updatedAt: finalizedThread.updatedAt,
          refId: finalizedThread.id,
        });
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        if (err instanceof UdamoApiError) {
          setError(err.info);
        } else {
          setError({
            code: 'TUTOR_ERROR',
            message: err instanceof Error ? err.message : 'Unable to reach AI Tutor.',
          });
        }
      } finally {
        setLoading(false);
        setStreamingText('');
      }
    },
    [activeThread, explanationLevel, loading, onSaveSession, onSaveThreads, threads]
  );

  // Consume handoffs from other pages
  useEffect(() => {
    if (!pendingHandoff || pendingHandoff.target !== 'tutor') return;
    onConsumeHandoff();

    if (pendingHandoff.sessionId) {
      const match = threads.find((t) => t.id === pendingHandoff.sessionId);
      if (match) {
        setActiveThreadId(match.id);
        return;
      }
    }

    if (pendingHandoff.prompt) {
      void sendMessage(pendingHandoff.prompt, undefined, true);
    }
  }, [onConsumeHandoff, pendingHandoff, sendMessage, threads]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void sendMessage(input);
  };

  const handleNewChat = () => {
    abortRef.current?.abort();
    setLoading(false);
    setStreamingText('');
    setActiveThreadId(null);
    setError(null);
  };

  const handleDeleteThread = (id: string) => {
    const remaining = threads.filter((t) => t.id !== id);
    onSaveThreads(remaining);
    if (activeThreadId === id) {
      setActiveThreadId(remaining[0]?.id ?? null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[var(--ud-text)]">
            AI Tutor
          </h1>
          <p className="text-sm text-[var(--ud-text-muted)]">
            Context-aware conversation that never repeats the same explanation.
          </p>
        </div>
        <button
          type="button"
          onClick={handleNewChat}
          className="ud-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>New Conversation</span>
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Saved Threads List */}
        <aside className="lg:col-span-3 space-y-2">
          <p className="text-xs font-semibold text-[var(--ud-text-muted)] px-1">
            Conversations ({threads.length})
          </p>
          {threads.length === 0 ? (
            <div className="ud-card p-4 text-xs leading-relaxed text-[var(--ud-text-muted)]">
              Your saved tutor chats will appear here.
            </div>
          ) : (
            <div className="ud-card divide-y divide-[var(--ud-border)] overflow-hidden max-h-[480px] overflow-y-auto ud-scrollbar">
              {threads.map((thread) => {
                const isSelected = thread.id === activeThreadId;
                return (
                  <div
                    key={thread.id}
                    className={`flex items-center gap-1 px-3 py-2.5 ${
                      isSelected ? 'bg-[var(--ud-highlight)]' : 'hover:bg-[var(--ud-surface-muted)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveThreadId(thread.id)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <p
                        className={`text-xs font-semibold truncate ${
                          isSelected ? 'text-[var(--ud-highlight-fg)]' : 'text-[var(--ud-text)]'
                        }`}
                      >
                        {thread.title}
                      </p>
                      <p className="text-[11px] text-[var(--ud-text-muted)] tabular-nums">
                        {thread.messages.length} msgs
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteThread(thread.id)}
                      aria-label={`Delete conversation ${thread.title}`}
                      className="ud-btn-ghost p-1.5 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </aside>

        {/* Active Chat Panel */}
        <section className="lg:col-span-9 ud-card flex flex-col min-h-[540px] max-h-[72vh] overflow-hidden">
          <div className="flex-1 overflow-y-auto p-5 space-y-5 ud-scrollbar">
            {(!activeThread || activeThread.messages.length === 0) && !loading ? (
              <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center space-y-4 px-4">
                <p className="text-base font-semibold text-[var(--ud-text)]">
                  Start a learning conversation
                </p>
                <p className="text-sm text-[var(--ud-text-muted)] max-w-md leading-relaxed">
                  Tell me what concept feels fuzzy, or pick a prompt below to begin. Use the quick actions to switch angles anytime.
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-2 max-w-xl">
                  {[
                    'Why does recursion need a base case?',
                    'Explain cellular respiration step by step',
                    'How does compound interest really grow?',
                  ].map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => void sendMessage(starter)}
                      className="ud-btn-secondary px-3.5 py-2 text-xs cursor-pointer"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {activeThread?.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-[var(--ud-radius)] px-4 py-3 ${
                        msg.role === 'user'
                          ? 'bg-[var(--ud-primary)] text-[var(--ud-primary-fg)]'
                          : 'bg-[var(--ud-surface-muted)] text-[var(--ud-text)] border border-[var(--ud-border)]'
                      }`}
                    >
                      {msg.role === 'user' ? (
                        <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                      ) : (
                        <div className="space-y-3">
                          <SafeMarkdown content={msg.content} />
                          {msg.suggestedVisualConcept && (
                            <button
                              type="button"
                              onClick={() =>
                                onHandoff({
                                  target: 'visual',
                                  prompt: msg.suggestedVisualConcept,
                                  autoRun: true,
                                })
                              }
                              className="ud-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
                            >
                              <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Open in Visual Studio</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {loading && (
                  <div className="flex justify-start">
                    <div className="max-w-[88%] rounded-[var(--ud-radius)] px-4 py-3 bg-[var(--ud-surface-muted)] border border-[var(--ud-border)] text-[var(--ud-text)]">
                      {streamingText ? (
                        <SafeMarkdown content={streamingText} />
                      ) : (
                        <div className="flex items-center gap-2 text-xs text-[var(--ud-text-muted)]">
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          <span>Thinking of the clearest way to explain this...</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
            <div ref={bottomRef} />
          </div>

          {error && (
            <div className="px-5 pb-3">
              <ErrorBanner
                error={error}
                onRetry={
                  lastRetryPayload
                    ? () =>
                        void sendMessage(
                          lastRetryPayload.text,
                          lastRetryPayload.action,
                          false,
                          true
                        )
                    : undefined
                }
                onDismiss={() => setError(null)}
              />
            </div>
          )}

          {/* Quick Actions + Composer */}
          <div className="border-t border-[var(--ud-border)] bg-[var(--ud-surface)] p-4 space-y-3">
            {activeThread && activeThread.messages.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {QUICK_ACTIONS.map((qa) => (
                  <button
                    key={qa.id}
                    type="button"
                    disabled={loading}
                    onClick={() => void sendMessage(qa.userText, qa.id)}
                    className="ud-btn-secondary px-3 py-1.5 text-xs whitespace-nowrap cursor-pointer"
                  >
                    {qa.label}
                  </button>
                ))}
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex items-end gap-2">
              <label htmlFor="tutor-input" className="sr-only">
                Message AI Tutor
              </label>
              <textarea
                id="tutor-input"
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage(input);
                  }
                }}
                placeholder="Ask a question or explain your reasoning..."
                className="ud-input flex-1 px-3.5 py-2.5 text-sm leading-relaxed resize-none"
              />
              {loading ? (
                <button
                  type="button"
                  onClick={() => {
                    abortRef.current?.abort();
                    setLoading(false);
                    setStreamingText('');
                  }}
                  aria-label="Stop response"
                  className="ud-btn-secondary h-11 px-4 inline-flex items-center gap-1.5 text-xs whitespace-nowrap cursor-pointer shrink-0"
                >
                  <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  aria-label="Send message"
                  className="ud-btn-primary h-11 px-4 inline-flex items-center gap-1.5 text-sm whitespace-nowrap cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              )}
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
