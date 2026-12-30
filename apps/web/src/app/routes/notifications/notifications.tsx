import { Settings } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { paths } from '@/config/paths';
import { useNotifications } from '@/features/notifications/api/get-notifications';
import { useUnreadCount } from '@/features/notifications/api/get-unread-count';
import type { NotificationFilter } from '@/features/notifications/api/keys';
import { MarkAllReadButton } from '@/features/notifications/components/mark-all-read-button';
import {
  NotificationEmpty,
  NotificationFilterTabs,
  NotificationList,
  NotificationListSkeleton,
} from '@/features/notifications/components/notification-list';
import { useNotificationActions } from '@/features/notifications/hooks/use-notification-actions';
import { useMessages } from '@/hooks/use-messages';

export default function NotificationsPage() {
  const { t } = useTranslation(['notifications', 'common']);
  const messages = useMessages();
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const query = useNotifications(filter);
  const counted = useUnreadCount();
  const actions = useNotificationActions();

  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  // While the other filter is loading, the bell's count keeps the number in place.
  const unread = query.data?.pages[0]?.unreadCount ?? counted ?? 0;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        <div className="flex items-center gap-2">
          <MarkAllReadButton unread={unread} actions={actions} />
          <Button asChild variant="ghost" size="icon">
            <Link
              to={paths.notifications.settings.getHref()}
              aria-label={t('settings')}
              title={t('settings')}
            >
              <Settings className="size-5" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>

      <NotificationFilterTabs value={filter} unread={unread} onChange={setFilter} />

      {/* A failed "Show older" or refresh is said above the rows that are there; they stay. */}
      {query.isError && (
        <Card className="space-y-3 text-center">
          <Alert tone="danger">{messages.apiError(query.error)}</Alert>
          <Button onClick={() => void query.refetch()}>{t('common:retry')}</Button>
        </Card>
      )}
      {(!query.isError || items.length > 0) && (
        <Card className="p-2 md:p-3">
          {query.isPending && <NotificationListSkeleton rows={6} />}
          {query.isSuccess && items.length === 0 && <NotificationEmpty filter={filter} />}
          {items.length > 0 && <NotificationList items={items} actions={actions} />}
        </Card>
      )}

      {query.hasNextPage && (
        <div className="text-center">
          <Button
            variant="secondary"
            disabled={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            {t('loadMore')}
          </Button>
        </div>
      )}
    </div>
  );
}
