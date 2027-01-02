export type TextPart = { text: string } | { text: string; href: string };

const ADDRESS = /\bhttps?:\/\/[^\s<>"“”]+/gi;
const BRACKETS: Record<string, string> = { ')': '(', ']': '[', '}': '{' };

/** An address without what belongs to the sentence around it: a full stop, a comma, the bracket it stands in. */
function trimmed(address: string): string {
  let end = address.length;
  for (; end > 0; end--) {
    const last = address[end - 1]!;
    if (/[.,;:!?'’*_]/.test(last)) continue;
    const opening = BRACKETS[last];
    if (!opening) break;
    const body = address.slice(0, end);
    if (body.split(opening).length >= body.split(last).length) break; // it was opened inside the address
  }
  return address.slice(0, end);
}

/** The web address a browser would open, or null: only http and https, with a host. */
function safeHref(address: string): string | null {
  try {
    const url = new URL(address);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

/** Plain text as the text and the web addresses it is made of. */
export function linkParts(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let from = 0;
  for (const match of text.matchAll(ADDRESS)) {
    const address = trimmed(match[0]);
    const href = safeHref(address);
    if (!href) continue;
    if (match.index > from) parts.push({ text: text.slice(from, match.index) });
    parts.push({ text: address, href });
    from = match.index + address.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from) });
  return parts;
}
