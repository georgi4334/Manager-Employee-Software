import type { AttendanceRecord } from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { liveMinutes } from './live';

const open = (date: string, checkInAt: string) =>
  ({ date, checkInAt, open: true }) as unknown as AttendanceRecord;

describe('liveMinutes', () => {
  it('adds the open record up to the moment the page is looked at', () => {
    const status = {
      today: '2026-12-23',
      minutes: 120,
      open: open('2026-12-23', '2026-12-23T07:00:00Z'),
    };
    expect(liveMinutes(status, new Date('2026-12-23T09:30:00Z'))).toBe(120 + 150);
    // two hours later the same data shows two hours more
    expect(liveMinutes(status, new Date('2026-12-23T11:30:00Z'))).toBe(120 + 270);
  });

  it('counts only finished records when nothing is open', () => {
    expect(liveMinutes({ today: '2026-12-23', minutes: 45, open: null }, new Date())).toBe(45);
  });

  it('never goes below the finished minutes nor past the 16-hour cap', () => {
    const status = {
      today: '2026-12-23',
      minutes: 0,
      open: open('2026-12-23', '2026-12-23T07:00:00Z'),
    };
    expect(liveMinutes(status, new Date('2026-12-23T06:00:00Z'))).toBe(0); // clock skew
    expect(liveMinutes(status, new Date('2026-12-24T07:00:00Z'))).toBe(16 * 60);
  });

  it('leaves an open record of an earlier day out of today', () => {
    const status = {
      today: '2026-12-23',
      minutes: 30,
      open: open('2026-12-22', '2026-12-22T20:00:00Z'),
    };
    expect(liveMinutes(status, new Date('2026-12-23T02:00:00Z'))).toBe(30);
  });
});
