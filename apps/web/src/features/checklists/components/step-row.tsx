import type { ChecklistItem } from '@intime/contracts';
import { Pencil, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/cn';
import { formatDate, formatDay } from '@/utils/format';
import { DueBadge, DueTile, TickButton } from './ui';

/** One step: the tick, when it is due, who does it, and Edit and Remove for whoever manages the checklist. */
export function StepRow({
  item,
  language,
  today,
  manage,
  busy,
  onTick,
  onEdit,
  onRemove,
}: {
  item: ChecklistItem;
  language: string;
  today: string;
  manage: boolean;
  busy: boolean;
  onTick: () => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation('checklists');
  const who = item.assignee ? `${item.assignee.firstName} ${item.assignee.lastName}` : t('hrGroup');
  return (
    <li className="flex items-start gap-2 p-3 sm:gap-3 sm:p-4">
      <TickButton
        title={item.title}
        done={item.done}
        disabled={busy || !item.canTick}
        onToggle={onTick}
        className="mt-1.5"
      />
      <DueTile item={item} today={today} />
      <div className="min-w-0 flex-1 space-y-1 sm:flex sm:items-start sm:justify-between sm:gap-3 sm:space-y-0">
        <div className="min-w-0 space-y-0.5">
          <p
            className={cn(
              'break-words font-semibold leading-snug',
              item.done && 'text-muted-foreground line-through',
            )}
          >
            {item.title}
          </p>
          {item.description && (
            <p className="break-words text-sm text-muted-foreground">{item.description}</p>
          )}
          <p className="break-words text-sm text-muted-foreground">
            {t(`responsible.${item.responsible}`)} · {who} ·{' '}
            {t('due', { date: formatDay(item.dueDate, language) })}
          </p>
          {item.done && item.doneAt && (
            <p className="text-xs text-muted-foreground">
              {item.doneBy
                ? t('detail.doneBy', {
                    name: `${item.doneBy.firstName} ${item.doneBy.lastName}`,
                    date: formatDate(item.doneAt, language),
                  })
                : t('detail.doneOn', { date: formatDate(item.doneAt, language) })}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center justify-between gap-1 sm:flex-col sm:items-end">
          <DueBadge item={item} today={today} />
          {manage && (
            <div className="flex">
              <Button
                variant="ghost"
                size="icon"
                aria-haspopup="dialog"
                aria-label={t('detail.edit', { title: item.title })}
                onClick={onEdit}
              >
                <Pencil className="size-4" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('detail.remove', { title: item.title })}
                disabled={busy}
                onClick={onRemove}
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}
