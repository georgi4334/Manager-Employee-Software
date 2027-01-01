import { addDays, formatDuration, type TimeWeek, type WeekChartDay } from '@intime/contracts';
import { CopyPlus, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { BottomToast } from '@/components/ui/toast';
import { formatDay } from '@/utils/format';
import { useCopyDay } from '../hooks/use-copy-day';
import { useLastLoggedDay } from '../hooks/use-last-logged-day';
import { useTimeErrors } from '../hooks/use-time-errors';
import type { LoggedDay } from '../utils/recent-work';
import { EntryForm } from './entry-form';
import { EntryRow } from './entry-row';

interface DayEntriesProps {
  week: TimeWeek;
  day: WeekChartDay;
  today: string;
  /** Whether the week may take new entries (not locked, the person may log time). */
  canAdd: boolean;
  /** The entry form is open. */
  adding: boolean;
  onAdd: () => void;
  onAddDone: () => void;
}

const DATED = { weekday: 'long', day: 'numeric', month: 'short' } as const;

/**
 * The entries of one day, to change or to add to. An empty working day can take the hours of the last day that has
 * some with one tap (docs/adr/0051-fewer-clicks.md).
 */
export function DayEntries({
  week,
  day,
  today,
  canAdd,
  adding,
  onAdd,
  onAddDone,
}: DayEntriesProps) {
  const { t, i18n } = useTranslation('time');
  const language = i18n.resolvedLanguage ?? 'en';
  const errors = useTimeErrors();
  const { date } = day;
  const name = formatDay(date, language, DATED);
  const entries = week.entries.filter((entry) => entry.workDate === date);
  const canCopy = canAdd && entries.length === 0 && day.target > 0 && date <= today;
  const source = useLastLoggedDay(week, date, canCopy);

  const { copy, undo } = useCopyDay();
  const [added, setAdded] = useState<{ ids: string[]; text: string; stamp: number } | null>(null);
  // What went wrong belongs to the day it was meant for, until the copy is taken back.
  const result = copy.variables?.to === date && !undo.isSuccess ? copy.data : undefined;

  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    if (adding) section.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [adding]);

  const copyFrom = (from: LoggedDay) => {
    undo.reset();
    copy.mutate(
      { from, to: date },
      {
        onSuccess: ({ added: copies }) => {
          if (copies.length === 0) return;
          const minutes = copies.reduce((sum, entry) => sum + (entry.minutes ?? 0), 0);
          setAdded({
            ids: copies.map((entry) => entry.id),
            text: t('copy.done', { count: copies.length, value: formatDuration(minutes) }),
            stamp: Date.now(),
          });
          // The button is gone now, so the focus goes to the day it filled.
          section.current?.focus({ preventScroll: true });
        },
      },
    );
  };

  return (
    <section
      ref={section}
      tabIndex={-1}
      aria-label={t('chart.dayEntries', { date: name })}
      className="space-y-3 border-t border-border pt-4 outline-none"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-sm font-semibold">{name}</h4>
        <p className="text-sm tabular-nums text-muted-foreground">
          {t('hours', { value: formatDuration(day.total) })}
          {day.total > 0 &&
            ` · ${t('chart.billableShort', { value: formatDuration(day.billable) })}`}
        </p>
      </div>
      {entries.length > 0 ? (
        <ul className="space-y-2" aria-label={t('chart.dayEntries', { date: name })}>
          {entries.map((entry) => (
            <EntryRow key={entry.id} entry={entry} />
          ))}
        </ul>
      ) : (
        !adding && <p className="text-sm text-muted-foreground">{t('chart.dayEmpty')}</p>
      )}
      {result?.refused.map(({ entry, error }) => (
        <Alert key={entry.id} tone="danger">
          {t('copy.refused', {
            project: `${entry.project.code} · ${entry.project.name}`,
            reason: errors.apiError(error),
          })}
        </Alert>
      ))}
      {result?.stopped != null && <Alert tone="danger">{errors.apiError(result.stopped)}</Alert>}
      {/* whatever day is on screen by now: the hours are still in the week */}
      {undo.isError && copy.variables && (
        <Alert tone="danger" className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 flex-1 basis-52">
            {t('copy.undoFailed', {
              day: formatDay(copy.variables.to, language, DATED),
              reason: errors.apiError(undo.error),
            })}
          </span>
          <Button
            variant="secondary"
            onClick={() => {
              undo.mutate(undo.variables);
              section.current?.focus({ preventScroll: true });
            }}
          >
            {t('copy.undo')}
          </Button>
        </Alert>
      )}
      {adding && (
        <div className="space-y-3 rounded-lg border border-border p-3">
          <h5 className="text-sm font-semibold">{t('entry.addTitle')}</h5>
          <EntryForm key={date} defaultDate={date} onDone={onAddDone} />
        </div>
      )}
      {canAdd && !adding && (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" className="py-2" onClick={onAdd}>
            <Plus className="mr-1 size-4" aria-hidden="true" />
            {t('chart.addForDay')}
          </Button>
          {source && (
            <Button
              variant="secondary"
              className="py-2"
              disabled={copy.isPending}
              onClick={() => copyFrom(source)}
            >
              <CopyPlus className="mr-1 size-4" aria-hidden="true" />
              {copy.isPending
                ? t('copy.copying')
                : t('copy.sameAs', {
                    // a week back the weekday alone would mean the day on screen
                    day: formatDay(
                      source.date,
                      language,
                      source.date > addDays(date, -7) ? { weekday: 'long' } : DATED,
                    ),
                    value: formatDuration(source.minutes),
                  })}
            </Button>
          )}
        </div>
      )}
      <BottomToast
        message={added?.text ?? null}
        stamp={added?.stamp ?? 0}
        dismissLabel={t('copy.dismiss')}
        action={
          added
            ? {
                label: t('copy.undo'),
                onClick: () => {
                  undo.mutate(added.ids);
                  setAdded(null);
                },
              }
            : undefined
        }
        onDismiss={() => setAdded(null)}
      />
    </section>
  );
}
