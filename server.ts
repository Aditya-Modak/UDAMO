import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { AI_CONFIG } from './src/config/ai.ts';
import {
  parseSafeJson,
  validateConceptDigest,
  validateDiagramSpec,
  validateLessonModule,
  validatePaperExtraction,
  validateQuizPayload,
} from './src/utils/validators.ts';
import { validateContactForm } from './src/utils/contact.ts';
import {
  decodeHtmlEntities,
  extractYouTubeVideoId,
  parseCaptionXml,
} from './src/utils/youtube.ts';
import type {
  AnswerMode,
  DiagramType,
  ExplanationLevel,
  QuizDifficulty,
  QuizQuestionType,
  TutorQuickAction,
} from './src/types/udamo.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

class RequestValidationError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'RequestValidationError';
    this.status = status;
    this.code = code;
  }
}

function formatErrorPayload(error: unknown): {
  status: number;
  code: string;
  message: string;
  setupRequired?: boolean;
} {
  if (error instanceof RequestValidationError) {
    return {
      status: error.status,
      code: error.code,
      message: error.message,
    };
  }

  const errObj = error as { status?: number; code?: string; message?: string };
  const rawMessage = typeof errObj?.message === 'string' ? errObj.message : 'Unexpected server error.';
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied') ||
    errObj?.status === 403
  ) {
    return {
      status: 403,
      code: 'API_KEY_INVALID',
      message:
        'Your Gemini API key appears invalid or lacks permission. Please verify it in Settings > Secrets and try again.',
      setupRequired: true,
    };
  }

  if (lower.includes('resource_exhausted') || lower.includes('quota') || errObj?.status === 429) {
    return {
      status: 429,
      code: 'RATE_LIMITED',
      message:
        'Gemini rate limit or quota reached. Please wait a moment and retry, or check your quota in Settings > Secrets.',
    };
  }

  if (errObj?.status === 400 || lower.includes('invalid argument')) {
    return {
      status: 400,
      code: 'INVALID_INPUT',
      message: 'The request could not be processed with the provided input. Please check the file or prompt and try again.',
    };
  }

  return {
    status: 500,
    code: 'UPSTREAM_ERROR',
    message: rawMessage.slice(0, 300) || 'Unable to reach Gemini right now. Please try again.',
  };
}

function missingKeyResponse(res: Response): void {
  res.status(503).json({
    code: 'MISSING_API_KEY',
    message:
      'Gemini API key is not configured yet. Open Settings > Secrets in your workspace and add GEMINI_API_KEY, then retry.',
    setupRequired: true,
  });
}

function initSse(res: Response): void {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
}

function writeSseEvent(res: Response, event: string, data: unknown): void {
  if (!res.writableEnded) {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }
}

function extractInteractionText(interaction: unknown): string {
  if (!interaction || typeof interaction !== 'object') return '';
  const obj = interaction as {
    output_text?: unknown;
    steps?: unknown;
  };
  if (typeof obj.output_text === 'string' && obj.output_text.trim()) {
    return obj.output_text;
  }
  if (Array.isArray(obj.steps)) {
    const chunks: string[] = [];
    for (let i = obj.steps.length - 1; i >= 0; i--) {
      const step = obj.steps[i] as {
        type?: unknown;
        text?: unknown;
        content?: unknown;
      };
      if (!step || typeof step !== 'object') continue;
      if (step.type !== 'model_output') {
        if (chunks.length > 0) break;
        continue;
      }
      if (typeof step.text === 'string' && step.text) {
        chunks.unshift(step.text);
      } else if (Array.isArray(step.content)) {
        const blockText = step.content
          .filter(
            (c): c is { type?: string; text?: string } =>
              Boolean(c) && typeof c === 'object' && (c as { type?: string }).type === 'text'
          )
          .map((c) => (typeof c.text === 'string' ? c.text : ''))
          .join('');
        if (blockText) chunks.unshift(blockText);
      }
    }
    return chunks.join('');
  }
  return '';
}

async function createJsonTextWithFallback(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI['interactions']['create']>[0]
): Promise<string> {
  const primary = await ai.interactions.create({
    ...params,
    model: AI_CONFIG.model,
    stream: false,
    store: false,
  });
  const primaryText = extractInteractionText(primary);
  if (primaryText.trim()) return primaryText;

  if (AI_CONFIG.fallbackModel && AI_CONFIG.fallbackModel !== AI_CONFIG.model) {
    console.warn(`[UDAMO] Primary model (${AI_CONFIG.model}) returned empty JSON output; retrying with ${AI_CONFIG.fallbackModel}.`);
    const fallback = await ai.interactions.create({
      ...params,
      model: AI_CONFIG.fallbackModel,
      stream: false,
      store: false,
    });
    return extractInteractionText(fallback);
  }
  return '';
}

