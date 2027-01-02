import { isNotificationType, NOTIFICATION_TYPES, type NotificationItem } from '@intime/contracts';
import { paths } from '@/config/paths';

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
  const valid = checked.data as Record<string, string | undefined>;
  const item = (page: { getHref: (id: string) => string }, id?: string) =>
    id ? page.getHref(id) : link;
  switch (type) {
    case 'checklist.assigned':
    case 'checklist.due':
      return item(paths.checklists.detail, valid.checklistId);
    case 'goal.assigned':
      return item(paths.goals.detail, valid.goalId);
    case 'one_on_one.changed':
    case 'one_on_one.reminder':
      return item(paths.oneOnOnes.detail, valid.meetingId);
    case 'project.assigned':
      return item(paths.projects.detail, valid.projectId);
    case 'review.released':
      return item(paths.reviews.detail, valid.reviewId);
    case 'task.assigned':
      // those from before ADR 0053 only know its reference
      return valid.taskId
        ? paths.tasks.getHref({ task: valid.taskId })
        : paths.tasks.getHref({ project: valid.projectId ?? '', q: valid.taskKey ?? '' });
    case 'task.commented':
    case 'task.mentioned':
      return `${paths.tasks.getHref({ task: valid.taskId ?? '' })}#comments`;
    case 'calendar.invited':
    case 'calendar.response':
    case 'calendar.changed':
    case 'calendar.reminder':
      return valid.date ? paths.calendar.getHref({ view: 'day', date: valid.date }) : link;
    default:
      return link;
  }
}
