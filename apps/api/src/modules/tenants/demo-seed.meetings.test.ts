import { eachDay, isWeekend } from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { DEMO_MEETINGS, demoMeetingDay } from './demo-seed.meetings.js';

describe('demoMeetingDay', () => {
  it('moves a planned meeting on from a weekend, and a past one back', () => {
    expect(demoMeetingDay('2027-01-01', 1)).toBe('2027-01-04'); // Saturday -> Monday
    expect(demoMeetingDay('2027-01-04', -1)).toBe('2027-01-01'); // Sunday -> Friday
    expect(demoMeetingDay('2027-01-04', 2)).toBe('2027-01-06');
  });

  it('keeps past meetings in the past and planned ones ahead, on any day of the week', () => {
    for (const today of eachDay('2027-01-04', '2027-01-10')) {
      for (const plan of DEMO_MEETINGS) {
        const day = demoMeetingDay(today, plan.day);
        expect(isWeekend(day)).toBe(false);
        expect(day < today).toBe(plan.day < 0);
      }
    }
  });
});
