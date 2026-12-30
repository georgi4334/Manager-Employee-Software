import { formatDuration, type Compare, type TimeWeek } from '@intime/contracts';
import { ChevronDown, TriangleAlert } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/cn';
import { formatDay } from '@/utils/format';
import { sheetDays, type SheetDay } from '../utils/sheet-days';

/** Shared by a day and its entries, so that their hours stand in one column. By the room there is, not the screen. */
const COLUMNS =
  'grid grid-cols-[minmax(0,1fr)_auto_1rem] gap-x-3 @xl:grid-cols-[7rem_minmax(0,1fr)_5rem_9rem_1rem]';

/**
 * The week behind a timesheet for the person who decides: one quiet line per day with the hours logged and, when the
 * server offers it, the time present. A mirror, not a verdict (ADR 0017). Read only.
 */
export function SheetWeek({ week, compare }: { week: TimeWeek; compare?: Compare }) {
  const { t } = useTranslation('time');
  const days = sheetDays(week, compare);
  const withTime = days.filter((d) => d.entries.length > 0).map((d) => d.date);
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(withTime.slice(0, 1)));
  const allOpen = withTime.every((date) => open.has(date));
  const toggle = (date: string) => {
    const next = new Set(open);
    if (!next.delete(date)) next.add(date);
    setOpen(next);
  };
  const billable = week.entries.reduce((sum, e) => sum + (e.isBillable ? (e.minutes ?? 0) : 0), 0);
  const present = days.reduce((sum, d) => sum + (d.present ?? 0), 0);

  return (
    <div className="@container">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 text-sm">
        <p className="tabular-nums">
          {t('chart.billableShort', { value: formatDuration(billable) })}
          {compare && ` · ${t('sheet.presentFor', { value: formatDuration(present) })}`}
        </p>
        {withTime.length > 1 && (
          <Button
            variant="ghost"
            className="px-0 underline-offset-4 hover:bg-transparent hover:underline"
            onClick={() => setOpen(new Set(allOpen ? [] : withTime))}
          >
            {t(allOpen ? 'sheet.closeAll' : 'sheet.openAll')}
          </Button>
        )}
      </div>
      <ol className="divide-y divide-border border-t border-border" aria-label={t('week.days')}>
        {days.map((day) => (
          <DayRow
            key={day.date}
            day={day}
            open={open.has(day.date)}
            onToggle={() => toggle(day.date)}
          />
        ))}
      </ol>
      {days.some((d) => d.flag !== 'none') && (
        <p className="border-t border-border pt-3 text-xs text-muted-foreground">
          {t('compare.hint')}
        </p>
      )}
    </div>
  );
}

function DayRow({ day, open, onToggle }: { day: SheetDay; open: boolean; onToggle: () => void }) {
  const { t, i18n } = useTranslation('time');
  const language = i18n.resolvedLanguage ?? 'en';
  const panelId = useId();
  const date = formatDay(day.date, language, { weekday: 'short', day: 'numeric', month: 'short' });
  const long = formatDay(day.date, language, { weekday: 'long', day: 'numeric', month: 'short' });
  const has = day.entries.length > 0;
  const attention = day.openRecord
    ? t('sheet.openRecord')
    : day.flag !== 'none'
      ? t(`sheet.flag.${day.flag}`)
      : null;
  const quiet = day.onLeave ? t('sheet.onLeave') : has || attention ? null : t('sheet.nothing');

  const cells = (
    <>
      <span className="col-start-1 row-start-1 font-medium">{date}</span>{' '}
      {(attention || quiet) && (
        <span
          className={cn(
            'col-span-full flex items-start gap-1.5 @xl:col-span-1 @xl:col-start-2 @xl:row-start-1',
            !attention && 'text-muted-foreground',
          )}
        >
          {attention && (
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
          )}
          {[quiet, attention].filter(Boolean).join(' · ')}
        </span>
      )}{' '}
      {has && (
        <span className="col-start-2 row-start-1 text-right font-medium tabular-nums @xl:col-start-3">
          {t('hours', { value: formatDuration(day.logged) })}
        </span>
      )}{' '}
      {Boolean(day.present) && (
        <span className="col-span-full text-muted-foreground tabular-nums @xl:col-span-1 @xl:col-start-4 @xl:row-start-1 @xl:text-right">
          {t('sheet.presentFor', { value: formatDuration(day.present ?? 0) })}
        </span>
      )}
    </>
  );
  const row = cn(COLUMNS, 'min-h-11 w-full items-center py-2 text-left text-sm');

  return (
    <li>
      {has ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={onToggle}
          className={cn(row, 'hover:bg-surface-muted focus-visible:-outline-offset-2')}
        >
          {cells}
          <ChevronDown
            className={cn(
              'col-start-3 row-start-1 size-4 text-muted-foreground transition-transform @xl:col-start-5',
              open && 'rotate-180',
            )}
            aria-hidden="true"
          />
        </button>
      ) : (
        <div className={row}>{cells}</div>
      )}
      {open && has && (
        <ul id={panelId} aria-label={t('chart.dayEntries', { date: long })} className="pb-3">
          {day.entries.map((entry) => (
            <li key={entry.id} className={cn(COLUMNS, 'items-baseline py-1 text-sm')}>
              <div className="col-start-1 min-w-0 @xl:col-start-2">
                <p className="break-words">
                  {entry.project.name}
                  {entry.task && ` · ${entry.task.key}`}
                </p>
                {entry.note && <p className="break-words text-muted-foreground">{entry.note}</p>}
              </div>
              <p className="text-right tabular-nums">
                {entry.minutes === null
                  ? t('entry.running')
                  : t('hours', { value: formatDuration(entry.minutes) })}
              </p>
              {!entry.isBillable && (
                <p className="col-start-1 text-muted-foreground @xl:col-start-4 @xl:text-right">
                  {t('entry.notBillable')}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
