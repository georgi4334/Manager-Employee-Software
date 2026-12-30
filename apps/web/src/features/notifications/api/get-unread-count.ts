import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useOwnUnreadStore } from '../stores/own-unread.store';
import { notificationKeys } from './keys';

/** The bell checks once a minute, only while the tab is visible, and again when the user returns to it. */
export const UNREAD_POLL_MS = 60_000;

export const getUnreadCount = async () =>
  (await apiRequest<{ unreadCount: number }>('/notifications/unread-count')).unreadCount;

export const getUnreadCountQueryOptions = () =>
  queryOptions({
    queryKey: notificationKeys.unreadCount,
    // With how many of them this person marked unread by then: both must be of the same moment (see useArrivals).
    queryFn: async () => {
      const unread = await getUnreadCount();
      return { unread, own: useOwnUnreadStore.getState().marked };
    },
    refetchInterval: UNREAD_POLL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
    // The badge is a convenience: a failing request must not spam retries or show errors.
    retry: false,
  });

export const useUnreadCount = () => useQuery(getUnreadCountQueryOptions()).data?.unread;
