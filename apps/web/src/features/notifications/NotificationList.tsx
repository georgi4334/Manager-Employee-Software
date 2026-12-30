import { todayIn, type NotificationItem } from '@intime/contracts';
import { Bell, CheckCheck } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useMessages } from '@/features/auth/messages';
import { useCurrentUser } from '@/features/auth/use-auth';
import { cn } from '@/shared/lib/cn';
import { formatDate, formatNumber } from '@/shared/lib/format';
import { Alert } from '@/shared/ui/alert';
import { Skeleton, SkeletonGroup } from '@/shared/ui/skeleton';
import { TabList } from '@/shared/ui/tabs';
import { AREA_ICON, notificationTone, TONE_CLASS } from './appearance';
import type { NotificationFilter } from './api';
import { groupByDay, notificationArea, type DayGroup } from './feed';
import type { NotificationActions } from './hooks';
import { NotificationText } from './NotificationText';

/** Notifications by day, the same in the drop-down, on the page and on the dashboard. */
export function NotificationList({
  items,
  actions,
  heading: Heading = 'h2',
  onOpened,
}: {
  items: readonly NotificationItem[];
  actions: NotificationActions;
  /** The level of the day headings, one below the title above the list. */
  heading?: 'h2' | 'h3';
  onOpened?: () => void;
}) {
  const { t } = useTranslation('notifications');
  const messages = useMessages();
  const { data: user } = useCurrentUser();
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const zone = user?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const groups = groupByDay(items, todayIn(zone), zone);

  // Under "Unread" a row leaves once it is read: keyboard focus goes on to the next one instead of getting lost.
  const switched = useRef<{ id: string; read: boolean; index: number } | null>(null);
  useEffect(() => {
    const last = switched.current;
    if (!last) return;
    const row = items.find((item) => item.id === last.id);
    if (row && (row.readAt !== null) !== last.read) return;
    switched.current = null;
    if (row || document.activeElement !== document.body) return;
    const dots = root.current?.querySelectorAll<HTMLElement>('[data-read-switch]');
    dots?.[Math.min(last.index, dots.length - 1)]?.focus();
  }, [items]);

  const setRead = (item: NotificationItem, read: boolean) => {
    if (actions.switching) return;
    switched.current = { id: item.id, read, index: items.indexOf(item) };
    actions.setRead(item.id, read);
  };

  return (
    <div ref={root} className="@container min-w-0 space-y-3">
      {actions.error && <Alert tone="danger">{messages.apiError(actions.error)}</Alert>}
      {groups.map(({ group, items: rows }) => (
        <section key={group} className="space-y-1">
          <Heading
            id={`${id}-${group}`}
            className="px-2.5 text-xs font-semibold text-muted-foreground"
          >
            {t(`group.${group}`)}
          </Heading>
          <ul className="space-y-1" aria-labelledby={`${id}-${group}`}>
            {rows.map((item) => (
              <NotificationRow
                key={item.id}
                item={item}
                group={group}
                timeZone={zone}
                // the new state shows at once, not only after the server's answer
                read={
                  actions.switching?.id === item.id ? actions.switching.read : item.readAt !== null
                }
                onOpen={() => {
                  actions.open(item);
                  onOpened?.();
                }}
                onSetRead={(read) => setRead(item, read)}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function NotificationRow({
  item,
  group,
  timeZone,
  read,
  onOpen,
  onSetRead,
}: {
  item: NotificationItem;
  group: DayGroup;
  timeZone: string;
  read: boolean;
  onOpen: () => void;
  onSetRead: (read: boolean) => void;
}) {
  const { t, i18n } = useTranslation('notifications');
  const language = i18n.resolvedLanguage ?? 'en';
  const textId = useId();
  const Icon = AREA_ICON[notificationArea(item.type)];
  const time = formatDate(item.createdAt, language, { timeStyle: 'short', timeZone });
  const full = formatDate(item.createdAt, language, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  });
  const switchLabel = read ? t('markUnread') : t('markRead');
  return (
    <li
      className={cn(
        'flex items-start rounded-xl transition-colors',
        read ? 'hover:bg-surface-muted' : 'bg-accent/50 hover:bg-accent',
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-14 min-w-0 flex-1 items-start gap-3 rounded-xl p-2.5 text-left text-sm @max-3xs:gap-2 @max-3xs:p-2"
      >
        <span
          aria-hidden="true"
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-lg @max-3xs:size-7',
            TONE_CLASS[notificationTone(item.type, item.params)],
          )}
        >
          <Icon className="size-5 @max-3xs:size-4" />
        </span>
        <span id={textId} className="min-w-0 flex-1 break-words">
          <NotificationText type={item.type} params={item.params} unread={!read} />
          <time
            dateTime={item.createdAt}
            title={full}
            className={cn('mt-0.5 block text-xs', read && 'text-muted-foreground')}
          >
            {group === 'earlier' ? full : t(`when.${group}`, { time })}
          </time>
        </span>
        {!read && <span className="sr-only">{t('unread')}</span>}
      </button>
      <button
        type="button"
        data-read-switch
        aria-label={switchLabel}
        aria-describedby={textId}
        title={switchLabel}
        onClick={() => onSetRead(!read)}
        className="group flex size-11 shrink-0 items-center justify-center rounded-full"
      >
        <span
          aria-hidden="true"
          className={cn(
            'size-3 rounded-full border-2 transition-transform group-hover:scale-125',
            read ? 'border-muted-foreground' : 'border-primary bg-primary',
          )}
        />
      </button>
    </li>
  );
}

export function NotificationFilterTabs({
  value,
  unread,
  onChange,
}: {
  value: NotificationFilter;
  unread: number;
  onChange: (value: NotificationFilter) => void;
}) {
  const { t, i18n } = useTranslation('notifications');
  const number = formatNumber(unread, i18n.resolvedLanguage ?? 'en');
  return (
    <TabList
      mode="toggle"
      label={t('filter.label')}
      value={value}
      onChange={(name) => onChange(name === 'unread' ? 'unread' : 'all')}
      tabs={[
        { name: 'all', label: t('filter.all') },
        {
          name: 'unread',
          label: unread > 0 ? t('filter.unreadNumber', { number }) : t('filter.unread'),
        },
      ]}
    />
  );
}

export function NotificationEmpty({ filter }: { filter: NotificationFilter }) {
  const { t } = useTranslation('notifications');
  const Icon = filter === 'unread' ? CheckCheck : Bell;
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center text-sm text-muted-foreground">
      <Icon className="size-6" aria-hidden="true" />
      <p>{filter === 'unread' ? t('emptyUnread') : t('empty')}</p>
    </div>
  );
}

export function NotificationListSkeleton({ rows = 4 }: { rows?: number }) {
  const { t } = useTranslation('common');
  return (
    <SkeletonGroup label={t('loading')} className="space-y-1">
      {Array.from({ length: rows }, (_, n) => (
        <span key={n} className="flex items-start gap-3 p-2.5">
          <Skeleton className="size-9 shrink-0 rounded-lg" />
          <span className="flex-1 space-y-1.5 pt-0.5">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </span>
        </span>
      ))}
    </SkeletonGroup>
  );
}
