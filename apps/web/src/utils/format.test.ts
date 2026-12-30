import { describe, expect, it } from 'vitest';
import { formatCountry, formatDayRange } from './format';

describe('formatDayRange', () => {
  const plain = (text: string) => text.replace(/[\u2009\u202f\u00a0]/g, ' ');
  it('writes what both dates share only once, in the language', () => {
    expect(plain(formatDayRange('2027-01-04', '2027-01-08', 'en'))).toMatch(/^4 ?– ?8 Jan 2027$/);
    expect(plain(formatDayRange('2026-12-28', '2027-01-08', 'en'))).toMatch(
      /^28 Dec 2026 ?– ?8 Jan 2027$/,
    );
    expect(plain(formatDayRange('2027-01-04', '2027-01-08', 'de'))).toMatch(
      /^0?4\. ?– ?0?8\.0?1\.2027$/,
    );
  });
  it('is one date for a single day', () => {
    expect(formatDayRange('2027-01-04', '2027-01-04', 'en')).toBe('4 Jan 2027');
  });
  it.each([
    ['nope', '2027-01-04'],
    ['2027-01-04', ''],
  ])('is empty for an invalid date (%s, %s)', (from, to) => {
    expect(formatDayRange(from, to, 'en')).toBe('');
  });
});

describe('formatCountry', () => {
  it('names countries in the language and keeps what has no name', () => {
    expect(formatCountry('DE', 'en')).toBe('Germany');
    expect(formatCountry('DE', 'de')).toBe('Deutschland');
    expect(formatCountry('not a code', 'en')).toBe('not a code');
  });
});
