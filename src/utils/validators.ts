import type {
  DetectedQuestion,
  DiagramEdge,
  DiagramNode,
  DiagramSpec,
  DiagramType,
  QuizQuestion,
} from '../types/udamo';

const MAX_STRING_LEN = 2000;

function cleanString(value: unknown, fallback = '', maxLen = MAX_STRING_LEN): string {
  if (typeof value !== 'string') return fallback;
  return value.replace(/\0/g, '').trim().slice(0, maxLen);
}

function makeUniqueId(candidate: string, fallback: string, seen: Set<string>, maxLen: number): string {
  const base = (candidate || fallback).slice(0, maxLen);
  if (!seen.has(base)) return base;
  let counter = 2;
  while (counter < 1000) {
    const suffix = `-${counter}`;
    const next = `${base.slice(0, Math.max(1, maxLen - suffix.length))}${suffix}`;
    if (!seen.has(next)) return next;
    counter += 1;
  }
  return `${fallback}-${Date.now()}`.slice(0, maxLen);
}

function alignCorrectAnswerToOptions(correctAnswer: string, options: string[]): string {
  if (options.length === 0) return correctAnswer;
  if (options.includes(correctAnswer)) return correctAnswer;
  const lower = correctAnswer.trim().toLowerCase();
  const caseMatch = options.find((opt) => opt.trim().toLowerCase() === lower);
  if (caseMatch) return caseMatch;
  // Support single-letter answers like "A" / "B)"
  const letterMatch = lower.match(/^([a-f])[).:\s]*$/);
  if (letterMatch) {
    const idx = letterMatch[1].charCodeAt(0) - 97;
    if (idx >= 0 && idx < options.length) return options[idx];
  }
  return correctAnswer || options[0];
}

/**
 * Extracts a JSON object or array safely from model output, handling optional
 * markdown code fences without using eval.
 */
export function parseSafeJson(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('The AI returned an empty response. Please try again.');
  }

  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1].trim());
    }
    const firstObj = trimmed.indexOf('{');
    const lastObj = trimmed.lastIndexOf('}');
    if (firstObj !== -1 && lastObj > firstObj) {
      return JSON.parse(trimmed.slice(firstObj, lastObj + 1));
    }
    throw new Error('The AI returned malformed JSON. Please retry.');
  }
}

export interface ValidatedQuizPayload {
  title: string;
  questions: QuizQuestion[];
}

export function validateQuizPayload(raw: unknown): ValidatedQuizPayload {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Quiz response was not an object.');
  }

  const obj = raw as Record<string, unknown>;
  const rawQuestions = Array.isArray(obj.questions) ? obj.questions : [];
  if (rawQuestions.length === 0) {
    throw new Error('No valid quiz questions were generated. Please retry.');
  }

  const allowedTypes = new Set(['mcq', 'true_false', 'fill_blank', 'short_answer']);
  const questions: QuizQuestion[] = [];
  const questionIds = new Set<string>();

  rawQuestions.forEach((item, index) => {
    if (!item || typeof item !== 'object') return;
    const q = item as Record<string, unknown>;
    const rawType = cleanString(q.type, 'mcq', 32).toLowerCase();
    const type = (allowedTypes.has(rawType) ? rawType : 'mcq') as QuizQuestion['type'];
    const prompt = cleanString(q.prompt, '', 1000);
    let correctAnswer = cleanString(q.correctAnswer, '', 600);
    const explanation = cleanString(
      q.explanation,
      'Review the underlying concept to understand why this answer is correct.',
      1500
    );
    const topic = cleanString(q.topic, 'General Concept', 120);

    if (!prompt || !correctAnswer) return;

    let options: string[] | undefined;
    if (type === 'mcq') {
      const candidate = Array.isArray(q.options)
        ? q.options.map((opt) => cleanString(opt, '', 300)).filter(Boolean)
        : [];
      if (candidate.length < 2) return;
      options = candidate.slice(0, 6);
      correctAnswer = alignCorrectAnswerToOptions(correctAnswer, options);
    } else if (type === 'true_false') {
      options = ['True', 'False'];
      correctAnswer = correctAnswer.toLowerCase().startsWith('f') ? 'False' : 'True';
    }

    let whyOthersWrong: Record<string, string> | undefined;
    if (q.whyOthersWrong && typeof q.whyOthersWrong === 'object' && !Array.isArray(q.whyOthersWrong)) {
      const entries: Record<string, string> = {};
      for (const [k, v] of Object.entries(q.whyOthersWrong as Record<string, unknown>)) {
        const cleanedK = cleanString(k, '', 200);
        const cleanedV = cleanString(v, '', 500);
        if (cleanedK && cleanedV) {
          entries[cleanedK] = cleanedV;
        }
      }
      if (Object.keys(entries).length > 0) {
        whyOthersWrong = entries;
      }
    }

    const rawId = cleanString(q.id, `q-${index + 1}`, 64).replace(/[^a-zA-Z0-9_-]/g, '');
    const id = makeUniqueId(rawId, `q-${index + 1}`, questionIds, 64);
    questionIds.add(id);

    questions.push({
      id,
      type,
      topic,
      prompt,
      options,
      correctAnswer,
      explanation,
      whyOthersWrong,
    });
  });

  if (questions.length === 0) {
    throw new Error('Generated quiz questions failed validation. Please try again.');
  }

  return {
    title: cleanString(obj.title, 'Practice Quiz', 140),
    questions,
  };
}

