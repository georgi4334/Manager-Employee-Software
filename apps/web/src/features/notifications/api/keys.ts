export type NotificationFilter = 'all' | 'unread';

/** Everything under "notifications" is user data: signing out removes it (see clearSession). */
export const notificationKeys = {
  all: ['notifications'] as const,
  list: (filter: NotificationFilter) => ['notifications', 'list', filter] as const,
  unreadCount: ['notifications', 'unread-count'] as const,
  setRead: ['notifications', 'set-read'] as const,
  preferences: ['notifications', 'preferences'] as const,
};
