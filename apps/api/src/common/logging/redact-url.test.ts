import { describe, expect, it } from 'vitest';
import { redactUrl } from './redact-url.js';

describe('redactUrl', () => {
  it('masks secret query parameters', () => {
    expect(redactUrl('/api/v1/auth/google/callback?code=4/abc&state=xyz')).toBe(
      '/api/v1/auth/google/callback?code=%5Bredacted%5D&state=%5Bredacted%5D',
    );
    expect(redactUrl('/x?TOKEN=secret&page=2')).toBe('/x?TOKEN=%5Bredacted%5D&page=2');
  });

  it('masks repeated parameters', () => {
    expect(redactUrl('/x?token=a&token=b')).not.toMatch(/=a|=b/);
  });

  it('masks the address of a calendar link, whatever follows it', () => {
    expect(redactUrl('/api/v1/calendar/feed/abc.ics')).toBe('/api/v1/calendar/feed/[redacted]');
    expect(redactUrl('/api/v1/calendar/feed/abc/def?token=x&a=1')).toBe(
      '/api/v1/calendar/feed/[redacted]?token=%5Bredacted%5D&a=1',
    );
    expect(redactUrl('/api/v1/CALENDAR/Feed/abc')).toBe('/api/v1/CALENDAR/Feed/[redacted]');
  });

  it('leaves harmless URLs untouched', () => {
    expect(redactUrl('/api/v1/calendar/links/42')).toBe('/api/v1/calendar/links/42');
    expect(redactUrl('/api/v1/auth/me')).toBe('/api/v1/auth/me');
    expect(redactUrl('/api/v1/employees?page=2&sort=name')).toBe(
      '/api/v1/employees?page=2&sort=name',
    );
    expect(redactUrl('/api/v1/auth/google/start?workspace=acme')).toBe(
      '/api/v1/auth/google/start?workspace=acme',
    );
  });
});