async function streamInteractionToSse(
  ai: GoogleGenAI,
  res: Response,
  params: {
    input: Parameters<GoogleGenAI['interactions']['create']>[0]['input'];
    system_instruction: string;
    thinking_level: 'low' | 'medium';
    routeLabel: string;
  }
): Promise<void> {
  initSse(res);
  let aborted = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      aborted = true;
    }
  });

  // Send periodic SSE comment pings so reverse proxies (Render, Cloudflare) never drop idle streams.
  const keepAlive = setInterval(() => {
    if (!res.writableEnded && !aborted) {
      res.write(': keep-alive\n\n');
    }
  }, 4000);

  let emittedChars = 0;
  let completedFallbackText = '';
  let streamError: string | null = null;

  try {
    const stream = await ai.interactions.create({
      model: AI_CONFIG.model,
      input: params.input,
      system_instruction: params.system_instruction,
      generation_config: {
        thinking_level: params.thinking_level,
      },
      stream: true,
      store: false,
    });

    for await (const rawEvent of stream) {
      if (aborted) break;
      const ev = rawEvent as {
        event_type?: string;
        delta?: { type?: string; text?: string };
        interaction?: unknown;
        error?: { message?: string };
        status?: string;
      };

      if (ev.event_type === 'step.delta' && ev.delta?.type === 'text' && ev.delta.text) {
        emittedChars += ev.delta.text.length;
        writeSseEvent(res, 'delta', { text: ev.delta.text });
      } else if (ev.event_type === 'interaction.completed') {
        const finalText = extractInteractionText(ev.interaction);
        if (finalText.trim()) {
          completedFallbackText = finalText;
        }
      } else if (
        ev.event_type === 'error' ||
        ev.event_type === 'interaction.failed' ||
        (ev.event_type === 'interaction.status_update' && ev.status === 'failed')
      ) {
        streamError =
          typeof ev.error?.message === 'string' && ev.error.message.trim()
            ? ev.error.message.trim()
            : 'The model stopped unexpectedly while generating.';
      }
    }

    if (!aborted && emittedChars === 0 && completedFallbackText.trim()) {
      emittedChars += completedFallbackText.length;
      writeSseEvent(res, 'delta', { text: completedFallbackText });
    }

    if (!aborted && emittedChars === 0) {
      if (streamError) {
        console.warn(`[UDAMO] ${params.routeLabel} stream error on ${AI_CONFIG.model}: ${streamError}`);
      } else {
        console.warn(`[UDAMO] ${params.routeLabel} returned 0 text chars on ${AI_CONFIG.model}; retrying with fallback.`);
      }

      if (AI_CONFIG.fallbackModel && AI_CONFIG.fallbackModel !== AI_CONFIG.model) {
        try {
          const fallback = await ai.interactions.create({
            model: AI_CONFIG.fallbackModel,
            input: params.input,
            system_instruction: params.system_instruction,
            generation_config: {
              thinking_level: 'low',
            },
            stream: false,
            store: false,
          });
          const fallbackText = extractInteractionText(fallback);
          if (!aborted && fallbackText.trim()) {
            emittedChars += fallbackText.length;
            writeSseEvent(res, 'delta', { text: fallbackText });
          }
        } catch (fallbackErr) {
          console.error(`[UDAMO] ${params.routeLabel} fallback (${AI_CONFIG.fallbackModel}) failed:`, fallbackErr);
          if (!streamError) {
            streamError = formatErrorPayload(fallbackErr).message;
          }
        }
      }
    }

    if (!res.writableEnded && !aborted) {
      if (emittedChars === 0) {
        writeSseEvent(res, 'error', {
          code: 'EMPTY_RESPONSE',
          message:
            streamError || 'The model returned an empty response. Please try again.',
        });
      } else {
        writeSseEvent(res, 'done', { ok: true });
      }
      res.end();
    }
  } finally {
    clearInterval(keepAlive);
    if (!res.writableEnded && aborted) {
      res.end();
    }
  }
}

function levelInstruction(level: ExplanationLevel): string {
  switch (level) {
    case 'beginner':
      return 'Use plain, approachable language, everyday analogies, and define every technical term before using it.';
    case 'technical':
      return 'Use rigorous academic terminology, formal definitions, edge cases, and precise mathematical or algorithmic reasoning.';
    case 'exam':
      return 'Write concisely like a top-scoring exam model answer: clear structure, highlighted key steps, units, marks-worthy reasoning, and common pitfall notes.';
    default:
      return 'Balance clarity and rigor: intuitive explanation paired with accurate standard terminology.';
  }
}

function modeInstruction(mode: AnswerMode): string {
  switch (mode) {
    case 'quick':
      return 'Give a concise, high-clarity direct answer first, followed by a brief 2-3 sentence explanation of WHY the core principle works.';
    case 'basics':
      return 'Start from first principles. Assume minimal prior knowledge. Build up concepts step by step, explaining WHY each prerequisite matters before solving the problem.';
    case 'exam_ready':
      return 'Structure the response as a clean, full-marks exam solution showing every justification, formula reason, units, and a brief "Common mistake to avoid" note.';
    default:
      return 'Walk through the solution carefully step by step. For EVERY step, explicitly explain WHY that step is valid and what intuition connects it to the next step.';
  }
}

function validateAttachment(attachment: unknown): {
  type: 'image' | 'document';
  mime_type: string;
  data: string;
} | null {
  if (!attachment || typeof attachment !== 'object') return null;
  const att = attachment as Record<string, unknown>;
  const rawMimeType = typeof att.mimeType === 'string' ? att.mimeType.trim().toLowerCase() : '';
  const mimeType = rawMimeType === 'image/jpg' ? 'image/jpeg' : rawMimeType;
  const rawBase64 = typeof att.dataBase64 === 'string' ? att.dataBase64.trim() : '';
  if (!rawBase64) return null;

  const isImage = (AI_CONFIG.allowedImageMimeTypes as readonly string[]).includes(mimeType);
  const isPdf = (AI_CONFIG.allowedDocumentMimeTypes as readonly string[]).includes(mimeType);
  if (!isImage && !isPdf) {
    throw new RequestValidationError(
      400,
      'INVALID_ATTACHMENT',
      'Unsupported attachment format. Upload a PNG, JPEG, WebP, GIF, or PDF file.'
    );
  }

  const padding = rawBase64.endsWith('==') ? 2 : rawBase64.endsWith('=') ? 1 : 0;
  const approxBytes = Math.max(0, Math.floor((rawBase64.length * 3) / 4) - padding);
  if (approxBytes > AI_CONFIG.maxAttachmentBytes) {
    throw new RequestValidationError(
      413,
      'INPUT_TOO_LONG',
      'Attachment exceeds the 8 MB limit. Please upload a smaller file.'
    );
  }

  return {
    type: isPdf ? 'document' : 'image',
    mime_type: mimeType,
    data: rawBase64,
  };
}

const VALID_LEVELS = new Set<ExplanationLevel>(['beginner', 'standard', 'technical', 'exam']);
const VALID_MODES = new Set<AnswerMode>(['quick', 'step_by_step', 'basics', 'exam_ready']);
const VALID_ACTIONS = new Set<TutorQuickAction>([
  'explain_differently',
  'another_example',
  'simplify',
  'explain_with_diagram',
  'test_understanding',
]);
const VALID_DIAGRAM_TYPES = new Set<DiagramType>(['flowchart', 'mindmap', 'timeline', 'algorithm']);
const VALID_DIFFICULTIES = new Set<QuizDifficulty>(['easy', 'medium', 'hard']);
const VALID_QUIZ_TYPES = new Set<QuizQuestionType>([
  'mcq',
  'true_false',
  'fill_blank',
  'short_answer',
  'mixed',
]);

