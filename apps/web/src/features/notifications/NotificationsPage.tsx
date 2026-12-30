import { Settings } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { useMessages } from '@/features/auth/messages';
import type { NotificationFilter } from './api';
import { useNotificationActions, useNotifications, useUnreadCount } from './hooks';
import { MarkAllReadButton } from './MarkAllReadButton';
import {
  NotificationEmpty,
  NotificationFilterTabs,
  NotificationList,
  NotificationListSkeleton,
} from './NotificationList';

export function NotificationsPage() {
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
            <Link to="/notifications/settings" aria-label={t('settings')} title={t('settings')}>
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
