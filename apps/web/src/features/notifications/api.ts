import type {
  NotificationList,
  NotificationPreference,
  UpdateNotificationPreference,
} from '@intime/contracts';
import { apiRequest } from '@/shared/api/client';

export type NotificationFilter = 'all' | 'unread';

/** Everything under "notifications" is user data: signing out removes it (see clearSession). */
export const notificationKeys = {
  all: ['notifications'] as const,
  list: (filter: NotificationFilter) => ['notifications', 'list', filter] as const,
  unreadCount: ['notifications', 'unread-count'] as const,
  setRead: ['notifications', 'set-read'] as const,
  preferences: ['notifications', 'preferences'] as const,
};

export const PAGE_SIZE = 20;

export const fetchNotifications = (filter: NotificationFilter, before?: string) =>
  apiRequest<NotificationList>(
    `/notifications?limit=${PAGE_SIZE}${filter === 'unread' ? '&unreadOnly=true' : ''}${before ? `&before=${before}` : ''}`,
  );

export const fetchUnreadCount = async () =>
  (await apiRequest<{ unreadCount: number }>('/notifications/unread-count')).unreadCount;

export const markNotificationRead = (id: string) =>
  apiRequest(`/notifications/${id}/read`, { method: 'POST' });

export const markNotificationUnread = (id: string) =>
  apiRequest(`/notifications/${id}/unread`, { method: 'POST' });

export const markAllNotificationsRead = () =>
  apiRequest<{ updated: number }>('/notifications/read-all', { method: 'POST' });

export const fetchPreferences = () =>
  apiRequest<NotificationPreference[]>('/notifications/preferences');

export const updatePreference = (body: UpdateNotificationPreference) =>
  apiRequest<NotificationPreference>('/notifications/preferences', { method: 'PUT', body });
