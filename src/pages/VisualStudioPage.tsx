import {
  ArrowRight,
  GitBranch,
  Loader2,
  MessageSquare,
  Trash2,
} from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { DiagramRenderer } from '../components/DiagramRenderer';
import { ErrorBanner } from '../components/ErrorBanner';
import { generateDiagram, UdamoApiError } from '../services/aiService';
import type {
  ApiErrorInfo,
  DiagramNode,
  DiagramSpec,
  DiagramType,
  ExplanationLevel,
  PendingHandoff,
  StudySession,
} from '../types/udamo';

interface VisualStudioPageProps {
  explanationLevel: ExplanationLevel;
  diagrams: DiagramSpec[];
  onSaveDiagrams: (diagrams: DiagramSpec[]) => void;
  onSaveSession: (session: StudySession) => void;
  pendingHandoff: PendingHandoff | null;
  onConsumeHandoff: () => void;
  onHandoff: (handoff: PendingHandoff) => void;
}

const DIAGRAM_TYPES: Array<{ id: DiagramType; label: string; hint: string }> = [
  { id: 'flowchart', label: 'Flowchart', hint: 'Processes & decisions' },
  { id: 'mindmap', label: 'Mind Map', hint: 'Central idea & branches' },
  { id: 'timeline', label: 'Timeline', hint: 'Ordered phases & history' },
  { id: 'algorithm', label: 'Algorithm Steps', hint: 'Input to output trace' },
];