export function validateDiagramSpec(
  raw: unknown,
  requestedType: DiagramType,
  conceptFallback: string
): DiagramSpec {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Diagram response was not a valid object.');
  }

  const obj = raw as Record<string, unknown>;
  const allowedTypes = new Set<DiagramType>(['flowchart', 'mindmap', 'timeline', 'algorithm']);
  const rawType = cleanString(obj.type, requestedType, 32).toLowerCase() as DiagramType;
  const type: DiagramType = allowedTypes.has(rawType) ? rawType : requestedType;

  const rawNodes = Array.isArray(obj.nodes) ? obj.nodes : [];
  if (rawNodes.length < 2) {
    throw new Error('Diagram must include at least two connected nodes.');
  }

  const allowedKinds = new Set(['start', 'step', 'decision', 'concept', 'outcome']);
  const nodes: DiagramNode[] = [];
  const nodeIds = new Set<string>();

  rawNodes.slice(0, 24).forEach((item, index) => {
    if (!item || typeof item !== 'object') return;
    const n = item as Record<string, unknown>;
    const rawId = cleanString(n.id, `node-${index + 1}`, 48).replace(/[^a-zA-Z0-9_-]/g, '');
    const id = makeUniqueId(rawId, `node-${index + 1}`, nodeIds, 48);
    const label = cleanString(n.label, `Step ${index + 1}`, 90);
    if (!label) return;

    const rawKind = cleanString(n.kind, index === 0 ? 'start' : 'step', 24).toLowerCase();
    const kind = (allowedKinds.has(rawKind) ? rawKind : 'step') as DiagramNode['kind'];
    const parentId = cleanString(n.parentId, '', 48).replace(/[^a-zA-Z0-9_-]/g, '') || undefined;
    const order = typeof n.order === 'number' && Number.isFinite(n.order) ? n.order : index + 1;

    nodeIds.add(id);
    nodes.push({
      id,
      label,
      detail: cleanString(n.detail, 'Core step in this concept.', 600),
      why: cleanString(n.why, 'Supports understanding of how the concept progresses.', 600),
      kind,
      parentId,
      order,
    });
  });

  if (nodes.length < 2) {
    throw new Error('Diagram nodes failed validation. Please retry.');
  }

  const rawEdges = Array.isArray(obj.edges) ? obj.edges : [];
  const edges: DiagramEdge[] = [];
  const seenEdges = new Set<string>();

  for (const item of rawEdges) {
    if (!item || typeof item !== 'object') continue;
    const e = item as Record<string, unknown>;
    const from = cleanString(e.from, '', 48).replace(/[^a-zA-Z0-9_-]/g, '');
    const to = cleanString(e.to, '', 48).replace(/[^a-zA-Z0-9_-]/g, '');
    if (!from || !to || from === to || !nodeIds.has(from) || !nodeIds.has(to)) continue;
    const edgeKey = `${from}->${to}`;
    if (seenEdges.has(edgeKey)) continue;
    seenEdges.add(edgeKey);
    edges.push({
      from,
      to,
      label: cleanString(e.label, '', 48) || undefined,
    });
  }

  // Ensure sequential fallback links if edges are omitted
  if (edges.length === 0) {
    if (type === 'mindmap') {
      const root = nodes[0];
      for (let i = 1; i < nodes.length; i++) {
        edges.push({ from: root.id, to: nodes[i].id });
      }
    } else {
      for (let i = 0; i < nodes.length - 1; i++) {
        edges.push({ from: nodes[i].id, to: nodes[i + 1].id });
      }
    }
  }

  return {
    id: `diag-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: cleanString(obj.title, conceptFallback || 'Concept Map', 120),
    concept: conceptFallback,
    type,
    summary: cleanString(obj.summary, '', 600),
    nodes: nodes.sort((a, b) => a.order - b.order),
    edges,
    createdAt: new Date().toISOString(),
  };
}

export interface ValidatedPaperExtraction {
  questions: DetectedQuestion[];
  unreadableNotes: string[];
}

export function validatePaperExtraction(raw: unknown): ValidatedPaperExtraction {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Could not parse detected questions from the paper.');
  }
  const obj = raw as Record<string, unknown>;
  const rawQuestions = Array.isArray(obj.questions) ? obj.questions : [];
  const allowedCategories = new Set(['numerical', 'code', 'mcq', 'conceptual', 'other']);
  const allowedStatuses = new Set(['readable', 'partial', 'unreadable']);

  const questions: DetectedQuestion[] = [];
  rawQuestions.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const q = item as Record<string, unknown>;
    const text = cleanString(q.text, '', 3500);
    if (!text) return;
    const rawCat = cleanString(q.category, 'conceptual', 24).toLowerCase();
    const rawStatus = cleanString(q.status, 'readable', 24).toLowerCase();
    questions.push({
      number: cleanString(q.number, `${idx + 1}`, 24) || `${idx + 1}`,
      text,
      category: (allowedCategories.has(rawCat) ? rawCat : 'other') as DetectedQuestion['category'],
      status: (allowedStatuses.has(rawStatus) ? rawStatus : 'readable') as DetectedQuestion['status'],
      issue: cleanString(q.issue, '', 400) || undefined,
    });
  });

  const unreadableNotes = Array.isArray(obj.unreadableNotes)
    ? obj.unreadableNotes.map((n) => cleanString(n, '', 400)).filter(Boolean)
    : [];

  return { questions, unreadableNotes };
}

export function validateConceptDigest(raw: unknown): {
  summary: string;
  keyConcepts: Array<{ title: string; detail: string }>;
} {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Could not extract concepts from this chunk.');
  }
  const obj = raw as Record<string, unknown>;
  const summary = cleanString(obj.summary, '', 1200);
  const rawConcepts = Array.isArray(obj.keyConcepts) ? obj.keyConcepts : [];
  const keyConcepts = rawConcepts
    .slice(0, 12)
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const c = item as Record<string, unknown>;
      const title = cleanString(c.title, '', 120);
      const detail = cleanString(c.detail, '', 500);
      if (!title || !detail) return null;
      return { title, detail };
    })
    .filter((item): item is { title: string; detail: string } => item !== null);

  return { summary, keyConcepts };
}

export function validateLessonModule(
  raw: unknown,
  meta: {
    sourceKind: 'youtube' | 'document' | 'topic';
    sourceLabel: string;
    sourceUrl?: string;
    chunkCount: number;
    totalCharsProcessed: number;
  }
): import('../types/udamo').LessonModule {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Lesson response was not a valid object.');
  }

  const obj = raw as Record<string, unknown>;
  const rawConcepts = Array.isArray(obj.concepts) ? obj.concepts : [];
  if (rawConcepts.length === 0) {
    throw new Error('No teaching concepts were generated. Please try again.');
  }

  const idSet = new Set<string>();
  const concepts: import('../types/udamo').LessonConcept[] = [];

  rawConcepts.slice(0, 8).forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const c = item as Record<string, unknown>;
    const rawId = cleanString(c.id, `c-${idx + 1}`, 40).replace(/[^a-zA-Z0-9_-]/g, '');
    const id = makeUniqueId(rawId, `c-${idx + 1}`, idSet, 40);
    const title = cleanString(c.title, '', 120);
    if (!title) return;
    idSet.add(id);

    const rawCheck = (c.checkQuestion && typeof c.checkQuestion === 'object'
      ? c.checkQuestion
      : {}) as Record<string, unknown>;

    const rawOptions = Array.isArray(rawCheck.options)
      ? rawCheck.options.map((o) => cleanString(o, '', 260)).filter(Boolean).slice(0, 4)
      : [];

    const rawCorrect = cleanString(rawCheck.correctAnswer, rawOptions[0] ?? '', 260);
    const options =
      rawOptions.length >= 2
        ? rawOptions
        : [
            rawCorrect || 'Review the core idea above',
            'None of the statements apply',
          ];
    const correctAnswer = alignCorrectAnswerToOptions(rawCorrect, options);

    let whyOthersWrong: Record<string, string> | undefined;
    if (
      rawCheck.whyOthersWrong &&
      typeof rawCheck.whyOthersWrong === 'object' &&
      !Array.isArray(rawCheck.whyOthersWrong)
    ) {
      const entries: Record<string, string> = {};
      for (const [k, v] of Object.entries(rawCheck.whyOthersWrong as Record<string, unknown>)) {
        const ck = cleanString(k, '', 200);
        const cv = cleanString(v, '', 400);
        if (ck && cv) entries[ck] = cv;
      }
      if (Object.keys(entries).length > 0) {
        whyOthersWrong = entries;
      }
    }

    const rawPrereqs = Array.isArray(c.prerequisiteIds)
      ? c.prerequisiteIds
          .map((p) => cleanString(p, '', 40).replace(/[^a-zA-Z0-9_-]/g, ''))
          .filter(Boolean)
      : [];

    concepts.push({
      id,
      order: typeof c.order === 'number' && Number.isFinite(c.order) ? c.order : idx + 1,
      title,
      prerequisiteIds: rawPrereqs,
      summary: cleanString(c.summary, 'Core concept explanation.', 1400),
      whyItWorks: cleanString(c.whyItWorks, 'Understand the intuition behind this principle.', 1400),
      example: cleanString(c.example, '', 1400),
      misconception: cleanString(c.misconception, '', 700),
      diagramHint: cleanString(c.diagramHint, '', 120) || undefined,
      checkQuestion: {
        prompt: cleanString(rawCheck.prompt, `Which statement best describes ${title}?`, 500),
        options,
        correctAnswer,
        explanation: cleanString(
          rawCheck.explanation,
          'Re-read the "Why it works" section to connect the reasoning.',
          900
        ),
        whyOthersWrong,
      },
      mastered: false,
    });
  });

  if (concepts.length === 0) {
    throw new Error('Generated lesson concepts failed validation. Please retry.');
  }

  // Strip dangling prerequisite IDs
  const validIds = new Set(concepts.map((c) => c.id));
  concepts.forEach((c) => {
    c.prerequisiteIds = c.prerequisiteIds.filter((pid) => pid !== c.id && validIds.has(pid));
  });

  const sorted = concepts.sort((a, b) => a.order - b.order);
  const rawMinutes = Number(obj.estimatedMinutes);
  const estimatedMinutes = Number.isFinite(rawMinutes)
    ? Math.max(2, Math.min(90, Math.round(rawMinutes)))
    : Math.max(4, sorted.length * 3);

  const nowIso = new Date().toISOString();
  return {
    id: `lesson-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: cleanString(obj.title, meta.sourceLabel || 'Structured Lesson', 160),
    sourceKind: meta.sourceKind,
    sourceLabel: cleanString(meta.sourceLabel, 'Study Material', 200),
    sourceUrl: meta.sourceUrl ? cleanString(meta.sourceUrl, '', 500) : undefined,
    overview: cleanString(obj.overview, 'Step-by-step interactive learning module.', 900),
    estimatedMinutes,
    chunkCount: Math.max(1, meta.chunkCount),
    totalCharsProcessed: Math.max(0, meta.totalCharsProcessed),
    concepts: sorted,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}
