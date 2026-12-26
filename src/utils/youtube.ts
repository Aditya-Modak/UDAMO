const ALLOWED_YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Validates a URL strictly against YouTube hostnames (SSRF-safe)
 * and extracts the 11-character video ID.
 */
export function extractYouTubeVideoId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http://') || trimmed.startsWith('https://') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YOUTUBE_HOSTS.has(host)) {
    return null;
  }

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    const id = parsed.pathname.replace(/^\/+/, '').split('/')[0] ?? '';
    return VIDEO_ID_REGEX.test(id) ? id : null;
  }

  const vParam = parsed.searchParams.get('v') ?? '';
  if (VIDEO_ID_REGEX.test(vParam)) {
    return vParam;
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length >= 2 && (segments[0] === 'embed' || segments[0] === 'shorts' || segments[0] === 'live')) {
    const id = segments[1] ?? '';
    return VIDEO_ID_REGEX.test(id) ? id : null;
  }

  return null;
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&amp;/g, '&');
}

/**
 * Parses YouTube timedtext XML caption tracks (classic <text> and srv3 <p>)
 * into clean readable paragraphs.
 */
export function parseCaptionXml(xml: string): string {
  const parts: string[] = [];

  const collectMatches = (regex: RegExp) => {
    let match: RegExpExecArray | null;
    while ((match = regex.exec(xml)) !== null) {
      const raw = match[1] ?? '';
      const cleaned = decodeHtmlEntities(raw.replace(/<[^>]+>/g, ' '))
        .replace(/\s+/g, ' ')
        .trim();
      if (cleaned) {
        parts.push(cleaned);
      }
    }
  };

  collectMatches(/<text\b[^>]*>([\s\S]*?)<\/text>/gi);
  if (parts.length === 0) {
    collectMatches(/<p\b[^>]*>([\s\S]*?)<\/p>/gi);
  }

  if (parts.length === 0) return '';

  // Group into readable sentence-sized chunks
  const paragraphs: string[] = [];
  let current = '';
  for (const part of parts) {
    const next = current ? `${current} ${part}` : part;
    if (next.length >= 420 && /[.!?]$/.test(part)) {
      paragraphs.push(next);
      current = '';
    } else if (next.length >= 650) {
      paragraphs.push(next);
      current = '';
    } else {
      current = next;
    }
  }
  if (current) paragraphs.push(current);
  return paragraphs.join('\n\n');
}