function safeLevel(v: unknown): ExplanationLevel {
  return VALID_LEVELS.has(v as ExplanationLevel) ? (v as ExplanationLevel) : 'standard';
}

function safeMode(v: unknown): AnswerMode {
  return VALID_MODES.has(v as AnswerMode) ? (v as AnswerMode) : 'step_by_step';
}

// Lightweight per-IP sliding-window rate limiter for AI & ingestion routes
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 60;
const rateBuckets = new Map<string, number[]>();

function apiRateLimiter(req: Request, res: Response, next: () => void): void {
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const cutoff = now - RATE_WINDOW_MS;
  const recent = (rateBuckets.get(key) ?? []).filter((ts) => ts > cutoff);

  if (recent.length >= RATE_MAX_REQUESTS) {
    const retryAfterSec = Math.max(1, Math.ceil((recent[0] + RATE_WINDOW_MS - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({
      code: 'RATE_LIMITED',
      message: `Too many requests in a short window. Please wait about ${retryAfterSec} seconds and retry.`,
    });
    return;
  }

  recent.push(now);
  rateBuckets.set(key, recent);
  if (rateBuckets.size > 500) {
    for (const [k, list] of rateBuckets.entries()) {
      const pruned = list.filter((ts) => ts > cutoff);
      if (pruned.length === 0) rateBuckets.delete(k);
      else rateBuckets.set(k, pruned);
    }
  }
  next();
}

function assertMaxLength(
  res: Response,
  value: string,
  maxChars: number,
  label: string,
  hint: string
): boolean {
  if (value.length > maxChars) {
    res.status(413).json({
      code: 'INPUT_TOO_LONG',
      message: `${label} is ${value.length.toLocaleString()} characters, which exceeds the single-request limit of ${maxChars.toLocaleString()} characters. ${hint}`,
    });
    return false;
  }
  return true;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});
app.use(express.json({ limit: '15mb' }));
app.use(['/api/ai', '/api/ingest', '/api/contact'], apiRateLimiter);

app.get('/api/health', (_req: Request, res: Response) => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  res.json({
    ok: true,
    apiKeyConfigured: Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY'),
    model: AI_CONFIG.displayName,
    limits: AI_CONFIG.limits,
  });
});

app.post('/api/ai/solve', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    missingKeyResponse(res);
    return;
  }

  try {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const textContext =
      typeof req.body?.textContext === 'string' ? req.body.textContext.trim() : '';

    if (
      !assertMaxLength(
        res,
        prompt,
        AI_CONFIG.limits.maxPromptChars,
        'Your question',
        'For long papers or notes, use Learn Studio or Detect Questions so UDAMO processes every chunk.'
      ) ||
      !assertMaxLength(
        res,
        textContext,
        AI_CONFIG.limits.maxContextChars,
        'Attached text',
        'Use Learn Studio or multi-question paper mode so long documents are processed in chunks without losing anything.'
      )
    ) {
      return;
    }

    const mode = safeMode(req.body?.mode);
    const level = safeLevel(req.body?.level);
    const media = validateAttachment(req.body?.attachment);

    if (!prompt && !textContext && !media) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        message: 'Please enter a question, paste text, or upload a supported file.',
      });
      return;
    }

    const systemInstruction = `You are UDAMO, a calm, clear, rigorous learning mentor whose tagline is "Don't just watch. Understand."
Your core rule: TEACH — never just dump an answer. Every step must explain WHY it works.
Tone: clear, encouraging, structured, clean Markdown headings (###) and lists. No raw HTML. No emojis.
Formatting: Use clean plain Unicode math notation (e.g., s = ut + ½gt², √(4) = 2, ×, ÷, →, ≤, ≥) instead of raw LaTeX delimiters like $...$ or \\text{...}.

Explanation level: ${levelInstruction(level)}
Answer mode: ${modeInstruction(mode)}

Adaptive format rules:
1. If the question is NUMERICAL / MATH / PHYSICS / CHEMISTRY:
   Include clear Markdown sections:
   - ### Given
   - ### Unknown
   - ### Formula and Why It Applies
   - ### Step-by-Step Working (explaining WHY each algebraic or conceptual step is valid)
   - ### Final Answer (with exact units)
   - ### Sanity Check (dimensional check, estimation, or substitution check)
2. If the question is PROGRAMMING / CODE:
   Include:
   - ### Approach and Why It Works
   - ### Complete Code (fenced code block with language)
   - ### Sample Input and Output (walk through briefly)
   - ### Complexity Analysis (time and space, explaining why)
3. If the question is MULTIPLE CHOICE:
   Include:
   - ### Correct Option
   - ### Why It Is Correct
   - ### Why the Other Options Are Wrong (explain each distractor clearly)
4. If the question is missing data, cut off, or partly unreadable in an image/PDF:
   State explicitly WHAT is unreadable or missing before answering any readable parts. Never guess silently.`;

    const combinedText = [
      prompt ? `Question / Request:\n${prompt}` : 'Analyze and solve the attached learning material carefully.',
      textContext ? `\nAttached text content:\n${textContext}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const input: Array<
      | { type: 'image' | 'document'; mime_type: string; data: string }
      | { type: 'text'; text: string }
    > = [];

    if (media) {
      input.push(media);
    }
    input.push({ type: 'text', text: combinedText });

    await streamInteractionToSse(ai, res, {
      input,
      system_instruction: systemInstruction,
      thinking_level: mode === 'exam_ready' ? 'medium' : 'low',
      routeLabel: '/api/ai/solve',
    });
  } catch (error) {
    const mapped = formatErrorPayload(error);
    if (!res.headersSent) {
      res.status(mapped.status).json(mapped);
    } else {
      writeSseEvent(res, 'error', mapped);
      res.end();
    }
  }
});

app.post('/api/ai/extract-questions', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    missingKeyResponse(res);
    return;
  }

  try {
    const textChunk =
      typeof req.body?.textChunk === 'string' ? req.body.textChunk.trim() : '';
    if (
      !assertMaxLength(
        res,
        textChunk,
        AI_CONFIG.limits.maxExtractChunkChars,
        'This batch chunk',
        'Please split the document into smaller batches and retry.'
      )
    ) {
      return;
    }
    const batchInfo =
      typeof req.body?.batchInfo === 'string' ? req.body.batchInfo.trim().slice(0, 100) : '';
    const media = validateAttachment(req.body?.attachment);

    if (!textChunk && !media) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        message: 'Provide text content or an image/PDF to detect questions.',
      });
      return;
    }

    const input: Array<
      | { type: 'image' | 'document'; mime_type: string; data: string }
      | { type: 'text'; text: string }
    > = [];

    if (media) input.push(media);
    input.push({
      type: 'text',
      text: `Extract and number EVERY question present in this input${batchInfo ? ` (${batchInfo})` : ''}.
Do NOT solve them yet. Do NOT silently skip or truncate any question.
Keep multiple-choice options inside the question text.
If any question or diagram/symbol is blurred, cut off, missing values, or unreadable, still include it with status "partial" or "unreadable" and describe exactly what is missing or unreadable in "issue".
${textChunk ? `\nSource text:\n${textChunk}` : ''}`,
    });

    const rawOutput = await createJsonTextWithFallback(ai, {
      model: AI_CONFIG.model,
      input,
      system_instruction:
        'You are a precise academic document parser. Extract every single question faithfully in order without omitting anything. Return strict JSON matching the schema.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            questions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  number: { type: 'string' },
                  text: { type: 'string' },
                  category: {
                    type: 'string',
                    enum: ['numerical', 'code', 'mcq', 'conceptual', 'other'],
                  },
                  status: {
                    type: 'string',
                    enum: ['readable', 'partial', 'unreadable'],
                  },
                  issue: { type: 'string' },
                },
                required: ['number', 'text', 'category', 'status'],
              },
            },
            unreadableNotes: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: ['questions', 'unreadableNotes'],
        },
      },
    });

    const parsed = parseSafeJson(rawOutput);
    const validated = validatePaperExtraction(parsed);
    res.json(validated);
  } catch (error) {
    const mapped = formatErrorPayload(error);
    res.status(mapped.status).json(mapped);
  }
});

app.post('/api/ai/tutor', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    missingKeyResponse(res);
    return;
  }

  try {
    const rawMessages: unknown[] = Array.isArray(req.body?.messages) ? req.body.messages : [];
    const level = safeLevel(req.body?.level);
    const action = VALID_ACTIONS.has(req.body?.action as TutorQuickAction)
      ? (req.body.action as TutorQuickAction)
      : undefined;

    for (const rawMsg of rawMessages) {
      if (
        rawMsg &&
        typeof rawMsg === 'object' &&
        typeof (rawMsg as { content?: unknown }).content === 'string'
      ) {
        const len = (rawMsg as { content: string }).content.trim().length;
        if (len > AI_CONFIG.limits.maxTutorMessageChars) {
          res.status(413).json({
            code: 'INPUT_TOO_LONG',
            message: `One message in the chat is ${len.toLocaleString()} characters (limit ${AI_CONFIG.limits.maxTutorMessageChars.toLocaleString()}). For long passages, paste them into Learn Studio instead.`,
          });
          return;
        }
      }
    }

    const history = rawMessages
      .filter(
        (m: unknown): m is { role: 'user' | 'assistant'; content: string } =>
          Boolean(m) &&
          typeof m === 'object' &&
          ((m as { role?: string }).role === 'user' ||
            (m as { role?: string }).role === 'assistant') &&
          typeof (m as { content?: string }).content === 'string' &&
          (m as { content: string }).content.trim().length > 0
      )
      .slice(-AI_CONFIG.limits.maxTutorHistoryItems)
      .map((m: { role: 'user' | 'assistant'; content: string }) => ({
        role: m.role,
        content: m.content.trim(),
      }));

    if (history.length === 0) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        message: 'Please send a message to start chatting with the AI Tutor.',
      });
      return;
    }

    const actionDirective: Record<TutorQuickAction, string> = {
      explain_differently:
        'Re-explain the previous concept using a completely DIFFERENT angle, framing, or metaphor than earlier messages. Never repeat previous wording.',
      another_example:
        'Give a fresh, concrete worked example that was NOT used earlier in this conversation, explaining why each step works.',
      simplify:
        'Distill the concept into simple, intuitive core ideas using short sentences and an everyday analogy. Avoid repeating previous jargon.',
      explain_with_diagram:
        'Explain the structure using a clean text-based conceptual map (arrows and indented stages) AND suggest a concise 2-5 word diagram topic title on the final line formatted as: Visualize: <topic>.',
      test_understanding:
        'Do NOT give a lecture. Ask 1 focused, thought-provoking check-for-understanding question based on what we just discussed, and wait for the learner to answer.',
    };

    const transcript = history
      .map((m: { role: 'user' | 'assistant'; content: string }) => `${m.role === 'user' ? 'Student' : 'UDAMO Tutor'}: ${m.content}`)
      .join('\n\n');

    const systemInstruction = `You are UDAMO AI Tutor — calm, patient, Socratic, and deeply clear.
Tagline: "Don't just watch. Understand."
Rule: Never repeat an earlier explanation verbatim. Always explain WHY steps and concepts work.
No raw HTML. Use clean Markdown. No emojis.
Explanation level: ${levelInstruction(level)}${action ? `\nSpecial instruction for this turn: ${actionDirective[action]}` : ''}`;

    await streamInteractionToSse(ai, res, {
      input: `Conversation so far:\n\n${transcript}\n\nRespond as UDAMO Tutor to the student's latest message. Build directly on context without repeating previous explanations.`,
      system_instruction: systemInstruction,
      thinking_level: 'low',
      routeLabel: '/api/ai/tutor',
    });
  } catch (error) {
    const mapped = formatErrorPayload(error);
    if (!res.headersSent) {
      res.status(mapped.status).json(mapped);
    } else {
      writeSseEvent(res, 'error', mapped);
      res.end();
    }
  }
});

