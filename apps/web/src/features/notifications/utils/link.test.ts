import {
  NOTIFICATION_TYPES,
  NOTIFICATION_TYPE_KEYS,
  type NotificationType,
} from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { notificationTone, type NotificationTone } from './appearance';
import { notificationHref } from './link';
import { SAMPLES } from './samples';

const ID = '0192f5a0-0000-7000-8000-000000000009';

/** Where each type leads; the rest keeps the page of the feature that the server stored. */
const EXACT: Partial<Record<NotificationType, string>> = {
  'checklist.assigned': `/checklists/${ID}`,
  'checklist.due': `/checklists/${ID}`,
  'goal.assigned': `/goals/${ID}`,
  'one_on_one.changed': `/one-on-ones/${ID}`,
  'one_on_one.reminder': `/one-on-ones/${ID}`,
  'project.assigned': `/projects/${ID}`,
  'review.released': `/reviews/${ID}`,
  'task.assigned': `/tasks?task=${ID}`,
  'task.commented': `/tasks?task=${ID}#comments`,
  'task.mentioned': `/tasks?task=${ID}#comments`,
  'calendar.invited': '/calendar?view=day&date=2026-11-02',
  'calendar.response': '/calendar?view=day&date=2026-11-02',
  'calendar.changed': '/calendar?view=day&date=2026-11-02',
  'calendar.reminder': '/calendar?view=day&date=2026-11-02',
};

describe('notificationHref', () => {
  it.each(NOTIFICATION_TYPE_KEYS)('%s leads to the item, or to the page of its feature', (type) => {
    const { link } = NOTIFICATION_TYPES[type];
    expect(notificationHref({ type, params: SAMPLES[type], link })).toBe(EXACT[type] ?? link);
  });

  it.each([
    ['nothing', {}],
    ['something that is not an id', { checklistId: '../../evil', count: 1 }],
    ['an address', { checklistId: '//evil.example', count: 1 }],
  ])('keeps the stored link when the parameters hold %s', (_what, params) => {
    expect(notificationHref({ type: 'checklist.assigned', params, link: '/checklists' })).toBe(
      '/checklists',
    );
  });

  it('writes a task reference safely into the address', () => {
    const params = { projectId: ID, taskKey: 'A&B=1#x' };
    expect(notificationHref({ type: 'task.assigned', params, link: '/tasks' })).toBe(
      `/tasks?project=${ID}&q=A%26B%3D1%23x`,
    );
  });

  it('keeps the stored link of a type this version does not know', () => {
    expect(notificationHref({ type: 'future.thing', params: { id: ID }, link: '/future' })).toBe(
      '/future',
    );
  });
});

describe('notificationTone', () => {
  it.each<[string, Record<string, unknown>, NotificationTone]>([
    ['leave.decided', { status: 'approved' }, 'success'],
    ['leave.decided', { status: 'rejected' }, 'danger'],
    ['leave.cancelled', { by: 'employee' }, 'danger'],
    ['leave.requested', {}, 'neutral'],
    ['timesheet.decided', { decision: 'approved' }, 'success'],
    ['timesheet.decided', { decision: 'rejected' }, 'danger'],
    ['calendar.response', { response: 'accepted' }, 'success'],
    ['calendar.response', { response: 'tentative' }, 'neutral'],
    ['calendar.response', { response: 'declined' }, 'danger'],
    ['calendar.changed', { action: 'updated' }, 'neutral'],
    ['calendar.changed', { action: 'cancelled' }, 'danger'],
    ['one_on_one.changed', { action: 'scheduled' }, 'neutral'],
    ['one_on_one.changed', { action: 'cancelled' }, 'danger'],
    ['attendance.reminder', {}, 'warning'],
    ['time.timer_reminder', {}, 'warning'],
    ['calendar.reminder', {}, 'warning'],
    ['checklist.due', {}, 'warning'],
    ['future.thing', {}, 'neutral'],
  ])('%s %o is %s', (type, params, tone) => {
    expect(notificationTone(type, params)).toBe(tone);
  });
});
