import type { NotificationItem } from '@intime/contracts';
import { ArrowRight, Bell, Check, Settings } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { useMessages } from '@/features/auth/messages';
import { cn } from '@/shared/lib/cn';
import { formatDate } from '@/shared/lib/format';
import { usePresence } from '@/shared/lib/motion';
import { Alert } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Skeleton, SkeletonGroup } from '@/shared/ui/skeleton';
import {
  useMarkAllRead,
  useMarkRead,
  useNotifications,
  useOpenNotification,
  useUnreadCount,
} from './hooks';
import { NotificationText } from './NotificationText';

/** The header bell: the unread count, and a drop-down with the latest notifications and their actions. */
export function NotificationBell() {
  const { t } = useTranslation('notifications');
  const { data } = useUnreadCount();
  const unread = data ?? 0;
  const badge = unread > 99 ? '99+' : String(unread);
  const [open, setOpen] = useState(false);
  const presence = usePresence(open, 140);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const { pathname } = useLocation();

  // The bell rings when the count grows after the first answer; the badge pops on every change.
  const [seen, setSeen] = useState<number | undefined>(undefined);
  const [rings, setRings] = useState(0);
  if (data !== undefined && data !== seen) {
    setSeen(data);
    if (seen !== undefined && data > seen) setRings(rings + 1);
  }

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
          key={rings}
          className={rings > 0 ? 'motion-bell-ring size-6' : 'size-6'}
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
  const { t, i18n } = useTranslation(['notifications', 'common']);
  const messages = useMessages();
  const query = useNotifications();
  const { open, markRead } = useOpenNotification();
  const markOne = useMarkRead();
  const markAllRead = useMarkAllRead();
  const headingId = useId();
  const language = i18n.resolvedLanguage ?? 'en';
  const items = query.data?.pages[0]?.items ?? [];
  const mutationError = markRead.error ?? markOne.error ?? markAllRead.error;

  // A new notification while the panel is open shows up in the list too.
  const { refetch } = query;
  const counted = useRef(unread);
  useEffect(() => {
    if (counted.current === unread) return;
    counted.current = unread;
    void refetch();
  }, [unread, refetch]);

  const openItem = (item: NotificationItem) => {
    open(item);
    onClose();
  };

  return (
    <div
      id={id}
      role="dialog"
      aria-labelledby={headingId}
      data-state={state}
      data-bell-panel
      className="motion-pop menu-panel fixed inset-x-2 top-16 z-20 flex max-h-[min(34rem,calc(100dvh-5rem))] flex-col p-0 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[24rem]"
    >
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <div className="min-w-0 flex-1">
          <h2 id={headingId} className="font-semibold">
            {t('title')}
          </h2>
          <p className="text-xs text-muted-foreground">{t('unreadCount', { count: unread })}</p>
        </div>
        <Button
          variant="secondary"
          className="px-3 text-xs"
          disabled={unread === 0 || markAllRead.isPending}
          onClick={() => markAllRead.mutate()}
        >
          {t('markAllRead')}
        </Button>
        <Button asChild variant="ghost" size="icon">
          <Link to="/notifications/settings" aria-label={t('settings')} title={t('settings')}>
            <Settings className="size-5" aria-hidden="true" />
          </Link>
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {mutationError && (
          <div className="p-1.5">
            <Alert tone="danger">{messages.apiError(mutationError)}</Alert>
          </div>
        )}
        {query.isPending && (
          <SkeletonGroup label={t('common:loading')} className="space-y-3 p-2.5">
            {[0, 1, 2].map((n) => (
              <span key={n} className="block space-y-1.5">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-full" />
              </span>
            ))}
          </SkeletonGroup>
        )}
        {query.isError && (
          <div className="space-y-2 p-2 text-center">
            <Alert tone="danger">{messages.apiError(query.error)}</Alert>
            <Button variant="secondary" onClick={() => void query.refetch()}>
              {t('common:retry')}
            </Button>
          </div>
        )}
        {query.isSuccess && items.length === 0 && (
          <p className="p-4 text-center text-sm text-muted-foreground">{t('empty')}</p>
        )}
        {items.length > 0 && (
          <ul className="space-y-0.5" aria-label={t('title')}>
            {items.map((item) => (
              <PanelRow
                key={item.id}
                item={item}
                language={language}
                onOpen={() => openItem(item)}
                onMarkRead={() => markOne.mutate(item.id)}
                marking={markOne.isPending && markOne.variables === item.id}
              />
            ))}
          </ul>
        )}
      </div>

      <div className="border-t border-border p-1.5">
        <Link to="/notifications" className="menu-item justify-center font-semibold text-primary">
          {t('seeAll')}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}

function PanelRow({
  item,
  language,
  onOpen,
  onMarkRead,
  marking,
}: {
  item: NotificationItem;
  language: string;
  onOpen: () => void;
  onMarkRead: () => void;
  marking: boolean;
}) {
  const { t } = useTranslation('notifications');
  const textId = useId();
  const isUnread = item.readAt === null;
  return (
    <li className={cn('flex items-start gap-1 rounded-lg', isUnread && 'bg-accent')}>
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          'flex min-h-11 min-w-0 flex-1 items-start gap-2.5 rounded-lg p-2.5 text-left',
          isUnread ? 'text-accent-foreground' : 'hover:bg-surface-muted',
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'mt-1.5 size-2 shrink-0 rounded-full',
            isUnread ? 'bg-primary' : 'bg-transparent',
          )}
        />
        <span id={textId} className="min-w-0 flex-1 text-sm">
          <NotificationText type={item.type} params={item.params} onAccent={isUnread} />
          <time
            dateTime={item.createdAt}
            className={cn('mt-0.5 block text-xs', !isUnread && 'text-muted-foreground')}
          >
            {formatDate(item.createdAt, language, { dateStyle: 'medium', timeStyle: 'short' })}
          </time>
        </span>
        {isUnread && <span className="sr-only">{t('unread')}</span>}
      </button>
      {isUnread && (
        <Button
          variant="ghost"
          size="icon"
          className="shrink-0 text-accent-foreground"
          aria-label={t('markRead')}
          aria-describedby={textId}
          title={t('markRead')}
          disabled={marking}
          onClick={onMarkRead}
        >
          <Check className="size-4" aria-hidden="true" />
        </Button>
      )}
    </li>
  );
}