export function VisualStudioPage({
  explanationLevel,
  diagrams,
  onSaveDiagrams,
  onSaveSession,
  pendingHandoff,
  onConsumeHandoff,
  onHandoff,
}: VisualStudioPageProps) {
  const [concept, setConcept] = useState('');
  const [diagramType, setDiagramType] = useState<DiagramType>('flowchart');
  const [activeDiagram, setActiveDiagram] = useState<DiagramSpec | null>(
    diagrams[0] ?? null
  );
  const [selectedNode, setSelectedNode] = useState<DiagramNode | null>(
    diagrams[0]?.nodes[0] ?? null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiErrorInfo | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (diagrams.length === 0) {
      if (activeDiagram !== null) {
        setActiveDiagram(null);
        setSelectedNode(null);
      }
      return;
    }
    if (!activeDiagram || !diagrams.some((d) => d.id === activeDiagram.id)) {
      setActiveDiagram(diagrams[0]);
      setSelectedNode(diagrams[0].nodes[0] ?? null);
    }
  }, [activeDiagram, diagrams]);

  const runGenerate = useCallback(
    async (overrideConcept?: string, overrideType?: DiagramType) => {
      const targetConcept = (overrideConcept ?? concept).trim();
      const targetType = overrideType ?? diagramType;

      if (!targetConcept) {
        setValidationError('Enter a concept to map visually.');
        return;
      }

      setValidationError(null);
      setError(null);
      setLoading(true);

      try {
        const spec = await generateDiagram({
          concept: targetConcept,
          type: targetType,
          level: explanationLevel,
        });
        setActiveDiagram(spec);
        setSelectedNode(spec.nodes[0] ?? null);
        const next = [spec, ...diagrams].slice(0, 30);
        onSaveDiagrams(next);
        onSaveSession({
          id: `sess-${spec.id}`,
          kind: 'visual',
          title: spec.title,
          topic: spec.concept,
          preview: `${spec.type} · ${spec.nodes.length} nodes`,
          createdAt: spec.createdAt,
          updatedAt: spec.createdAt,
          refId: spec.id,
        });
      } catch (err) {
        if (err instanceof UdamoApiError) {
          setError(err.info);
        } else {
          setError({
            code: 'VISUAL_ERROR',
            message: err instanceof Error ? err.message : 'Unable to generate diagram.',
          });
        }
      } finally {
        setLoading(false);
      }
    },
    [concept, diagramType, diagrams, explanationLevel, onSaveDiagrams, onSaveSession]
  );

  useEffect(() => {
    if (!pendingHandoff || pendingHandoff.target !== 'visual') return;
    onConsumeHandoff();

    if (pendingHandoff.sessionId) {
      const found = diagrams.find((d) => d.id === pendingHandoff.sessionId);
      if (found) {
        setActiveDiagram(found);
        setSelectedNode(found.nodes[0] ?? null);
        setConcept(found.concept);
        setDiagramType(found.type);
        return;
      }
    }

    if (pendingHandoff.prompt) {
      const nextConcept = pendingHandoff.prompt;
      const nextType = pendingHandoff.diagramType ?? 'flowchart';
      setConcept(nextConcept);
      setDiagramType(nextType);
      if (pendingHandoff.autoRun) {
        void runGenerate(nextConcept, nextType);
      }
    }
  }, [diagrams, onConsumeHandoff, pendingHandoff, runGenerate]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void runGenerate();
  };

  const handleDeleteDiagram = (id: string) => {
    const remaining = diagrams.filter((d) => d.id !== id);
    onSaveDiagrams(remaining);
    if (activeDiagram?.id === id) {
      setActiveDiagram(remaining[0] ?? null);
      setSelectedNode(remaining[0]?.nodes[0] ?? null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[var(--ud-text)]">
          Visual Studio
        </h1>
        <p className="text-sm text-[var(--ud-text-muted)]">
          Structured diagram specs rendered safely as crisp, interactive SVG maps.
        </p>
      </div>

      {/* Controls Card */}
      <form onSubmit={handleSubmit} className="ud-card p-5 space-y-4">
        <div className="grid sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-8 space-y-1.5">
            <label htmlFor="visual-concept" className="block text-sm font-semibold text-[var(--ud-text)]">
              Concept to visualize
            </label>
            <input
              id="visual-concept"
              type="text"
              value={concept}
              onChange={(e) => {
                setConcept(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="e.g., How TCP handshake works, Photosynthesis light cycle, Merge Sort"
              className="ud-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="sm:col-span-4">
            <button
              type="submit"
              disabled={loading}
              className="ud-btn-primary w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm whitespace-nowrap cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Mapping...</span>
                </>
              ) : (
                <>
                  <span>Generate Diagram</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </div>

        <div
          role="radiogroup"
          aria-label="Diagram type"
          className="grid grid-cols-2 lg:grid-cols-4 gap-2"
        >
          {DIAGRAM_TYPES.map((t) => {
            const active = diagramType === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setDiagramType(t.id)}
                className={`text-left px-3.5 py-2.5 rounded-[var(--ud-radius-sm)] border transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--ud-primary)] bg-[var(--ud-highlight)] text-[var(--ud-highlight-fg)]'
                    : 'border-[var(--ud-border)] bg-[var(--ud-surface)] text-[var(--ud-text)] hover:bg-[var(--ud-surface-muted)]'
                }`}
              >
                <p className="text-xs sm:text-sm font-semibold">{t.label}</p>
                <p className="text-[11px] opacity-80">{t.hint}</p>
              </button>
            );
          })}
        </div>

        {validationError && (
          <p role="alert" className="text-xs font-medium text-[var(--ud-danger)]">
            {validationError}
          </p>
        )}
      </form>

      {error && (
        <ErrorBanner
          error={error}
          onRetry={() => void runGenerate()}
          onDismiss={() => setError(null)}
        />
      )}

      {/* Stage & Node Inspector */}
      {loading && !activeDiagram ? (
        <div className="ud-card p-12 flex flex-col items-center justify-center gap-3 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-[var(--ud-olive)]" aria-hidden="true" />
          <p className="text-sm font-medium text-[var(--ud-text)]">
            Building structured diagram specification...
          </p>
        </div>
      ) : activeDiagram ? (
        <div className="space-y-5">
          <section className="ud-card p-6 space-y-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg sm:text-xl font-bold text-[var(--ud-text)]">
                  {activeDiagram.title}
                </h2>
                <span className="text-xs font-medium text-[var(--ud-text-muted)] capitalize">
                  {activeDiagram.type} · {activeDiagram.nodes.length} nodes
                </span>
              </div>
              {activeDiagram.summary && (
                <p className="text-sm leading-relaxed text-[var(--ud-text-muted)] max-w-3xl">
                  {activeDiagram.summary}
                </p>
              )}
            </div>

            <DiagramRenderer
              spec={activeDiagram}
              selectedNodeId={selectedNode?.id ?? null}
              onSelectNode={(node) => setSelectedNode(node)}
            />
          </section>

          <div className={`grid gap-5 items-start ${diagrams.length > 1 ? 'lg:grid-cols-12' : ''}`}>
            <div className={`ud-card p-5 space-y-4 ${diagrams.length > 1 ? 'lg:col-span-7' : ''}`}>
              <p className="text-xs font-semibold text-[var(--ud-olive)]">
                Node Explanation
              </p>
              {selectedNode ? (
                <div className="space-y-3">
                  <div>
                    <p className="text-xs text-[var(--ud-text-muted)] capitalize">
                      {selectedNode.kind} · Step {selectedNode.order}
                    </p>
                    <h3 className="text-base font-bold text-[var(--ud-text)] mt-0.5">
                      {selectedNode.label}
                    </h3>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-[var(--ud-text)]">
                        What happens here
                      </p>
                      <p className="text-sm leading-relaxed text-[var(--ud-text-muted)]">
                        {selectedNode.detail}
                      </p>
                    </div>

                    <div className="rounded-[var(--ud-radius-sm)] bg-[var(--ud-highlight)] p-3.5 space-y-1">
                      <p className="text-xs font-semibold text-[var(--ud-highlight-fg)]">
                        Why it matters
                      </p>
                      <p className="text-xs sm:text-sm leading-relaxed text-[var(--ud-highlight-fg)]">
                        {selectedNode.why}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onHandoff({
                        target: 'tutor',
                        prompt: `In the context of "${activeDiagram.title}", explain "${selectedNode.label}" more deeply with an example.`,
                        topic: activeDiagram.title,
                      })
                    }
                    className="ud-btn-secondary inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Explore step with AI Tutor</span>
                  </button>
                </div>
              ) : (
                <p className="text-sm text-[var(--ud-text-muted)]">
                  Select a node on the diagram to inspect its reasoning.
                </p>
              )}
            </div>

            {diagrams.length > 1 && (
              <div className="lg:col-span-5 ud-card overflow-hidden">
                <p className="px-4 py-2.5 text-xs font-semibold text-[var(--ud-text-muted)] border-b border-[var(--ud-border)]">
                  Saved Diagrams ({diagrams.length})
                </p>
                <div className="divide-y divide-[var(--ud-border)] max-h-[260px] overflow-y-auto ud-scrollbar">
                  {diagrams.map((d) => (
                    <div
                      key={d.id}
                      className={`flex items-center gap-1 px-3 py-2.5 ${
                        activeDiagram.id === d.id
                          ? 'bg-[var(--ud-highlight)]'
                          : 'hover:bg-[var(--ud-surface-muted)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDiagram(d);
                          setSelectedNode(d.nodes[0] ?? null);
                        }}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <p className="text-xs font-semibold text-[var(--ud-text)] truncate">
                          {d.title}
                        </p>
                        <p className="text-[11px] text-[var(--ud-text-muted)] capitalize">
                          {d.type}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDiagram(d.id)}
                        aria-label={`Delete diagram ${d.title}`}
                        className="ud-btn-ghost p-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="ud-card p-10 text-center space-y-4">
          <GitBranch className="w-6 h-6 text-[var(--ud-olive)] mx-auto" aria-hidden="true" />
          <div className="space-y-1.5">
            <p className="text-base font-semibold text-[var(--ud-text)]">
              No diagrams yet
            </p>
            <p className="text-sm text-[var(--ud-text-muted)] max-w-md mx-auto">
              Enter any concept above and choose a layout. Every generated map is interactive, inspectable, and saved locally.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            {[
              { label: 'Water Cycle', type: 'flowchart' as DiagramType },
              { label: 'Object-Oriented Programming', type: 'mindmap' as DiagramType },
              { label: 'Binary Search', type: 'algorithm' as DiagramType },
            ].map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => {
                  setConcept(sample.label);
                  setDiagramType(sample.type);
                }}
                className="ud-btn-secondary px-3.5 py-1.5 text-xs cursor-pointer"
              >
                Try &ldquo;{sample.label}&rdquo;
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
