import type { NotificationItem } from '@intime/contracts';
import { useNavigate } from 'react-router';
import { paths } from '@/config/paths';
import { safeRedirectPath } from '@/utils/safe-redirect-path';
import { useMarkAllRead } from '../api/mark-all-read';
import { useSetRead, useSwitching } from '../api/set-read';
import { notificationHref } from '../utils/link';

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
      void navigate(safeRedirectPath(notificationHref(item), paths.notifications.list.getHref()));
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
