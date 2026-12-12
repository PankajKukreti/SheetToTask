import { type ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';

// Task text = title on line 1, then optional notes / links below
export function splitTitleAndDetail(raw: string): { title: string; detail: string } {
  const idx = raw.indexOf('\n');
  if (idx === -1) return { title: raw, detail: '' };
  return {
    title: raw.slice(0, idx),
    detail: raw.slice(idx + 1).trim(),
  };
}

export function extractLinkAndNotes(detail: string): { link: string; notes: string } {
  if (!detail) return { link: '', notes: '' };
  const lines = detail.split('\n');
  const firstLine = lines[0].trim();
  if (/^https?:\/\/\S+$/i.test(firstLine)) {
    return {
      link: firstLine,
      notes: lines.slice(1).join('\n').trim(),
    };
  }
  return { link: '', notes: detail };
}

export function extractUrls(text: string): string[] {
  return text.match(/https?:\/\/[^\s]+/gi) || [];
}

/** Highlights every matching search phrase in warm yellow/bold like Google search. */
export function highlightMatch(text: string, query: string): ReactNode {
  const q = query.trim();
  if (!q || !text) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(re);
  if (parts.length === 1) return text;
  const lowerQ = q.toLowerCase();
  return parts.map((part, idx) =>
    part.toLowerCase() === lowerQ ? (
      <mark
        key={idx}
        className="bg-[var(--warn)]/35 text-[var(--fg)] font-semibold rounded px-0.5"
      >
        {part}
      </mark>
    ) : (
      part
    )
  );
}

export function renderTextWithLinks(text: string): ReactNode {
  if (!text) return null;
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((part, i) => {
    if (/^https?:\/\/[^\s]+/i.test(part)) {
      return (
        <a
          key={i}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 text-[var(--c1)] underline underline-offset-2 hover:opacity-80 break-all"
        >
          <span>{part}</span>
          <ExternalLink className="w-3 h-3 inline shrink-0" />
        </a>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

export function renderDetailWithLinks(detail: string) {
  if (!detail) return null;
  return (
    <p className="mt-1 text-xs text-[var(--mut)] leading-relaxed whitespace-pre-wrap break-words">
      {renderTextWithLinks(detail)}
    </p>
  );
}


