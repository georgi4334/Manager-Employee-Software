import { describe, expect, it } from 'vitest';
import { formatCountry, formatRelative } from './format';

describe('formatRelative', () => {
  const now = new Date('2026-12-22T12:00:00Z');
  it('picks the largest fitting unit, in the language', () => {
    expect(formatRelative('2026-12-22T10:00:00Z', 'en', now)).toMatch(/^2 hr\.? ago$/);
    expect(formatRelative('2026-12-21T12:00:00Z', 'en', now)).toBe('yesterday');
    expect(formatRelative('2026-12-22T11:59:30Z', 'en', now)).toMatch(/^30 sec\.? ago$/);
    expect(formatRelative('2026-12-22T10:00:00Z', 'de', now)).toMatch(/^vor 2 Std\.?$/);
  });
  it('is empty for an invalid date', () => {
    expect(formatRelative('nope', 'en', now)).toBe('');
  });
});

describe('formatCountry', () => {
  it('names countries in the language and keeps what has no name', () => {
    expect(formatCountry('DE', 'en')).toBe('Germany');
    expect(formatCountry('DE', 'de')).toBe('Deutschland');
    expect(formatCountry('not a code', 'en')).toBe('not a code');
  });
});
