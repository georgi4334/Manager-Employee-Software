import { todayIn, addDays, type NotificationItem } from '@intime/contracts';

/** The area of a notification, from its type prefix (`leave.approved` → `leave`); unknown prefixes are `other`. */
export const NOTIFICATION_AREAS = [
  'leave',
  'attendance',
  'time',
  'timesheet',
  'task',
  'project',
  'calendar',
  'goal',
  'review',
  'feedback',
  'one_on_one',
  'checklist',
  'request',
  'account',
] as const;
export type NotificationArea = (typeof NOTIFICATION_AREAS)[number] | 'other';

export function notificationArea(type: string): NotificationArea {
  const prefix = type.split('.')[0] ?? '';
  return (NOTIFICATION_AREAS as readonly string[]).includes(prefix)
    ? (prefix as NotificationArea)
    : 'other';
}

export type DayGroup = 'today' | 'yesterday' | 'earlier';

/** Items under Today / Yesterday / Earlier by their local day, newest first as given; empty groups are left out. */
export function groupByDay(
  items: readonly NotificationItem[],
  today: string,
  timeZone: string,
): { group: DayGroup; items: NotificationItem[] }[] {
  const yesterday = addDays(today, -1);
  const groups: Record<DayGroup, NotificationItem[]> = { today: [], yesterday: [], earlier: [] };
  for (const item of items) {
    const day = todayIn(timeZone, new Date(item.createdAt));
    groups[day >= today ? 'today' : day === yesterday ? 'yesterday' : 'earlier'].push(item);
  }
  return (['today', 'yesterday', 'earlier'] as const)
    .filter((g) => groups[g].length > 0)
    .map((group) => ({ group, items: groups[group] }));
}

/** Notifications per area since `from` (an instant), most first. */
export function countByArea(
  items: readonly NotificationItem[],
  from: Date,
): { area: NotificationArea; count: number }[] {
  const counts = new Map<NotificationArea, number>();
  for (const item of items) {
    if (new Date(item.createdAt) < from) continue;
    const area = notificationArea(item.type);
    counts.set(area, (counts.get(area) ?? 0) + 1);
  }
  return [...counts].map(([area, count]) => ({ area, count })).sort((a, b) => b.count - a.count);
}
