import { addDays, formatDuration, type Timesheet } from '@intime/contracts';
import { ChevronDown, Clock } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DateTile } from '@/components/ui/date-tile';
import { SkeletonGroup, SkeletonLines } from '@/components/ui/skeleton';
import { cn } from '@/utils/cn';
import { formatDate, formatDay } from '@/utils/format';
import { useDecideTimesheet } from '../api/decide-timesheet';
import { useCompare } from '../api/get-compare';
import { useTimesheetDetail } from '../api/get-timesheet-detail';
import { useTimeErrors } from '../hooks/use-time-errors';
import { SheetWeek } from './sheet-week';
import { StatusBadge } from './status-badge';

export type SheetAction = 'approve' | 'reject' | 'reopen';

/** One submitted week: who, when, how long, the time behind it and the actions the server allows. */
export function SheetCard({
  sheet,
  onDecided,
}: {
  sheet: Timesheet;
  onDecided: (action: SheetAction) => void;
}) {
  const { t, i18n } = useTranslation('time');
  const language = i18n.resolvedLanguage ?? 'en';
  const errors = useTimeErrors();
  const decide = useDecideTimesheet();
  const name = `${sheet.employee.firstName} ${sheet.employee.lastName}`;
  const end = addDays(sheet.weekStart, 6);
  // Not a mutate callback: the card may have left the list by then.
  const run = (action: SheetAction) =>
    decide.mutateAsync({ id: sheet.id, action }).then(
      () => onDecided(action),
      () => undefined, // shown in the card
    );

  return (
    <li className="space-y-4 rounded-xl glass p-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div className="flex min-w-0 items-center gap-3">
          <div aria-hidden="true" className="flex shrink-0 items-center gap-1.5">
            <DateTile date={sheet.weekStart} />
            <span className="text-muted-foreground">→</span>
            <DateTile date={end} />
          </div>
          <div className="min-w-0">
            <p className="break-words text-base font-semibold">{name}</p>
            <p className="text-sm text-muted-foreground">
              {t('week.range', {
                from: formatDay(sheet.weekStart, language),
                to: formatDay(end, language),
              })}
            </p>
            <p className="text-sm text-muted-foreground">
              <span className="font-semibold tabular-nums text-foreground">
                {t('hours', { value: formatDuration(sheet.totalMinutes) })}
              </span>
              {' · '}
              {t('approvals.submittedOn', {
                date: formatDate(sheet.submittedAt, language, { dateStyle: 'medium' }),
              })}
            </p>
          </div>
        </div>
        <StatusBadge status={sheet.status} />
      </div>
      {decide.isError && <Alert tone="danger">{errors.apiError(decide.error)}</Alert>}
      <SheetTime sheet={sheet} name={name} />
      {(sheet.canDecide || sheet.canReopen) && (
        <div className="flex flex-wrap gap-2">
          {sheet.canDecide && (
            <>
              <Button
                disabled={decide.isPending}
                aria-label={t('approvals.approveFor', { name })}
                onClick={() => void run('approve')}
              >
                {t('approvals.approve')}
              </Button>
              <Button
                variant="secondary"
                disabled={decide.isPending}
                aria-label={t('approvals.rejectFor', { name })}
                onClick={() => void run('reject')}
              >
                {t('approvals.reject')}
              </Button>
            </>
          )}
          {sheet.canReopen && (
            <Button
              variant="secondary"
              className="ml-auto"
              disabled={decide.isPending}
              aria-label={t('approvals.reopenFor', { name })}
              onClick={() => void run('reopen')}
            >
              {t('approvals.reopen')}
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

/** On demand: the days behind the total. Presence is left out when the server does not offer it. */
function SheetTime({ sheet, name }: { sheet: Timesheet; name: string }) {
  const { t } = useTranslation('time');
  const errors = useTimeErrors();
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const detail = useTimesheetDetail(sheet.id, open);
  const compare = useCompare(sheet.weekStart, sheet.employee.id, open);

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={t(open ? 'approvals.hideFor' : 'approvals.showFor', { name })}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left text-sm font-semibold hover:bg-surface-muted focus-visible:-outline-offset-2"
      >
        <Clock className="size-4 shrink-0 text-accent-foreground" aria-hidden="true" />
        <span className="min-w-0 flex-1">{t(open ? 'approvals.hide' : 'approvals.show')}</span>
        <ChevronDown
          className={cn(
            'size-4 shrink-0 text-muted-foreground transition-transform',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div id={panelId} className="border-t border-border p-3">
          {detail.isError ? (
            <Alert tone="danger">{errors.apiError(detail.error)}</Alert>
          ) : !detail.data || compare.isPending ? (
            <SkeletonGroup label={t('loading')}>
              <SkeletonLines lines={5} />
            </SkeletonGroup>
          ) : (
            <SheetWeek week={detail.data} compare={compare.isError ? undefined : compare.data} />
          )}
        </div>
      )}
    </div>
  );
}
