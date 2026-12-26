import { AI_CONFIG } from '../config/ai';

export interface TextBatch {
  index: number;
  total: number;
  startChar: number;
  endChar: number;
  text: string;
}

/**
 * Splits long text into overlapping batches along paragraph/newline/sentence
 * boundaries so multi-question papers are never silently dropped or truncated.
 */
export function splitTextIntoBatches(
  rawText: string,
  maxChars: number = AI_CONFIG.maxTextCharsPerBatch,
  overlapChars: number = AI_CONFIG.batchOverlapChars
): TextBatch[] {
  const text = rawText.replace(/\r\n/g, '\n').trim();
  if (!text) return [];

  const safeMax = Math.max(200, maxChars);
  const safeOverlap = Math.max(0, Math.min(overlapChars, Math.floor(safeMax / 4)));

  if (text.length <= safeMax) {
    return [{ index: 1, total: 1, startChar: 0, endChar: text.length, text }];
  }

  const rawRanges: Array<{ startChar: number; endChar: number }> = [];
  let start = 0;

  while (start < text.length) {
    let end = Math.min(text.length, start + safeMax);

    if (end < text.length) {
      // Prefer breaking cleanly on a double newline, single newline, or sentence end
      const searchWindowStart = Math.max(start + Math.floor(safeMax * 0.55), start + 1);
      const windowSlice = text.slice(searchWindowStart, end);

      const doubleNl = windowSlice.lastIndexOf('\n\n');
      const singleNl = windowSlice.lastIndexOf('\n');
      const sentenceEnd = Math.max(
        windowSlice.lastIndexOf('. '),
        windowSlice.lastIndexOf('? '),
        windowSlice.lastIndexOf('! ')
      );

      if (doubleNl >= 0) {
        end = searchWindowStart + doubleNl + 2;
      } else if (singleNl >= 0) {
        end = searchWindowStart + singleNl + 1;
      } else if (sentenceEnd >= 0) {
        end = searchWindowStart + sentenceEnd + 2;
      }
    }

    if (end <= start) {
      end = Math.min(text.length, start + safeMax);
    }

    rawRanges.push({ startChar: start, endChar: end });
    if (end >= text.length) break;

    const nextStart = Math.max(start + 1, end - safeOverlap);
    // Align nextStart forward to whitespace or newline if possible so we don't chop a word
    const forwardBreak = text.indexOf('\n', nextStart);
    if (forwardBreak !== -1 && forwardBreak < end) {
      start = forwardBreak + 1;
    } else {
      start = nextStart;
    }
  }

  return rawRanges.map((range, idx) => ({
    index: idx + 1,
    total: rawRanges.length,
    startChar: range.startChar,
    endChar: range.endChar,
    text: text.slice(range.startChar, range.endChar),
  }));
}

/**
 * Deduplicates questions detected across overlapping batches while preserving
 * order and keeping every distinct question intact.
 */
export function deduplicateQuestions<T extends { number: string; text: string }>(
  items: T[]
): T[] {
  const seen = new Set<string>();
  const result: T[] = [];

  for (const item of items) {
    const normalizedText = item.text.toLowerCase().replace(/\s+/g, ' ').trim();
    const key = `${item.number.trim().toLowerCase()}::${normalizedText.slice(0, 120)}`;
    if (!normalizedText) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }

  return result;
}
