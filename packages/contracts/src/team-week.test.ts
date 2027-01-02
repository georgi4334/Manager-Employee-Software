import { describe, expect, it } from 'vitest';
import {
  countDay,
  plannedDay,
  plannedDayRequestSchema,
  teamWeekQuerySchema,
  teamWeekRange,
  usualWeekRequestSchema,
  type PlannedDayInput,
} from './team-week.js';

const day = (input: Partial<PlannedDayInput> = {}) =>
  plannedDay({
    works: true,
    leave: 'none',
    holiday: 'none',
    changed: null,
    usual: 'office',
    ...input,
  });

describe('plannedDay', () => {
  it('is the usual place, unless that day was changed', () => {
    expect(day()).toEqual({ state: 'office', half: false });
    expect(day({ changed: 'remote' })).toEqual({ state: 'remote', half: false });
    expect(day({ usual: null, changed: 'field' })).toEqual({ state: 'field', half: false });
    expect(day({ usual: null })).toEqual({ state: 'unset', half: false });
  });

  it('gives the same answer for every reason to be away', () => {
    const reasons: Partial<PlannedDayInput>[] = [
      { works: false },
      { leave: 'full' },
      { holiday: 'full' },
      { leave: 'half', holiday: 'half' },
      { works: false, leave: 'half' },
      { leave: 'full', changed: 'office' },
    ];
    for (const reason of reasons) expect(day(reason)).toEqual({ state: 'away', half: false });
  });

  it('keeps the place on a half day', () => {
    expect(day({ leave: 'half' })).toEqual({ state: 'office', half: true });
    expect(day({ holiday: 'half', changed: 'remote' })).toEqual({ state: 'remote', half: true });
    expect(day({ leave: 'half', usual: null })).toEqual({ state: 'unset', half: true });
  });
});

describe('teamWeekRange', () => {
  it('goes from this Monday to the Sunday four weeks later, also on a Sunday', () => {
    const range = { from: '2026-12-28', to: '2027-01-31' };
    expect(teamWeekRange('2026-12-28')).toEqual(range);
    expect(teamWeekRange('2027-01-03')).toEqual(range);
    expect(teamWeekRange('2027-01-04').from).toBe('2027-01-04');
  });
});

describe('countDay', () => {
  it('counts every state', () => {
    expect(countDay('2027-01-04', ['office', 'away', 'office', 'unset'])).toEqual({
      date: '2027-01-04',
      office: 2,
      remote: 0,
      field: 0,
      away: 1,
      unset: 1,
    });
  });
});

describe('requests', () => {
  it('takes seven places for the usual week', () => {
    const places = ['office', 'remote', null, 'field', 'office', null, null];
    expect(usualWeekRequestSchema.parse({ places })).toEqual({ places });
    for (const bad of [
      {},
      { places: places.slice(1) },
      { places: [...places, null] },
      { places: places.map(() => 'away') },
      { places: places.map(() => 'none') },
      { places, employeeId: 'x' },
    ]) {
      expect(usualWeekRequestSchema.safeParse(bad).success).toBe(false);
    }
  });

  it('takes a place or null for one day, never that somebody is away', () => {
    expect(plannedDayRequestSchema.safeParse({ place: 'remote' }).success).toBe(true);
    expect(plannedDayRequestSchema.safeParse({ place: null }).success).toBe(true);
    for (const bad of [{}, { place: 'away' }, { place: 'sick' }, { place: '' }]) {
      expect(plannedDayRequestSchema.safeParse(bad).success).toBe(false);
    }
  });

  it('asks for a week by its Monday, a page at a time', () => {
    expect(teamWeekQuerySchema.parse({})).toEqual({ skip: 0, take: 20 });
    expect(teamWeekQuerySchema.parse({ from: '2027-01-04', skip: '20', take: '50' })).toEqual({
      from: '2027-01-04',
      skip: 20,
      take: 50,
    });
    for (const bad of [
      { from: '2027-01-05' },
      { from: 'monday' },
      { skip: '-1' },
      { take: '0' },
      { take: '51' },
      { employeeId: 'x' },
    ]) {
      expect(teamWeekQuerySchema.safeParse(bad).success).toBe(false);
    }
  });
});
