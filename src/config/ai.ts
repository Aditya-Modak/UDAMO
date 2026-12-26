/**
 * Single source of truth for Gemini model configuration.
 * Both the Express server and client UI metadata import from this file.
 */
export const AI_CONFIG = {
  model: 'gemini-3.5-flash-lite',
  fallbackModel: 'gemini-helium',
  displayName: 'Gemini 3.5 Flash Lite',
  maxTextCharsPerBatch: 6500,
  batchOverlapChars: 250,
  maxAttachmentBytes: 8 * 1024 * 1024, // 8 MB decoded attachment cap
  limits: {
    maxPromptChars: 20000,
    maxContextChars: 40000,
    maxExtractChunkChars: 18000,
    maxQuizMaterialChars: 18000,
    maxLessonChunkChars: 12000,
    maxTotalLessonSourceChars: 180000,
    maxTutorMessageChars: 6000,
    maxTutorHistoryItems: 24,
  },
  allowedImageMimeTypes: [
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
  ] as const,
  allowedDocumentMimeTypes: ['application/pdf'] as const,
  allowedTextExtensions: ['.txt', '.md', '.csv'] as const,
};

export type AllowedMimeType =
  | (typeof AI_CONFIG.allowedImageMimeTypes)[number]
  | (typeof AI_CONFIG.allowedDocumentMimeTypes)[number];
