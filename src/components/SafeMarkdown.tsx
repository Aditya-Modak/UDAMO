import { Check, Copy } from 'lucide-react';
import { type ReactNode, useState } from 'react';

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="my-4 rounded-[var(--ud-radius-sm)] border border-[var(--ud-border)] bg-[var(--ud-surface-muted)] overflow-hidden">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-[var(--ud-border)]">
        <span className="text-xs font-medium text-[var(--ud-text-muted)] font-mono">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy code block"
          className="ud-btn-ghost inline-flex items-center gap-1.5 px-2 py-1 text-xs font-medium cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-4 overflow-x-auto text-xs sm:text-sm leading-relaxed text-[var(--ud-text)] ud-scrollbar">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function prettifyMath(raw: string): string {
  return raw
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\mathrm\{([^}]*)\}/g, '$1')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1 / $2)')
    .replace(/\\sqrt\{([^}]*)\}/g, '√($1)')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\div/g, '÷')
    .replace(/\\pm/g, '±')
    .replace(/\\leq?/g, '≤')
    .replace(/\\geq?/g, '≥')
    .replace(/\\neq?/g, '≠')
    .replace(/\\approx/g, '≈')
    .replace(/\\to|\\rightarrow/g, '→')
    .replace(/\^2\b/g, '²')
    .replace(/\^3\b/g, '³')
    .trim();
}

/**
 * Pure React inline markdown formatter. Never injects raw HTML or uses dangerouslySetInnerHTML.
 */
function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(`[^`]+`|\$\$[^$]+\$\$|\$[^$\n]+\$|\*\*[^*]+\*\*|__[^_]+__|\*(?!\s)[^*\n]*?(?<!\s)\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`${keyPrefix}-c-${idx++}`}
          className="px-1.5 py-0.5 rounded bg-[var(--ud-surface-muted)] border border-[var(--ud-border)] text-[0.88em] text-[var(--ud-text)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('$$') && token.endsWith('$$')) {
      nodes.push(
        <span
          key={`${keyPrefix}-dm-${idx++}`}
          className="inline-block my-1 px-2.5 py-1 rounded bg-[var(--ud-surface-muted)] font-mono text-[0.92em] text-[var(--ud-text)]"
        >
          {prettifyMath(token.slice(2, -2))}
        </span>
      );
    } else if (token.startsWith('$') && token.endsWith('$')) {
      nodes.push(
        <span
          key={`${keyPrefix}-im-${idx++}`}
          className="font-mono text-[0.92em] text-[var(--ud-text)]"
        >
          {prettifyMath(token.slice(1, -1))}
        </span>
      );
    } else if (
      (token.startsWith('**') && token.endsWith('**')) ||
      (token.startsWith('__') && token.endsWith('__'))
    ) {
      nodes.push(
        <strong
          key={`${keyPrefix}-b-${idx++}`}
          className="font-semibold text-[var(--ud-text)]"
        >
          {renderInline(token.slice(2, -2), `${keyPrefix}-bi-${idx}`)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={`${keyPrefix}-i-${idx++}`} className="italic">
          {renderInline(token.slice(1, -1), `${keyPrefix}-ii-${idx}`)}
        </em>
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

interface SafeMarkdownProps {
  content: string;
  className?: string;
}

export function SafeMarkdown({ content, className = '' }: SafeMarkdownProps) {
  const safeContent = content.replace(/\r\n/g, '\n');
  const lines = safeContent.split('\n');
  const blocks: ReactNode[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push(<CodeBlock key={`code-${i}`} language={lang} code={codeLines.join('\n')} />);
      continue;
    }

    // Horizontal rule
    if (/^[-*_]{3,}$/.test(trimmed)) {
      blocks.push(
        <hr key={`hr-${i}`} className="my-5 border-t border-[var(--ud-border)]" />
      );
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const headingClasses =
        level === 1
          ? 'text-xl font-bold mt-6 mb-2.5 text-[var(--ud-text)]'
          : level === 2
            ? 'text-lg font-semibold mt-6 mb-2 text-[var(--ud-text)]'
            : level === 3
              ? 'text-base font-semibold mt-5 mb-2 text-[var(--ud-primary)]'
              : 'text-sm font-semibold mt-4 mb-1.5 text-[var(--ud-text)]';
      blocks.push(
        <h3 key={`h-${i}`} className={headingClasses}>
          {renderInline(text, `h-${i}`)}
        </h3>
      );
      i += 1;
      continue;
    }

    // Markdown table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      /^\|?[\s:|-]+\|[\s:|-]+\|?$/.test(lines[i + 1].trim())
    ) {
      const parseRow = (rowLine: string) =>
        rowLine
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => cell.trim());

      const headers = parseRow(lines[i]);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().includes('|')) {
        rows.push(parseRow(lines[i]));
        i += 1;
      }

      blocks.push(
        <div
          key={`tbl-${i}`}
          className="my-4 overflow-x-auto rounded-[var(--ud-radius-sm)] border border-[var(--ud-border)]"
        >
          <table className="w-full text-left text-sm border-collapse">
            <thead className="bg-[var(--ud-surface-muted)]">
              <tr>
                {headers.map((h, hi) => (
                  <th
                    key={hi}
                    className="px-3.5 py-2.5 font-semibold text-[var(--ud-text)] border-b border-[var(--ud-border)]"
                  >
                    {renderInline(h, `th-${i}-${hi}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, ri) => (
                <tr key={ri} className="border-b last:border-b-0 border-[var(--ud-border)]">
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-3.5 py-2 text-[var(--ud-text)] align-top">
                      {renderInline(cell, `td-${i}-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`bq-${i}`}
          className="my-3.5 rounded-[var(--ud-radius-sm)] border border-[var(--ud-border)] bg-[var(--ud-highlight)] px-4 py-3 text-sm leading-relaxed text-[var(--ud-highlight-fg)]"
        >
          {quoteLines.map((ql, idx) => (
            <p key={idx} className={idx > 0 ? 'mt-1.5' : ''}>
              {renderInline(ql, `bq-${i}-${idx}`)}
            </p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul
          key={`ul-${i}`}
          className="my-3 space-y-1.5 pl-5 list-disc text-[var(--ud-text)] text-sm sm:text-[15px] leading-relaxed"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `ul-${i}-${idx}`)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol
          key={`ol-${i}`}
          className="my-3 space-y-2 pl-5 list-decimal text-[var(--ud-text)] text-sm sm:text-[15px] leading-relaxed"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `ol-${i}-${idx}`)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph (join consecutive plain text lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('>') &&
      !/^[-*+]\s+/.test(lines[i].trim()) &&
      !/^\d+[.)]\s+/.test(lines[i].trim()) &&
      !/^[-*_]{3,}$/.test(lines[i].trim()) &&
      !(
        lines[i].trim().includes('|') &&
        i + 1 < lines.length &&
        /^\|?[\s:|-]+\|[\s:|-]+\|?$/.test(lines[i + 1].trim())
      )
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }

    blocks.push(
      <p
        key={`p-${i}`}
        className="my-2.5 text-sm sm:text-[15px] leading-[1.7] text-[var(--ud-text)]"
      >
        {paraLines.map((pl, idx) => (
          <span key={idx}>
            {idx > 0 && <br />}
            {renderInline(pl, `p-${i}-${idx}`)}
          </span>
        ))}
      </p>
    );
  }

  return <div className={`ud-markdown break-words ${className}`}>{blocks}</div>;
}
