import type { NotificationItem } from '@intime/contracts';
import {
  useInfiniteQuery,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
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

function useCount() {
  return useQuery({
    queryKey: notificationKeys.unreadCount,
    // With how many of them this person marked unread by then: both must be of the same moment (see useArrivals).
    queryFn: async () => {
      const unread = await fetchUnreadCount();
      return { unread, own: useOwnUnreadStore.getState().marked };
    },
    refetchInterval: UNREAD_POLL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
    // The badge is a convenience: a failing request must not spam retries or show errors.
    retry: false,
  });
}

export const useUnreadCount = () => useCount().data?.unread;

/**
 * The unread count and what is new since the page was opened: `id` grows with every arrival, `added` says how many
 * came. The first answer is not news, and neither is something the person marked unread themselves.
 */
export function useArrivals() {
  const { data: count } = useCount();
  const [seen, setSeen] = useState(count);
  const [news, setNews] = useState({ id: 0, added: 0 });
  if (count && count.unread !== seen?.unread) {
    setSeen(count);
    const added = seen ? count.unread - seen.unread - (count.own - seen.own) : 0;
    if (added > 0) setNews({ id: news.id + 1, added });
  }
  return { unread: count?.unread ?? 0, news };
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

interface SetRead {
  id: string;
  read: boolean;
}

function useSetRead() {
  const refresh = useRefreshNotifications();
  const countOwn = useOwnUnreadStore((state) => state.add);
  const [error, setError] = useState<Error | null>(null);
  const { mutate } = useMutation({
    mutationKey: notificationKeys.setRead,
    // In the order of the clicks, one after the other: "read" and "unread" of one row must not overtake each other.
    scope: { id: notificationKeys.setRead.join('.') },
    mutationFn: async ({ id, read }: SetRead) => {
      if (read) return markNotificationRead(id);
      // Counted when it is sent, not when it is clicked, so it meets the count that includes it.
      countOwn(1);
      try {
        return await markNotificationUnread(id);
      } catch (failure) {
        countOwn(-1);
        throw failure;
      }
    },
    onMutate: () => setError(null),
    // Kept here: the mutation itself only remembers the last of several.
    onError: setError,
    onSuccess: refresh,
  });
  return { mutate, error };
}

/** Every switch on its way, oldest first, from wherever it was clicked. */
const useSwitching = () =>
  useMutationState({
    filters: { mutationKey: notificationKeys.setRead, status: 'pending' },
    select: (mutation) => mutation.state.variables as SetRead,
  });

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
  const switching = useSwitching();
  const markAll = useMarkAllRead();
  return {
    /** Marks it read and follows its link (same-site paths only). */
    open: (item: NotificationItem) => {
      if (!item.readAt) setRead.mutate({ id: item.id, read: true });
      void navigate(safeRedirectPath(notificationHref(item), '/notifications'));
    },
    setRead: (id: string, read: boolean) => setRead.mutate({ id, read }),
    /** Read or not as the person sees it: a switch shows at once, not only after the server's answer. */
    isRead: (item: NotificationItem) =>
      switching.filter(({ id }) => id === item.id).at(-1)?.read ?? item.readAt !== null,
    markAllRead: () => markAll.mutate(),
    markingAll: markAll.isPending,
    error: setRead.error ?? markAll.error,
  };
}
export type NotificationActions = ReturnType<typeof useNotificationActions>;
