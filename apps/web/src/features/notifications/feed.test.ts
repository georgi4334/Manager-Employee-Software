import type { NotificationItem } from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { countByArea, groupByDay, notificationArea } from './feed';

const item = (id: string, type: string, createdAt: string): NotificationItem => ({
  id,
  type,
  params: {},
  link: '/',
  readAt: null,
  createdAt,
});

describe('notification feed', () => {
  it('finds the area from the type prefix', () => {
    expect(notificationArea('leave.approved')).toBe('leave');
    expect(notificationArea('one_on_one.changed')).toBe('one_on_one');
    expect(notificationArea('something.new')).toBe('other');
  });

  it('groups by the local day: late evening UTC is already tomorrow in Sofia', () => {
    const groups = groupByDay(
      [
        item('a', 'leave.approved', '2026-12-21T22:30:00Z'),
        item('b', 'task.assigned', '2026-12-21T10:00:00Z'),
        item('c', 'goal.assigned', '2026-12-18T10:00:00Z'),
      ],
      '2026-12-22',
      'Europe/Sofia',
    );
    expect(groups.map((g) => [g.group, g.items.map((i) => i.id)])).toEqual([
      ['today', ['a']],
      ['yesterday', ['b']],
      ['earlier', ['c']],
    ]);
  });

  it('counts per area since a moment, most first', () => {
    const counts = countByArea(
      [
        item('a', 'leave.approved', '2026-12-21T10:00:00Z'),
        item('b', 'leave.requested', '2026-12-20T10:00:00Z'),
        item('c', 'task.assigned', '2026-12-19T10:00:00Z'),
        item('d', 'task.assigned', '2026-11-01T10:00:00Z'),
      ],
      new Date('2026-12-08T00:00:00Z'),
    );
    expect(counts).toEqual([
      { area: 'leave', count: 2 },
      { area: 'task', count: 1 },
    ]);
  });
});
