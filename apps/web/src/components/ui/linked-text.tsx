import { Fragment } from 'react';
import { linkParts } from '@/utils/link-parts';

/**
 * Plain text somebody wrote, with its web addresses as links in a new tab (docs/adr/0053-comments-on-tasks.md). It is
 * built from elements, never inserted as HTML; line breaks are up to the `whitespace` class of the parent.
 */
export function LinkedText({ text }: { text: string }) {
  return linkParts(text).map((part, index) =>
    'href' in part ? (
      <a
        key={index}
        href={part.href}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-primary underline underline-offset-2 [overflow-wrap:anywhere]"
      >
        {part.text}
      </a>
    ) : (
      <Fragment key={index}>{part.text}</Fragment>
    ),
  );
}
