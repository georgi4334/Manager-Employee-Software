import { ArrowRight, Bell, Settings } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { paths } from '@/config/paths';
import { useMessages } from '@/hooks/use-messages';
import { usePresence } from '@/hooks/use-presence';
import { useNotifications } from '../api/get-notifications';
import type { NotificationFilter } from '../api/keys';
import { useArrivals } from '../hooks/use-arrivals';
import { useNotificationActions } from '../hooks/use-notification-actions';
import { MarkAllReadButton } from './mark-all-read-button';
import {
  NotificationEmpty,
  NotificationFilterTabs,
  NotificationList,
  NotificationListSkeleton,
} from './notification-list';

/** The header bell: the unread count, and a drop-down with the latest notifications and their actions. */
export function NotificationBell() {
  const { t } = useTranslation('notifications');
  // The bell rings when something new arrives; the badge pops on every change of the count.
  const { unread, news } = useArrivals();
  const badge = unread > 99 ? '99+' : String(unread);
  const [open, setOpen] = useState(false);
  const presence = usePresence(open, 140);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const { pathname } = useLocation();

  // Any navigation closes the panel.
  const [path, setPath] = useState(pathname);
  if (path !== pathname) {
    setPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-label={t('bell', { count: unread })}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
        className="relative flex size-11 items-center justify-center rounded-full text-foreground transition-colors hover:text-primary active:text-primary aria-expanded:text-primary"
      >
        <Bell
          key={news.id}
          className={news.id > 0 ? 'motion-bell-ring size-6' : 'size-6'}
          aria-hidden="true"
        />
        {unread > 0 && (
          <span
            key={unread}
            aria-hidden="true"
            className="motion-badge-pop absolute right-0.5 top-1 flex min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[0.6875rem] font-semibold leading-5 text-danger-foreground ring-2 ring-background"
          >
            {badge}
          </span>
        )}
      </button>
      {presence.mounted && (
        <NotificationPanel
          id={panelId}
          state={presence.state}
          unread={unread}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

function NotificationPanel({
  id,
  state,
  unread,
  onClose,
}: {
  id: string;
  state: string;
  unread: number;
  onClose: () => void;
}) {
  const { t } = useTranslation(['notifications', 'common']);
  const messages = useMessages();
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const query = useNotifications(filter);
  const actions = useNotificationActions();
  const headingId = useId();
  const items = query.data?.pages[0]?.items ?? [];

  // A new notification while the panel is open shows up in the list too.
  const { refetch } = query;
  const counted = useRef(unread);
  useEffect(() => {
    if (counted.current === unread) return;
    counted.current = unread;
    void refetch();
  }, [unread, refetch]);

  return (
    <div
      id={id}
      role="dialog"
      aria-labelledby={headingId}
      data-state={state}
      data-bell-panel
      className="motion-pop menu-panel fixed inset-x-2 top-16 z-20 flex max-h-[min(40rem,calc(100dvh-5rem))] flex-col p-0 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[26rem]"
    >
      <div className="space-y-2 border-b border-border p-2">
        <div className="flex items-center gap-1 pl-2">
          <h2 id={headingId} className="min-w-0 flex-1 truncate font-semibold">
            {t('title')}
          </h2>
          <MarkAllReadButton variant="ghost" unread={unread} actions={actions} />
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
        <NotificationFilterTabs value={filter} unread={unread} onChange={setFilter} />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-2">
        {query.isPending && <NotificationListSkeleton />}
        {query.isError && (
          <div className="space-y-2 p-2 text-center">
            <Alert tone="danger">{messages.apiError(query.error)}</Alert>
            <Button variant="secondary" onClick={() => void query.refetch()}>
              {t('common:retry')}
            </Button>
          </div>
        )}
        {query.isSuccess && items.length === 0 && <NotificationEmpty filter={filter} />}
        {items.length > 0 && (
          <NotificationList items={items} actions={actions} heading="h3" onOpened={onClose} />
        )}
      </div>

      <div className="border-t border-border p-1.5">
        <Link
          to={paths.notifications.list.getHref()}
          className="menu-item justify-center font-semibold text-primary"
        >
          {t('seeAll')}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
