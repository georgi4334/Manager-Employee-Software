import { Bell } from 'lucide-react';
import { useState } from 'react';
import { paths } from '@/config/paths';
import { HBars } from '@/features/dashboard/components/charts/h-bars';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { Muted } from '@/features/dashboard/components/ui';
import { useNotifications } from '@/features/notifications/api/get-notifications';
import { MarkAllReadButton } from '@/features/notifications/components/mark-all-read-button';
import { NotificationList } from '@/features/notifications/components/notification-list';
import { useNotificationActions } from '@/features/notifications/hooks/use-notification-actions';
import { countByArea } from '@/features/notifications/utils/feed';
import { cn } from '@/utils/cn';
import { formatNumber } from '@/utils/format';
import { useLang, Card, State } from './widget-parts';

const NOTIFICATIONS_BY_SPAN = { 1: 4, 2: 6, 3: 10, 4: 10 } as const;

/** The latest notifications as a feed: by day, unread first in weight, opened (and marked read) in place. */
const wideSpan = (span: number) => span >= 3;

export function NotificationsCard() {
  const { t, language } = useLang();
  const span = useWidgetSpan();
  const query = useNotifications();
  const actions = useNotificationActions();
  const page = query.data?.pages[0];
  const all = page?.items ?? [];
  const unread = page?.unreadCount ?? 0;
  const shown = all.slice(0, NOTIFICATIONS_BY_SPAN[span]);
  // the start of the 14 days is taken once, when the card opens
  const [since] = useState(() => new Date(Date.now() - 14 * 24 * 3600 * 1000));
  const areas = wideSpan(span) ? countByArea(all, since) : [];
  return (
    <Card id="notifications" icon={Bell} to={paths.notifications.list.getHref()}>
      <State query={query}>
        {all.length ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm">
                {unread > 0 ? (
                  <span className="font-semibold">
                    {t('widgets.notifications.unread', { count: unread })}
                  </span>
                ) : (
                  <span className="text-muted-foreground">
                    {t('widgets.notifications.allRead')}
                  </span>
                )}
              </p>
              {unread > 0 && (
                <MarkAllReadButton variant="ghost" unread={unread} actions={actions} />
              )}
            </div>
            <div className={cn(wideSpan(span) && 'grid gap-6 md:grid-cols-[2fr_1fr]')}>
              <NotificationList items={shown} actions={actions} heading="h3" />
              {areas.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold text-muted-foreground">
                    {t('widgets.notifications.byArea')}
                  </h3>
                  <HBars
                    max={Math.max(...areas.map((a) => a.count))}
                    items={areas.slice(0, 6).map((a) => ({
                      key: a.area,
                      label: t(`widgets.notifications.area.${a.area}`),
                      value: a.count,
                      text: formatNumber(a.count, language),
                    }))}
                  />
                </section>
              )}
            </div>
          </div>
        ) : (
          <Muted>{t('widgets.notifications.empty')}</Muted>
        )}
      </State>
    </Card>
  );
}
