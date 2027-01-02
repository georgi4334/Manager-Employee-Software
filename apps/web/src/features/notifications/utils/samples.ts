import type { NotificationType } from '@intime/contracts';

const ID = '0192f5a0-0000-7000-8000-000000000009';

/** Test data: one sample of every type in the catalog; a new type without one (and a text in the app) fails a test. */
export const SAMPLES: Record<NotificationType, Record<string, unknown>> = {
  'account.roles_changed': { roleNames: ['HR'] },
  'attendance.corrected': { date: '2026-10-26', action: 'updated' },
  'attendance.reminder': { date: '2026-10-26' },
  'attendance.auto_checked_out': { date: '2026-10-26', time: '16:00' },
  'project.assigned': { projectId: ID, projectName: 'Website' },
  'task.assigned': { projectId: ID, taskId: ID, taskKey: 'WEB-12' },
  'task.commented': { projectId: ID, taskId: ID, taskKey: 'WEB-12' },
  'task.mentioned': { projectId: ID, taskId: ID, taskKey: 'WEB-12' },
  'goal.assigned': { goalId: ID },
  'calendar.connected': { linkId: ID },
  'calendar.invited': { eventId: ID, date: '2026-11-02' },
  'calendar.response': { eventId: ID, date: '2026-11-02', response: 'accepted' },
  'calendar.reminder': { eventId: ID, date: '2026-11-02' },
  'calendar.changed': { eventId: ID, date: '2026-11-02', action: 'updated' },
  'feedback.received': { feedbackId: ID },
  'request.received': { requestId: ID },
  'request.updated': { requestId: ID },
  'checklist.assigned': { checklistId: ID, count: 2 },
  'checklist.due': { checklistId: ID, date: '2026-11-02' },
  'review.cycle_opened': { cycleId: ID },
  'review.released': { reviewId: ID },
  'one_on_one.changed': { meetingId: ID, date: '2026-11-02', action: 'rescheduled' },
  'one_on_one.reminder': { meetingId: ID, date: '2026-11-02' },
  'time.timer_reminder': { date: '2026-10-26' },
  'timesheet.decided': { weekStart: '2026-10-26', decision: 'approved' },
  'leave.requested': {
    requestId: ID,
    employeeName: 'Dan Test',
    startDate: '2026-11-02',
    endDate: '2026-11-06',
    days: 5,
    autoApproved: false,
  },
  'leave.decided': {
    requestId: ID,
    status: 'approved',
    startDate: '2026-11-02',
    endDate: '2026-11-06',
  },
  'leave.cancelled': {
    requestId: ID,
    employeeName: 'Dan Test',
    startDate: '2026-11-02',
    endDate: '2026-11-06',
    by: 'employee',
  },
};
