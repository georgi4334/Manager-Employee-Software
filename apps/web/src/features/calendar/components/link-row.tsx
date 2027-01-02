import { todayIn, type CalendarLink } from '@intime/contracts';
import { Pencil, Unlink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Tile } from '@/components/ui/tiles';
import { useTimeZone } from '@/hooks/use-today';
import { formatDate } from '@/utils/format';
import { LINK_ICON } from '../utils/link-kinds';

/** A connected calendar: whether it looks at all, and its two buttons. */
export function LinkRow({
  link,
  dated,
  onEdit,
  onEnd,
}: {
  link: CalendarLink;
  /** There is another one of this kind: the day it was connected tells them apart. */
  dated: boolean;
  onEdit: () => void;
  onEnd: () => void;
}) {
  const { t, i18n } = useTranslation('calendar');
  const language = i18n.resolvedLanguage ?? 'en';
  const timeZone = useTimeZone();
  const Icon = LINK_ICON[link.kind];
  const name = t(`connect.kinds.${link.kind}`);

  const read = () => {
    if (!link.lastReadAt) return t('connect.notRead');
    const at = new Date(link.lastReadAt);
    return todayIn(timeZone, at) === todayIn(timeZone)
      ? t('connect.readToday', { time: formatDate(at, language, { timeStyle: 'short', timeZone }) })
      : t('connect.readOn', { date: formatDate(at, language, { dateStyle: 'medium', timeZone }) });
  };

  return (
    <li className="flex items-center gap-3 rounded-xl border border-border bg-surface p-2">
      <Tile>
        <Icon className="size-5" />
      </Tile>
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-medium">{name}</p>
        <p className="text-xs text-muted-foreground">{read()}</p>
        {dated && (
          <p className="text-xs text-muted-foreground">
            {t('connect.since', {
              date: formatDate(link.createdAt, language, { dateStyle: 'medium', timeZone }),
            })}
          </p>
        )}
      </div>
      <div className="flex shrink-0">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('connect.change', { name })}
          title={t('connect.change', { name })}
          onClick={onEdit}
        >
          <Pencil className="size-4" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('connect.disconnect', { name })}
          title={t('connect.disconnect', { name })}
          onClick={onEnd}
        >
          <Unlink className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </li>
  );
}
