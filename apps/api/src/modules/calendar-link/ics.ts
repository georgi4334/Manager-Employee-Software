import { addDays } from '@intime/contracts';

// The iCalendar format (RFC 5545), as much of it as the calendar link needs (docs/adr/0054-calendar-link.md).

/** Whole days (`last` is the last one, as in InTime) or two instants. */
export type IcsWhen =
  { readonly first: string; readonly last: string } | { readonly start: Date; readonly end: Date };

export interface IcsEntry {
  /** Stays the same when the entry moves, so it moves in the other calendar too instead of appearing twice. */
  readonly uid: string;
  readonly title: string;
  readonly when: IcsWhen;
  readonly location?: string | null;
  /** Shown as busy; otherwise the time stays free. */
  readonly busy: boolean;
  /** An invitation without an answer. */
  readonly tentative?: boolean;
  /** The page in InTime. */
  readonly url: string;
}

const MAX_LINE_BYTES = 75;

/**
 * Text as the format wants it. Everything that ends a line becomes `\n` and other control characters go, so a title can
 * never add lines of its own.
 */
export function icsText(value: string): string {
  return (
    value
      .replace(/\r\n|[\r\n\v\f\u0085\u2028\u2029]/g, '\n')
      // eslint-disable-next-line no-control-regex -- control characters are what this is about
      .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, ' ')
      .replace(/[\\;,]/g, '\\$&')
      .replace(/\n/g, '\\n')
  );
}

/** A line of at most 75 bytes; the rest goes on below, after a space. A letter is never cut in half. */
export function foldLine(line: string): string {
  const parts: string[] = [];
  let part = '';
  let size = 0;
  for (const letter of line) {
    const bytes = Buffer.byteLength(letter);
    if (size + bytes > MAX_LINE_BYTES) {
      parts.push(part);
      part = '';
      size = 1; // the space in front of the next line counts
    }
    part += letter;
    size += bytes;
  }
  parts.push(part);
  return parts.join('\r\n ');
}

const dayValue = (date: string): string => date.replaceAll('-', '');
const instantValue = (at: Date): string =>
  at
    .toISOString()
    .replace(/\.\d{3}Z$/, 'Z')
    .replace(/[-:]/g, '');

function entryLines(entry: IcsEntry, stamp: string): string[] {
  const { when } = entry;
  return [
    'BEGIN:VEVENT',
    `UID:${icsText(entry.uid)}`,
    `DTSTAMP:${stamp}`,
    ...('first' in when
      ? [
          `DTSTART;VALUE=DATE:${dayValue(when.first)}`,
          // The end is the first day that is not part of it any more.
          `DTEND;VALUE=DATE:${dayValue(addDays(when.last, 1))}`,
        ]
      : [`DTSTART:${instantValue(when.start)}`, `DTEND:${instantValue(when.end)}`]),
    `SUMMARY:${icsText(entry.title)}`,
    ...(entry.location ? [`LOCATION:${icsText(entry.location)}`] : []),
    `STATUS:${entry.tentative ? 'TENTATIVE' : 'CONFIRMED'}`,
    `TRANSP:${entry.busy ? 'OPAQUE' : 'TRANSPARENT'}`,
    `URL:${entry.url}`,
    'END:VEVENT',
  ];
}

/** The whole file. `now` is when it was made. */
export function icsFile(entries: readonly IcsEntry[], now: Date): string {
  const stamp = instantValue(now);
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//InTime//Calendar link//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:InTime',
    // A wish only: Google and Outlook look when they want.
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
    ...entries.flatMap((entry) => entryLines(entry, stamp)),
    'END:VCALENDAR',
  ]
    .map((line) => `${foldLine(line)}\r\n`)
    .join('');
}
