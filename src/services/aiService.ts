import type {
  AnswerMode,
  ApiErrorInfo,
  ConceptDigest,
  DetectedQuestion,
  DiagramSpec,
  DiagramType,
  ExplanationLevel,
  LessonModule,
  QuizDifficulty,
  QuizQuestion,
  QuizQuestionType,
  TutorQuickAction,
  UploadedAttachment,
  YouTubeMetadata,
} from '../types/udamo';
import { AI_CONFIG } from '../config/ai';
import { deduplicateQuestions, splitTextIntoBatches } from '../utils/batching';

export class UdamoApiError extends Error {
  info: ApiErrorInfo;

  constructor(info: ApiErrorInfo) {
    super(info.message);
    this.name = 'UdamoApiError';
    this.info = info;
  }
}

async function parseErrorResponse(response: Response): Promise<ApiErrorInfo> {
  try {
    const json = (await response.json()) as Partial<ApiErrorInfo>;
    if (json && typeof json.message === 'string') {
      return {
        code: typeof json.code === 'string' ? json.code : `HTTP_${response.status}`,
        message: json.message,
        setupRequired: Boolean(json.setupRequired),
      };
    }
  } catch {
    // ignore JSON parse failure
  }
  return {
    code: `HTTP_${response.status}`,
    message:
      response.status === 503
        ? 'Gemini API key is not configured yet. Open Settings > Secrets and add GEMINI_API_KEY.'
        : `Request failed with status ${response.status}. Please try again.`,
    setupRequired: response.status === 503 || response.status === 403,
  };
}

async function consumeSseStream(
  response: Response,
  onDelta: (chunk: string) => void
): Promise<string> {
  if (!response.body) {
    throw new UdamoApiError({
      code: 'EMPTY_STREAM',
      message: 'Streaming response body was unavailable. Please retry.',
    });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  let sawDone = false;

  const processEventBlock = (block: string) => {
    const lines = block.split('\n');
    let eventName = 'message';
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
    }

    const dataRaw = dataLines.join('\n').trim();
    if (!dataRaw) return;
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(dataRaw) as Record<string, unknown>;
    } catch {
      return;
    }

    if (eventName === 'delta' && typeof parsed.text === 'string') {
      fullText += parsed.text;
      onDelta(fullText);
    } else if (eventName === 'done') {
      sawDone = true;
    } else if (eventName === 'error') {
      throw new UdamoApiError({
        code: typeof parsed.code === 'string' ? parsed.code : 'STREAM_ERROR',
        message:
          typeof parsed.message === 'string'
            ? parsed.message
            : 'An error occurred while streaming the response.',
        setupRequired: Boolean(parsed.setupRequired),
      });
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';

    for (const part of parts) {
      processEventBlock(part);
    }
  }

  buffer += decoder.decode().replace(/\r\n/g, '\n');
  if (buffer.trim()) {
    processEventBlock(buffer);
  }

  if (!fullText.trim()) {
    throw new UdamoApiError({
      code: sawDone ? 'EMPTY_RESPONSE' : 'STREAM_INTERRUPTED',
      message: sawDone
        ? 'The model returned an empty response. Please try again.'
        : 'The connection ended before a response arrived. Please try again.',
    });
  }

  return fullText;
}

export async function checkApiHealth(): Promise<{
  ok: boolean;
  apiKeyConfigured: boolean;
  model: string;
}> {
  const res = await fetch('/api/health');
  if (!res.ok) {
    return { ok: false, apiKeyConfigured: false, model: '' };
  }
  return (await res.json()) as {
    ok: boolean;
    apiKeyConfigured: boolean;
    model: string;
  };
}

export async function streamQuestionSolution(params: {
  prompt: string;
  textContext?: string;
  attachment?: UploadedAttachment | null;
  mode: AnswerMode;
  level: ExplanationLevel;
  signal?: AbortSignal;
  onUpdate: (fullText: string) => void;
}): Promise<string> {
  const payload = {
    prompt: params.prompt,
    textContext: params.textContext || params.attachment?.textContent || '',
    mode: params.mode,
    level: params.level,
    attachment:
      params.attachment && params.attachment.kind !== 'text' && params.attachment.dataBase64
        ? {
            mimeType: params.attachment.mimeType,
            dataBase64: params.attachment.dataBase64,
          }
        : undefined,
  };

  const response = await fetch('/api/ai/solve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: params.signal,
  });

  if (!response.ok) {
    throw new UdamoApiError(await parseErrorResponse(response));
  }

  return consumeSseStream(response, params.onUpdate);
}