app.post('/api/ai/quiz', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    missingKeyResponse(res);
    return;
  }

  try {
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const material =
      typeof req.body?.material === 'string' ? req.body.material.trim() : '';
    if (
      !assertMaxLength(
        res,
        topic,
        300,
        'Quiz topic',
        'Shorten the topic label and paste details inside the study material box.'
      ) ||
      !assertMaxLength(
        res,
        material,
        AI_CONFIG.limits.maxQuizMaterialChars,
        'Quiz study material',
        'Please break long notes into sections or generate a lesson module first in Learn Studio.'
      )
    ) {
      return;
    }
    const countRaw = Number(req.body?.count);
    const count = Number.isFinite(countRaw) ? Math.min(12, Math.max(1, Math.round(countRaw))) : 5;
    const difficulty = VALID_DIFFICULTIES.has(req.body?.difficulty as QuizDifficulty)
      ? (req.body.difficulty as QuizDifficulty)
      : 'medium';
    const questionType = VALID_QUIZ_TYPES.has(req.body?.questionType as QuizQuestionType)
      ? (req.body.questionType as QuizQuestionType)
      : 'mcq';
    const level = safeLevel(req.body?.level);

    if (!topic && !material) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        message: 'Enter a topic or paste study material to generate a quiz.',
      });
      return;
    }

    const typeInstruction =
      questionType === 'mixed'
        ? 'Mix question types across mcq, true_false, fill_blank, and short_answer.'
        : `All questions MUST have type "${questionType}".`;

    const prompt = `Create a ${difficulty} difficulty quiz with exactly ${count} questions.
Topic: ${topic || 'Derived from the provided material'}
${typeInstruction}
Explanation depth: ${levelInstruction(level)}
Requirements:
- For "mcq", include 4 clear distinct options, exact matching "correctAnswer" string, and "whyOthersWrong" object explaining why each incorrect option is wrong.
- For "true_false", set options to ["True", "False"] and correctAnswer to "True" or "False".
- For "fill_blank", include a single clear blank "_____" in prompt and concise exact correctAnswer.
- For "short_answer", omit options and write a clear model answer in correctAnswer.
- Every question must include a sub-topic label in "topic" (2-4 words) for topic-wise analytics.
- Every question must include a teaching "explanation" that explains WHY the answer is correct.
${material ? `\nStudy material:\n${material}` : ''}`;

    const rawOutput = await createJsonTextWithFallback(ai, {
      model: AI_CONFIG.model,
      input: prompt,
      system_instruction:
        'You are UDAMO Assessment Designer. Create accurate, unambiguous, teaching-focused questions strictly following the JSON schema.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            questions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  type: {
                    type: 'string',
                    enum: ['mcq', 'true_false', 'fill_blank', 'short_answer'],
                  },
                  topic: { type: 'string' },
                  prompt: { type: 'string' },
                  options: {
                    type: 'array',
                    items: { type: 'string' },
                  },
                  correctAnswer: { type: 'string' },
                  explanation: { type: 'string' },
                  whyOthersWrong: { type: 'object' },
                },
                required: ['id', 'type', 'topic', 'prompt', 'correctAnswer', 'explanation'],
              },
            },
          },
          required: ['title', 'questions'],
        },
      },
    });

    const parsed = parseSafeJson(rawOutput);
    const validated = validateQuizPayload(parsed);
    res.json(validated);
  } catch (error) {
    const mapped = formatErrorPayload(error);
    res.status(mapped.status).json(mapped);
  }
});

