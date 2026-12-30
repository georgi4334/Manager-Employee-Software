import type { NotificationItem } from '@intime/contracts';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { safeRedirectPath } from '@/features/auth/redirect';
import {
  fetchNotifications,
  fetchPreferences,
  fetchUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
  markNotificationUnread,
  notificationKeys,
  updatePreference,
  type NotificationFilter,
} from './api';
import { notificationHref } from './link';
import { useOwnUnreadStore } from './own-unread.store';

/** The bell checks once a minute, only while the tab is visible, and again when the user returns to it. */
export const UNREAD_POLL_MS = 60_000;

export function useUnreadCount() {
  return useQuery({
    queryKey: notificationKeys.unreadCount,
    queryFn: fetchUnreadCount,
    refetchInterval: UNREAD_POLL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
    // The badge is a convenience: a failing request must not spam retries or show errors.
    retry: false,
  });
}

/**
 * The unread count and what is new since the page was opened: `id` grows with every arrival, `added` says how many
 * came. The first answer is not news, and neither is something the person marked unread themselves.
 */
export function useArrivals() {
  const { data: unread } = useUnreadCount();
  const own = useOwnUnreadStore((state) => state.marked);
  const [seen, setSeen] = useState<{ unread: number; own: number }>();
  const [news, setNews] = useState({ id: 0, added: 0 });
  if (unread !== undefined && unread !== seen?.unread) {
    setSeen({ unread, own });
    const added = seen ? unread - seen.unread - (own - seen.own) : 0;
    if (added > 0) setNews({ id: news.id + 1, added });
  }
  return { unread: unread ?? 0, news };
}

export function useNotifications(filter: NotificationFilter = 'all') {
  return useInfiniteQuery({
    queryKey: notificationKeys.list(filter),
    queryFn: ({ pageParam }) => fetchNotifications(filter, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    retry: false,
  });
}

function useRefreshNotifications() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: notificationKeys.all });
}

function useSetRead() {
  const refresh = useRefreshNotifications();
  const countOwn = useOwnUnreadStore((state) => state.add);
  return useMutation({
    mutationFn: ({ id, read }: { id: string; read: boolean }) =>
      read ? markNotificationRead(id) : markNotificationUnread(id),
    onMutate: ({ read }) => {
      if (!read) countOwn(1);
    },
    onError: (_error, { read }) => {
      if (!read) countOwn(-1);
    },
    onSuccess: refresh,
  });
}

function useMarkAllRead() {
  const refresh = useRefreshNotifications();
  return useMutation({ mutationFn: markAllNotificationsRead, onSuccess: refresh });
}

export function usePreferences() {
  return useQuery({
    queryKey: notificationKeys.preferences,
    queryFn: fetchPreferences,
    retry: false,
  });
}

export function useUpdatePreference() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: updatePreference,
    onSuccess: () => client.invalidateQueries({ queryKey: notificationKeys.preferences }),
  });
}

/** What a person can do with notifications, the same in the drop-down, on the page and on the dashboard. */
export function useNotificationActions() {
  const navigate = useNavigate();
  const setRead = useSetRead();
  const markAll = useMarkAllRead();
  return {
    /** Marks it read and follows its link (same-site paths only). */
    open: (item: NotificationItem) => {
      if (!item.readAt) setRead.mutate({ id: item.id, read: true });
      void navigate(safeRedirectPath(notificationHref(item), '/notifications'));
    },
    setRead: (id: string, read: boolean) => setRead.mutate({ id, read }),
    /** The one being switched right now and the state it is switched to. */
    switching: setRead.isPending ? setRead.variables : undefined,
    markAllRead: () => markAll.mutate(),
    markingAll: markAll.isPending,
    error: setRead.error ?? markAll.error,
  };
}
export type NotificationActions = ReturnType<typeof useNotificationActions>;