/**
 * Extracts and numbers every question from text or image/PDF.
 * Long text is split into overlapping batches so nothing is silently dropped.
 */
export async function extractPaperQuestions(params: {
  text?: string;
  attachment?: UploadedAttachment | null;
  onProgress?: (current: number, total: number) => void;
}): Promise<{
  questions: DetectedQuestion[];
  unreadableNotes: string[];
  batchCount: number;
}> {
  const sourceText = (params.text || params.attachment?.textContent || '').trim();
  const hasMedia = Boolean(
    params.attachment && params.attachment.kind !== 'text' && params.attachment.dataBase64
  );

  if (!sourceText && hasMedia && params.attachment) {
    params.onProgress?.(1, 1);
    const res = await fetch('/api/ai/extract-questions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        attachment: {
          mimeType: params.attachment.mimeType,
          dataBase64: params.attachment.dataBase64,
        },
      }),
    });
    if (!res.ok) throw new UdamoApiError(await parseErrorResponse(res));
    const data = (await res.json()) as {
      questions: DetectedQuestion[];
      unreadableNotes: string[];
    };
    return {
      questions: data.questions,
      unreadableNotes: data.unreadableNotes,
      batchCount: 1,
    };
  }

  const batches = splitTextIntoBatches(sourceText);
  if (batches.length === 0) {
    throw new UdamoApiError({
      code: 'INVALID_INPUT',
      message: 'Please paste text or upload a paper before detecting questions.',
    });
  }

  const allQuestions: DetectedQuestion[] = [];
  const allNotes: string[] = [];

  for (const batch of batches) {
    params.onProgress?.(batch.index, batch.total);
    const res = await fetch('/api/ai/extract-questions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        textChunk: batch.text,
        batchInfo: `Batch ${batch.index} of ${batch.total}`,
      }),
    });
    if (!res.ok) {
      throw new UdamoApiError(await parseErrorResponse(res));
    }
    const data = (await res.json()) as {
      questions: DetectedQuestion[];
      unreadableNotes: string[];
    };
    allQuestions.push(...data.questions);
    allNotes.push(...data.unreadableNotes);
  }

  return {
    questions: deduplicateQuestions(allQuestions),
    unreadableNotes: Array.from(new Set(allNotes)),
    batchCount: batches.length,
  };
}

export async function streamTutorReply(params: {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  level: ExplanationLevel;
  action?: TutorQuickAction;
  signal?: AbortSignal;
  onUpdate: (fullText: string) => void;
}): Promise<string> {
  const response = await fetch('/api/ai/tutor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: params.messages,
      level: params.level,
      action: params.action,
    }),
    signal: params.signal,
  });

  if (!response.ok) {
    throw new UdamoApiError(await parseErrorResponse(response));
  }

  return consumeSseStream(response, params.onUpdate);
}

export async function generateQuiz(params: {
  topic: string;
  material: string;
  count: number;
  difficulty: QuizDifficulty;
  questionType: QuizQuestionType;
  level: ExplanationLevel;
}): Promise<{ title: string; questions: QuizQuestion[] }> {
  const response = await fetch('/api/ai/quiz', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    throw new UdamoApiError(await parseErrorResponse(response));
  }

  return (await response.json()) as { title: string; questions: QuizQuestion[] };
}

export async function gradeShortAnswers(
  items: Array<{
    questionId: string;
    prompt: string;
    correctAnswer: string;
    userAnswer: string;
  }>
): Promise<
  Array<{
    questionId: string;
    score: number;
    isCorrect: boolean;
    feedback: string;
  }>
> {
  const response = await fetch('/api/ai/grade-short', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  });

  if (!response.ok) {
    throw new UdamoApiError(await parseErrorResponse(response));
  }

  const data = (await response.json()) as {
    results: Array<{
      questionId: string;
      score: number;
      isCorrect: boolean;
      feedback: string;
    }>;
  };
  return data.results;
}

export async function generateDiagram(params: {
  concept: string;
  type: DiagramType;
  level: ExplanationLevel;
}): Promise<DiagramSpec> {
  const response = await fetch('/api/ai/visual', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    throw new UdamoApiError(await parseErrorResponse(response));
  }

  return (await response.json()) as DiagramSpec;
}

