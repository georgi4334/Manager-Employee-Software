import { isNotificationType, NOTIFICATION_TYPES, type NotificationItem } from '@intime/contracts';

/**
 * Where a notification leads: the item itself where its parameters name one, else the link the server stored
 * (the page of the feature). Parameters are checked against the catalog first, so an id is always an id.
 */
export function notificationHref({
  type,
  params,
  link,
}: Pick<NotificationItem, 'type' | 'params' | 'link'>): string {
  if (!isNotificationType(type)) return link;
  const checked = NOTIFICATION_TYPES[type].params.safeParse(params);
  if (!checked.success) return link;
  const valid = checked.data as Record<string, string>;
  switch (type) {
    case 'checklist.assigned':
    case 'checklist.due':
      return `/checklists/${valid.checklistId}`;
    case 'goal.assigned':
      return `/goals/${valid.goalId}`;
    case 'one_on_one.changed':
      return `/one-on-ones/${valid.meetingId}`;
    case 'project.assigned':
      return `/projects/${valid.projectId}`;
    case 'review.released':
      return `/reviews/${valid.reviewId}`;
    case 'task.assigned':
      return `/tasks?${new URLSearchParams({ project: valid.projectId ?? '', q: valid.taskKey ?? '' })}`;
    case 'calendar.invited':
    case 'calendar.response':
    case 'calendar.changed':
    case 'calendar.reminder':
      return `/calendar?view=day&date=${valid.date}`;
    default:
      return link;
  }
}
