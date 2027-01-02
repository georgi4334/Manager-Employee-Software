import { describe, expect, it } from 'vitest';
import { foldLine, icsFile, icsText, type IcsEntry } from './ics.js';

const entry = (over: Partial<IcsEntry> = {}): IcsEntry => ({
  uid: 'event-1',
  title: 'Planning',
  when: { start: new Date('2027-03-01T07:00:00Z'), end: new Date('2027-03-01T08:30:00Z') },
  busy: true,
  url: 'https://app.acme.eu/calendar',
  ...over,
});
const NOW = new Date('2027-01-02T10:15:30.123Z');
/** The lines as another calendar reads them: folded ones put together again. */
const linesOf = (file: string): string[] => file.replaceAll('\r\n ', '').split('\r\n');

describe('icsText', () => {
  it('escapes what has a meaning in the format', () => {
    expect(icsText('Lunch, then; C:\\work')).toBe('Lunch\\, then\\; C:\\\\work');
  });

  it('keeps line breaks as text and drops control characters', () => {
    expect(icsText('a\r\nb\nc\rd')).toBe('a\\nb\\nc\\nd');
    expect(icsText('a\u2028b\u2029c\u0085d\u000be\u000cf')).toBe('a\\nb\\nc\\nd\\ne\\nf');
    expect(icsText('a\u0000b\tc\u007fd')).toBe('a b c d');
  });

  it('leaves letters of other languages and emoji alone', () => {
    expect(icsText('Среща 🎉 für Grüße')).toBe('Среща 🎉 für Grüße');
  });
});

describe('foldLine', () => {
  it('leaves a line of 75 bytes alone and folds one of 76', () => {
    expect(foldLine('a'.repeat(75))).toBe('a'.repeat(75));
    expect(foldLine('a'.repeat(76))).toBe(`${'a'.repeat(75)}\r\n a`);
  });

  it.each(['Среща с клиента за новия договор '.repeat(8), '🎉👩‍💻'.repeat(30), 'ü'.repeat(200)])(
    'never cuts a letter in half and loses nothing: %s',
    (text) => {
      const folded = foldLine(`SUMMARY:${text}`);
      for (const line of folded.split('\r\n')) {
        expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
        expect(line).not.toContain('\ufffd');
        // The bytes of one line alone are still whole letters.
        expect(Buffer.from(line).toString()).toBe(line);
      }
      expect(folded.replaceAll('\r\n ', '')).toBe(`SUMMARY:${text}`);
    },
  );
});

describe('icsFile', () => {
  it('writes an empty calendar', () => {
    const file = icsFile([], NOW);
    expect(file.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(file.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(file).not.toContain('VEVENT');
    // Every line ends the way the format wants it.
    expect(file.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/);
  });

  it('writes times in UTC and the place', () => {
    const lines = linesOf(icsFile([entry({ location: 'Room 2, Sofia' })], NOW));
    expect(lines).toEqual(
      expect.arrayContaining([
        'DTSTAMP:20270102T101530Z',
        'DTSTART:20270301T070000Z',
        'DTEND:20270301T083000Z',
        'SUMMARY:Planning',
        'LOCATION:Room 2\\, Sofia',
        'STATUS:CONFIRMED',
        'TRANSP:OPAQUE',
      ]),
    );
  });

  it('ends whole days on the day after', () => {
    const lines = linesOf(
      icsFile([entry({ when: { first: '2027-12-30', last: '2027-12-31' }, busy: false })], NOW),
    );
    expect(lines).toContain('DTSTART;VALUE=DATE:20271230');
    expect(lines).toContain('DTEND;VALUE=DATE:20280101');
    expect(lines).toContain('TRANSP:TRANSPARENT');
  });

  it('marks an invitation without an answer, and leaves out an empty place', () => {
    const file = icsFile([entry({ tentative: true, location: null })], NOW);
    expect(file).toContain('STATUS:TENTATIVE');
    expect(file).not.toContain('LOCATION');
  });

  it('does not let a title or place add lines of its own', () => {
    const evil = 'Lunch\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nSUMMARY:Fake\u2028ATTENDEE:x';
    const lines = linesOf(icsFile([entry({ title: evil, location: evil })], NOW));
    expect(lines.filter((line) => line === 'BEGIN:VEVENT')).toHaveLength(1);
    expect(lines.filter((line) => line.startsWith('SUMMARY'))).toHaveLength(1);
    expect(lines.some((line) => line.startsWith('ATTENDEE'))).toBe(false);
  });
});