app.post('/api/ai/grade-short', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    missingKeyResponse(res);
    return;
  }

  try {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (items.length === 0) {
      res.status(400).json({ code: 'INVALID_INPUT', message: 'No answers to evaluate.' });
      return;
    }
    if (items.length > 12) {
      res.status(413).json({
        code: 'INPUT_TOO_LONG',
        message: `Received ${items.length} short-answer items, which exceeds the grading limit of 12 per request.`,
      });
      return;
    }

    const sanitized: Array<{
      questionId: string;
      prompt: string;
      correctAnswer: string;
      userAnswer: string;
    }> = [];

    for (let i = 0; i < items.length; i++) {
      const it = (items[i] ?? {}) as Record<string, unknown>;
      const questionId = typeof it.questionId === 'string' ? it.questionId.trim() : '';
      const prompt = typeof it.prompt === 'string' ? it.prompt.trim() : '';
      const correctAnswer = typeof it.correctAnswer === 'string' ? it.correctAnswer.trim() : '';
      const userAnswer = typeof it.userAnswer === 'string' ? it.userAnswer.trim() : '';

      if (
        !assertMaxLength(res, questionId, 64, `Item ${i + 1} ID`, 'Please retry with a shorter ID.') ||
        !assertMaxLength(res, prompt, 1200, `Question ${i + 1}`, 'Shorten the question text and retry.') ||
        !assertMaxLength(res, correctAnswer, 1000, `Model answer ${i + 1}`, 'Shorten the model answer and retry.') ||
        !assertMaxLength(res, userAnswer, 2000, `Your answer ${i + 1}`, 'Keep short answers concise (under 2,000 characters).')
      ) {
        return;
      }

      sanitized.push({ questionId, prompt, correctAnswer, userAnswer });
    }

    const rawOutput = await createJsonTextWithFallback(ai, {
      model: AI_CONFIG.model,
      input: `Grade these short-answer responses fairly based on conceptual accuracy, not exact phrasing. Return a score from 0 to 1 (0, 0.5, or 1), boolean isCorrect (true if score >= 0.7), and brief constructive feedback explaining why.\n\nItems:\n${JSON.stringify(sanitized)}`,
      system_instruction: 'You are a fair, supportive academic grader returning strict JSON.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            results: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  questionId: { type: 'string' },
                  score: { type: 'number' },
                  isCorrect: { type: 'boolean' },
                  feedback: { type: 'string' },
                },
                required: ['questionId', 'score', 'isCorrect', 'feedback'],
              },
            },
          },
          required: ['results'],
        },
      },
    });

    const parsed = parseSafeJson(rawOutput) as { results?: unknown[] };
    const results = Array.isArray(parsed?.results) ? parsed.results : [];
    res.json({ results });
  } catch (error) {
    const mapped = formatErrorPayload(error);
    res.status(mapped.status).json(mapped);
  }
});

