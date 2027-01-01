import type { EarlierActionItem } from '@intime/contracts';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { cn } from '@/utils/cn';
import { formatDay } from '@/utils/format';
import { useUpdateActionItem } from '../api/update-action-item';
import { useMeetingErrors } from '../hooks/use-meeting-errors';

/** What earlier 1:1s of the same two people left open, newest first. */
export function OpenFromBefore({ items }: { items: readonly EarlierActionItem[] }) {
  const { t } = useTranslation('meetings');
  return (
    <section aria-labelledby="before-heading" className="space-y-1">
      <h2 id="before-heading" className="text-base font-semibold">
        {t('before.heading')}
      </h2>
      <ul className="divide-y divide-border" aria-labelledby="before-heading">
        {items.map((item) => (
          <EarlierItem key={item.id} item={item} />
        ))}
      </ul>
    </section>
  );
}

/** Ticked in the meeting it belongs to. */
function EarlierItem({ item }: { item: EarlierActionItem }) {
  const { t, i18n } = useTranslation('meetings');
  const language = i18n.resolvedLanguage ?? 'en';
  const errors = useMeetingErrors();
  const update = useUpdateActionItem(item.meetingId);
  const short = (date: string) => formatDay(date, language, { day: 'numeric', month: 'short' });
  return (
    <li className="space-y-2 py-1">
      <label className="flex min-h-11 items-center gap-3 py-1">
        <input
          type="checkbox"
          className="size-5 shrink-0"
          aria-label={t('items.done', { title: item.title })}
          checked={item.done}
          disabled={update.isPending}
          onChange={(event) =>
            update.mutate({ itemId: item.id, body: { done: event.target.checked } })
          }
        />
        <span className="min-w-0 flex-1">
          <span className={cn('block break-words', item.done && 'line-through')}>{item.title}</span>
          <span className="block text-sm text-muted-foreground">
            {item.owner.firstName} {item.owner.lastName}
            {` · ${t('before.from', { date: short(item.meetingDate) })}`}
            {item.dueDate && ` · ${t('items.due', { date: short(item.dueDate) })}`}
            {item.overdue && ` · ${t('items.overdue')}`}
          </span>
        </span>
      </label>
      {update.isError && <Alert tone="danger">{errors.apiError(update.error)}</Alert>}
    </li>
  );
}
