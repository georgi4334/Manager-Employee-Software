import type { AttendanceRecord } from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { liveMinutes, targetReachedAt } from './live';

const open = (date: string, checkInAt: string, startTime = '08:00') =>
  ({ date, checkInAt, startTime, open: true }) as unknown as AttendanceRecord;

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

describe('targetReachedAt', () => {
  const now = new Date('2026-12-23T09:00:00Z');
  const status = (minutes: number, startTime = '08:00', checkInAt = '2026-12-23T07:00:00Z') => ({
    today: '2026-12-23',
    minutes,
    open: open('2026-12-23', checkInAt, startTime),
  });

  it('adds what is left of the target to the open record, as an instant and on the workspace clock', () => {
    const reach = targetReachedAt(status(0), 480, now)!;
    expect(reach.at.toISOString()).toBe('2026-12-23T15:00:00.000Z');
    expect(reach.time).toBe('16:00');
    // finished records earlier today bring it forward
    const later = targetReachedAt(status(150, '13:30', '2026-12-23T12:30:00Z'), 480, now)!;
    expect(later.time).toBe('19:00');
    expect(later.at.toISOString()).toBe('2026-12-23T18:00:00.000Z');
  });

  it('has nothing to wait for without an open record today, on a day off or once reached', () => {
    expect(targetReachedAt({ today: '2026-12-23', minutes: 0, open: null }, 480, now)).toBeNull();
    expect(
      targetReachedAt({ ...status(0), open: open('2026-12-22', '2026-12-22T07:00:00Z') }, 480, now),
    ).toBeNull();
    expect(targetReachedAt(status(0), 0, now)).toBeNull();
    expect(targetReachedAt(status(480), 480, now)).toBeNull();
    expect(targetReachedAt(status(0), 480, new Date('2026-12-23T15:00:00Z'))).toBeNull();
  });

  it('gives up when the moment would fall after midnight', () => {
    expect(targetReachedAt(status(0, '18:00', '2026-12-23T17:00:00Z'), 480, now)).toBeNull();
    expect(targetReachedAt(status(0, '15:59', '2026-12-23T14:59:00Z'), 480, now)!.time).toBe(
      '23:59',
    );
  });
});

describe('liveMinutes with an auto check-out', () => {
  it('stops at the auto check-out moment', () => {
    const status = {
      today: '2026-12-23',
      minutes: 0,
      open: open('2026-12-23', '2026-12-23T07:00:00Z'),
      autoCheckout: { at: '2026-12-23T15:00:00Z', time: '16:00' },
    };
    expect(liveMinutes(status, new Date('2026-12-23T14:00:00Z'))).toBe(420);
    expect(liveMinutes(status, new Date('2026-12-23T18:00:00Z'))).toBe(480);
  });
});