app.post('/api/ai/visual', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    missingKeyResponse(res);
    return;
  }

  try {
    const concept = typeof req.body?.concept === 'string' ? req.body.concept.trim() : '';
    if (
      !assertMaxLength(
        res,
        concept,
        300,
        'Diagram concept',
        'Use a concise concept title (under 300 characters) for Visual Studio.'
      )
    ) {
      return;
    }
    const diagramType: DiagramType = VALID_DIAGRAM_TYPES.has(req.body?.type as DiagramType)
      ? (req.body.type as DiagramType)
      : 'flowchart';
    const level = safeLevel(req.body?.level);

    if (!concept) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        message: 'Enter a concept to generate a visual diagram.',
      });
      return;
    }

    const typeGuidance: Record<DiagramType, string> = {
      flowchart:
        'Create 5 to 8 sequential/branching nodes showing the process flow with clear edges (optionally labeling decision branches like "Yes" / "No").',
      mindmap:
        'Create 1 central root node (order 1, kind "concept") and 5 to 7 surrounding branch nodes linked from the root id via edges.',
      timeline:
        'Create 5 to 7 chronological stage nodes ordered 1..N with concise stage labels (e.g., year or phase name) and sequential edges.',
      algorithm:
        'Create 5 to 8 clear algorithm execution steps from input (kind "start") through key operations/decisions (kind "step" / "decision") to output (kind "outcome").',
    };

    const rawOutput = await createJsonTextWithFallback(ai, {
      model: AI_CONFIG.model,
      input: `Generate a structured "${diagramType}" diagram specification for the concept: "${concept}".
${typeGuidance[diagramType]}
Explanation level: ${levelInstruction(level)}
Every node MUST include:
- id: short slug (letters, numbers, hyphen)
- label: concise 2-6 word label
- detail: 1-2 sentence explanation of what happens here
- why: 1-2 sentences explaining WHY this step or concept matters
- kind: start | step | decision | concept | outcome
- order: ascending integer starting at 1
Include edges connecting existing node IDs.`,
      system_instruction:
        'You are UDAMO Visual Studio. Produce clean, accurate structured diagram specifications strictly matching the JSON schema. Never output HTML or SVG markup.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            type: { type: 'string', enum: ['flowchart', 'mindmap', 'timeline', 'algorithm'] },
            summary: { type: 'string' },
            nodes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  label: { type: 'string' },
                  detail: { type: 'string' },
                  why: { type: 'string' },
                  kind: {
                    type: 'string',
                    enum: ['start', 'step', 'decision', 'concept', 'outcome'],
                  },
                  parentId: { type: 'string' },
                  order: { type: 'number' },
                },
                required: ['id', 'label', 'detail', 'why', 'kind', 'order'],
              },
            },
            edges: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  from: { type: 'string' },
                  to: { type: 'string' },
                  label: { type: 'string' },
                },
                required: ['from', 'to'],
              },
            },
          },
          required: ['title', 'type', 'summary', 'nodes', 'edges'],
        },
      },
    });

    const parsed = parseSafeJson(rawOutput);
    const validated = validateDiagramSpec(parsed, diagramType, concept);
    res.json(validated);
  } catch (error) {
    const mapped = formatErrorPayload(error);
    res.status(mapped.status).json(mapped);
  }
});