export async function ingestYouTubeTranscript(url: string): Promise<YouTubeMetadata> {
  const response = await fetch('/api/ingest/youtube', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });

  if (!response.ok) {
    throw new UdamoApiError(await parseErrorResponse(response));
  }

  return (await response.json()) as YouTubeMetadata;
}

/**
 * Builds a complete concept-by-concept LessonModule.
 * Long documents and lecture transcripts are automatically split into overlapping
 * chunks, digested one chunk at a time, and synthesized without silent truncation.
 */
export async function buildStructuredLesson(params: {
  topic: string;
  sourceText?: string;
  sourceKind: 'youtube' | 'document' | 'topic';
  sourceLabel: string;
  sourceUrl?: string;
  attachment?: UploadedAttachment | null;
  level: ExplanationLevel;
  onStatus?: (message: string) => void;
}): Promise<LessonModule> {
  const rawText = (params.sourceText || params.attachment?.textContent || '').trim();
  const hasMedia = Boolean(
    params.attachment && params.attachment.kind !== 'text' && params.attachment.dataBase64
  );

  let synthesizedSource = rawText;
  let chunkCount = 1;

  if (rawText.length > AI_CONFIG.maxTextCharsPerBatch) {
    const batches = splitTextIntoBatches(
      rawText,
      AI_CONFIG.maxTextCharsPerBatch,
      AI_CONFIG.batchOverlapChars
    );
    chunkCount = batches.length;
    const digests: string[] = [];

    for (const batch of batches) {
      params.onStatus?.(
        `Reading chunk ${batch.index} of ${batch.total} (${batch.text.length.toLocaleString()} chars)...`
      );
      const res = await fetch('/api/ai/extract-concepts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          textChunk: batch.text,
          batchInfo: `Chunk ${batch.index} of ${batch.total}`,
        }),
      });
      if (!res.ok) {
        throw new UdamoApiError(await parseErrorResponse(res));
      }
      const digest = (await res.json()) as ConceptDigest;
      const conceptLines = digest.keyConcepts
        .map((c) => `- ${c.title}: ${c.detail}`)
        .join('\n');
      digests.push(
        `[Chunk ${batch.index}/${batch.total}]\nSummary: ${digest.summary}\n${conceptLines}`
      );
    }

    synthesizedSource = digests.join('\n\n');

    // Consolidation pass if digests from a very long source still exceed the single-request limit
    let pass = 1;
    while (synthesizedSource.length > AI_CONFIG.limits.maxContextChars && pass <= 3) {
      const reBatches = splitTextIntoBatches(
        synthesizedSource,
        AI_CONFIG.limits.maxLessonChunkChars - 1000,
        200
      );
      const condensed: string[] = [];
      for (const batch of reBatches) {
        params.onStatus?.(
          `Consolidating concepts (pass ${pass}, group ${batch.index} of ${batch.total})...`
        );
        const res = await fetch('/api/ai/extract-concepts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            textChunk: batch.text,
            batchInfo: `Consolidation pass ${pass}, group ${batch.index} of ${batch.total}`,
          }),
        });
        if (!res.ok) {
          throw new UdamoApiError(await parseErrorResponse(res));
        }
        const digest = (await res.json()) as ConceptDigest;
        const conceptLines = digest.keyConcepts
          .map((c) => `- ${c.title}: ${c.detail}`)
          .join('\n');
        condensed.push(
          `[Group ${batch.index}/${batch.total}]\nSummary: ${digest.summary}\n${conceptLines}`
        );
      }
      synthesizedSource = condensed.join('\n\n');
      pass += 1;
    }
  }

  params.onStatus?.('Synthesizing structured lesson module and knowledge checks...');

  const res = await fetch('/api/ai/lesson', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      topic: params.topic,
      sourceText: synthesizedSource,
      sourceKind: params.sourceKind,
      sourceLabel: params.sourceLabel,
      sourceUrl: params.sourceUrl,
      chunkCount,
      totalCharsProcessed: rawText.length,
      level: params.level,
      attachment:
        hasMedia && params.attachment
          ? {
              mimeType: params.attachment.mimeType,
              dataBase64: params.attachment.dataBase64,
            }
          : undefined,
    }),
  });

  if (!res.ok) {
    throw new UdamoApiError(await parseErrorResponse(res));
  }

  return (await res.json()) as LessonModule;
}
