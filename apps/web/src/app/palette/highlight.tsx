import type { ReactNode } from 'react';
import { matchRanges } from './match';

/** The label with the typed words in bold (`matchRanges`); plain when nothing matches. */
export function Highlight({ text, query }: { text: string; query: string }) {
  const ranges = matchRanges(query, text);
  if (ranges.length === 0) return <>{text}</>;
  const parts: ReactNode[] = [];
  let at = 0;
  for (const [start, end] of ranges) {
    if (start > at) parts.push(text.slice(at, start));
    parts.push(
      <mark key={start} className="bg-transparent font-bold text-foreground">
        {text.slice(start, end)}
      </mark>,
    );
    at = end;
  }
  if (at < text.length) parts.push(text.slice(at));
  return <>{parts}</>;
}