app.post('/api/ingest/youtube', async (req: Request, res: Response) => {
  try {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const videoId = extractYouTubeVideoId(rawUrl);
    if (!videoId) {
      res.status(400).json({
        code: 'INVALID_YOUTUBE_URL',
        message: 'Please enter a valid YouTube lecture link (youtube.com or youtu.be).',
      });
      return;
    }

    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    try {
      const pageRes = await fetch(watchUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; UDAMO-Learner/1.0)',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: controller.signal,
      });

      if (!pageRes.ok) {
        res.status(502).json({
          code: 'YOUTUBE_FETCH_FAILED',
          message: `YouTube returned status ${pageRes.status} for this video. Please verify the link is public and try again, or paste the transcript manually.`,
        });
        return;
      }

      const html = await pageRes.text();

      const titleMatch =
        html.match(/"videoDetails"\s*:\s*\{[\s\S]*?"title"\s*:\s*"((?:\\.|[^"\\])*)"/) ??
        html.match(/<title>([^<]+)<\/title>/i) ??
        html.match(/"title":"((?:\\.|[^"\\])*)"/);
      const authorMatch =
        html.match(/"videoDetails"\s*:\s*\{[\s\S]*?"author"\s*:\s*"((?:\\.|[^"\\])*)"/) ??
        html.match(/"author":"((?:\\.|[^"\\])*)"/);

      const decodeJsonString = (s: string | undefined, fallback: string): string => {
        if (!s) return fallback;
        try {
          return JSON.parse(`"${s}"`) as string;
        } catch {
          return decodeHtmlEntities(s);
        }
      };

      const title = decodeJsonString(titleMatch?.[1], `YouTube Lecture (${videoId})`).replace(/\s*-\s*YouTube$/i, '').trim();
      const author = decodeJsonString(authorMatch?.[1], '');

      const captionMatch = html.match(/"captionTracks":(\[[\s\S]*?\])\s*,\s*"audioTracks"/);
      const fallbackCaptionMatch = html.match(/"captionTracks":(\[[\s\S]*?\])/);
      const rawTracksJson = captionMatch?.[1] ?? fallbackCaptionMatch?.[1];

      if (!rawTracksJson) {
        res.status(422).json({
          code: 'NO_CAPTIONS',
          message:
            'No public captions/transcript were found for this video. You can copy the transcript from YouTube ("Show transcript") and paste it into the Notes tab.',
        });
        return;
      }

      let tracks: Array<{ baseUrl?: string; languageCode?: string; kind?: string }> = [];
      try {
        tracks = JSON.parse(rawTracksJson) as typeof tracks;
      } catch {
        tracks = [];
      }

      const chosen =
        tracks.find((t) => t.languageCode?.startsWith('en') && t.kind !== 'asr') ??
        tracks.find((t) => t.languageCode?.startsWith('en')) ??
        tracks[0];

      if (!chosen?.baseUrl || !chosen.baseUrl.startsWith('https://')) {
        res.status(422).json({
          code: 'NO_CAPTIONS',
          message:
            'This video does not expose a readable caption track. Paste the transcript manually in the Notes tab to build a lesson.',
        });
        return;
      }

      const captionUrl = new URL(chosen.baseUrl);
      if (
        !captionUrl.hostname.endsWith('.youtube.com') &&
        captionUrl.hostname !== 'youtube.com' &&
        !captionUrl.hostname.endsWith('.googlevideo.com')
      ) {
        res.status(422).json({
          code: 'INVALID_CAPTION_HOST',
          message: 'Caption URL could not be verified safely. Please paste the transcript manually.',
        });
        return;
      }

      const capRes = await fetch(captionUrl.toString(), {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; UDAMO-Learner/1.0)' },
        signal: controller.signal,
      });

      if (!capRes.ok) {
        res.status(502).json({
          code: 'CAPTION_FETCH_FAILED',
          message: 'Could not download captions from YouTube right now. Try pasting the transcript manually in the Notes tab.',
        });
        return;
      }

      const xml = await capRes.text();
      const transcript = parseCaptionXml(xml);
      if (!transcript) {
        res.status(422).json({
          code: 'EMPTY_TRANSCRIPT',
          message: 'Captions were empty for this video. Please paste the transcript manually in the Notes tab.',
        });
        return;
      }

      if (transcript.length > AI_CONFIG.limits.maxTotalLessonSourceChars) {
        res.status(413).json({
          code: 'INPUT_TOO_LONG',
          message: `This transcript is ${transcript.length.toLocaleString()} characters, exceeding the ${AI_CONFIG.limits.maxTotalLessonSourceChars.toLocaleString()}-character lesson cap. Paste the specific section you want to study.`,
        });
        return;
      }

      const wordCount = transcript.split(/\s+/).filter(Boolean).length;
      res.json({
        videoId,
        url: watchUrl,
        title,
        author,
        transcript,
        wordCount,
        charCount: transcript.length,
      });
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (error) {
    const isAbort = error instanceof Error && error.name === 'AbortError';
    res.status(isAbort ? 504 : 500).json({
      code: isAbort ? 'YOUTUBE_TIMEOUT' : 'YOUTUBE_ERROR',
      message: isAbort
        ? 'Timed out while fetching captions from YouTube. Please retry or paste the transcript manually.'
        : 'Unable to fetch this YouTube transcript right now. Paste the transcript manually in the Notes tab.',
    });
  }
});

app.post('/api/ai/extract-concepts', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    missingKeyResponse(res);
    return;
  }

  try {
    const textChunk = typeof req.body?.textChunk === 'string' ? req.body.textChunk.trim() : '';
    const batchInfo =
      typeof req.body?.batchInfo === 'string' ? req.body.batchInfo.trim().slice(0, 100) : '';
    if (!textChunk) {
      res.status(400).json({ code: 'INVALID_INPUT', message: 'Chunk text is required.' });
      return;
    }
    if (
      !assertMaxLength(
        res,
        textChunk,
        AI_CONFIG.limits.maxLessonChunkChars,
        'Chunk text',
        'Please reduce batch size and retry.'
      )
    ) {
      return;
    }

    const rawOutput = await createJsonTextWithFallback(ai, {
      model: AI_CONFIG.model,
      input: `Extract a concise summary and every core concept taught in this section${batchInfo ? ` (${batchInfo})` : ''}.
Do NOT omit important ideas, formulas, or definitions. Return strict JSON matching the schema.

Section text:
${textChunk}`,
      system_instruction:
        'You are UDAMO Concept Extractor. Faithfully extract key concepts from lecture transcripts and documents without inventing facts.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            keyConcepts: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  detail: { type: 'string' },
                },
                required: ['title', 'detail'],
              },
            },
          },
          required: ['summary', 'keyConcepts'],
        },
      },
    });

    const parsed = parseSafeJson(rawOutput);
    res.json(validateConceptDigest(parsed));
  } catch (error) {
    const mapped = formatErrorPayload(error);
    res.status(mapped.status).json(mapped);
  }
});

