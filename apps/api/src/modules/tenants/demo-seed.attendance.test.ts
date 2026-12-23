import { describe, expect, it } from 'vitest';
import { staleCheckOut } from './demo-seed.attendance.js';

const zone = 'Europe/Sofia'; // UTC+2 in December

describe('demo seed: closing a record left open on an earlier day', () => {
  it('gives a morning check-in an 8-hour day', () => {
    const checkIn = new Date('2026-12-22T06:20:00Z'); // 08:20 local
    expect(staleCheckOut(checkIn, '2026-12-22', zone).toISOString()).toBe(
      '2026-12-22T14:20:00.000Z',
    );
  });

  it('stops at 23:59 of the record day for a late check-in', () => {
    const checkIn = new Date('2026-12-22T18:00:00Z'); // 20:00 local
    expect(staleCheckOut(checkIn, '2026-12-22', zone).toISOString()).toBe(
      '2026-12-22T21:59:00.000Z',
    );
  });

  it('always ends after the check-in, also at the very end of the day', () => {
    const checkIn = new Date('2026-12-22T21:59:00Z'); // 23:59 local
    expect(staleCheckOut(checkIn, '2026-12-22', zone).toISOString()).toBe(
      '2026-12-22T22:00:00.000Z',
    );
  });

  it('uses the workspace time zone, not UTC', () => {
    const checkIn = new Date('2026-12-22T20:00:00Z');
    expect(staleCheckOut(checkIn, '2026-12-22', 'UTC').toISOString()).toBe(
      '2026-12-22T23:59:00.000Z',
    );
    expect(staleCheckOut(checkIn, '2026-12-22', 'America/New_York').toISOString()).toBe(
      '2026-12-23T04:00:00.000Z',
    );
  });
});