app.post('/api/ai/lesson', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    missingKeyResponse(res);
    return;
  }

  try {
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const sourceText = typeof req.body?.sourceText === 'string' ? req.body.sourceText.trim() : '';
    const sourceKind: 'youtube' | 'document' | 'topic' =
      req.body?.sourceKind === 'youtube' || req.body?.sourceKind === 'document'
        ? req.body.sourceKind
        : 'topic';
    const sourceLabel =
      typeof req.body?.sourceLabel === 'string' ? req.body.sourceLabel.trim().slice(0, 200) : topic;
    const sourceUrl =
      typeof req.body?.sourceUrl === 'string' ? req.body.sourceUrl.trim().slice(0, 500) : undefined;
    const chunkCount = Math.max(1, Math.min(40, Number(req.body?.chunkCount) || 1));
    const totalCharsProcessed = Math.max(0, Number(req.body?.totalCharsProcessed) || sourceText.length);
    const level = safeLevel(req.body?.level);
    const media = validateAttachment(req.body?.attachment);

    if (
      !assertMaxLength(
        res,
        topic,
        300,
        'Lesson topic',
        'Use a shorter topic title and put detailed notes in the study material box.'
      ) ||
      !assertMaxLength(
        res,
        sourceText,
        AI_CONFIG.limits.maxContextChars,
        'Synthesized lesson context',
        'Split the document into smaller modules and try again.'
      )
    ) {
      return;
    }

    if (!topic && !sourceText && !media) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        message: 'Enter a topic, paste notes, upload a PDF/text file, or import a YouTube lecture.',
      });
      return;
    }

    const input: Array<
      | { type: 'image' | 'document'; mime_type: string; data: string }
      | { type: 'text'; text: string }
    > = [];
    if (media) input.push(media);

    input.push({
      type: 'text',
      text: `Build a structured, concept-by-concept interactive learning module for: "${topic || sourceLabel || 'Uploaded study material'}".
Explanation depth: ${levelInstruction(level)}
Requirements:
- Return 4 to 6 ordered concepts arranged from foundational to advanced.
- Set prerequisiteIds to earlier concept ids that directly support each concept (empty array for foundational concepts).
- For EVERY concept include:
  - id: short slug (letters, numbers, hyphen)
  - order: ascending integer starting at 1
  - title: crisp 2-6 word concept title
  - summary: clear teaching explanation of what it is (2-4 sentences, plain Unicode math instead of LaTeX)
  - whyItWorks: intuition explaining WHY this principle or mechanism works (2-4 sentences)
  - example: a concrete worked example, mini trace, or real-world analogy
  - misconception: 1 common mistake or confusion to avoid
  - diagramHint: concise 2-5 word concept title suitable for a visual diagram
  - checkQuestion: 1 interactive multiple-choice knowledge check with 4 distinct options, exact matching correctAnswer string, clear explanation of WHY it is correct, and whyOthersWrong mapping for each wrong option.
${sourceText ? `\nSource material / extracted concepts across ${chunkCount} chunk(s):\n${sourceText}` : ''}`,
    });

    const rawOutput = await createJsonTextWithFallback(ai, {
      model: AI_CONFIG.model,
      input,
      system_instruction:
        'You are UDAMO Curriculum Designer. Teach deeply from first principles, never dump shallow summaries. Return strict JSON matching the schema without HTML.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            overview: { type: 'string' },
            estimatedMinutes: { type: 'number' },
            concepts: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  order: { type: 'number' },
                  title: { type: 'string' },
                  prerequisiteIds: { type: 'array', items: { type: 'string' } },
                  summary: { type: 'string' },
                  whyItWorks: { type: 'string' },
                  example: { type: 'string' },
                  misconception: { type: 'string' },
                  diagramHint: { type: 'string' },
                  checkQuestion: {
                    type: 'object',
                    properties: {
                      prompt: { type: 'string' },
                      options: { type: 'array', items: { type: 'string' } },
                      correctAnswer: { type: 'string' },
                      explanation: { type: 'string' },
                      whyOthersWrong: { type: 'object' },
                    },
                    required: ['prompt', 'options', 'correctAnswer', 'explanation'],
                  },
                },
                required: [
                  'id',
                  'order',
                  'title',
                  'prerequisiteIds',
                  'summary',
                  'whyItWorks',
                  'example',
                  'misconception',
                  'checkQuestion',
                ],
              },
            },
          },
          required: ['title', 'overview', 'estimatedMinutes', 'concepts'],
        },
      },
    });

    const parsed = parseSafeJson(rawOutput);
    const module = validateLessonModule(parsed, {
      sourceKind,
      sourceLabel: sourceLabel || topic || 'Study Material',
      sourceUrl,
      chunkCount,
      totalCharsProcessed,
    });
    res.json(module);
  } catch (error) {
    const mapped = formatErrorPayload(error);
    res.status(mapped.status).json(mapped);
  }
});

app.post('/api/contact', async (req: Request, res: Response) => {
  const validation = validateContactForm(
    typeof req.body === 'object' && req.body !== null ? req.body : {}
  );
  if (!validation.ok || !validation.sanitized) {
    res.status(400).json({
      ok: false,
      emailed: false,
      reason: 'VALIDATION_ERROR',
      errors: validation.errors,
    });
    return;
  }

  const data = validation.sanitized;
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const toEmail =
    process.env.CONTACT_TO_EMAIL?.trim() || 'adimodak2023@gmail.com';
  const fromEmail =
    process.env.CONTACT_FROM_EMAIL?.trim() ||
    'UDAMO Contact <onboarding@resend.dev>';

  if (!resendKey || resendKey === 'MY_RESEND_API_KEY') {
    res.json({
      ok: true,
      emailed: false,
      reason: 'EMAIL_NOT_CONFIGURED',
    });
    return;
  }

  const safeSubject = `[UDAMO Contact] ${data.reason.replace(/[\r\n]+/g, ' ')} — ${data.name.replace(/[\r\n]+/g, ' ')}`;
  const textBody = [
    'New message submitted via UDAMO Contact Us',
    '',
    `Name: ${data.name}`,
    `Email: ${data.email}`,
    `Phone: ${data.phone}`,
    `Reason: ${data.reason}`,
    '',
    'Message:',
    data.message,
  ].join('\n');

  try {
    const emailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        reply_to: data.email,
        subject: safeSubject,
        text: textBody,
      }),
    });

    if (!emailRes.ok) {
      const errText = await emailRes.text().catch(() => '');
      console.error('Resend contact email failed:', emailRes.status, errText.slice(0, 300));
      res.status(502).json({
        ok: false,
        emailed: false,
        reason: 'EMAIL_SEND_FAILED',
      });
      return;
    }

    res.json({
      ok: true,
      emailed: true,
    });
  } catch (error) {
    console.error('Contact email transport error:', error);
    res.status(502).json({
      ok: false,
      emailed: false,
      reason: 'EMAIL_SEND_FAILED',
    });
  }
});

async function startServer(): Promise<void> {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // Vite 8 middlewareMode still injects /@vite/client and attempts a WebSocket
    // connection even with hmr: false and ws: false. Disable its transport connect
    // when running without HMR so the preview console stays completely clean.
    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const patched = result.code
          .replace('await wsTransport.connect(handlers);', 'return;')
          .replace('await wsTransport.disconnect();', 'return;')
          .replace('wsTransport.send(data);', '');
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`UDAMO server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start UDAMO server:', err);
  process.exit(1);
});
