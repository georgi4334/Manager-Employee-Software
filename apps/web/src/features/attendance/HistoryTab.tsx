import { addDays, type AttendanceSort } from '@intime/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOwnEmployee } from '@/features/employees/hooks';
import { Alert } from '@/shared/ui/alert';
import { Card } from '@/shared/ui/card';
import { Field } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { SkeletonCard, SkeletonGroup } from '@/shared/ui/skeleton';
import { useAttendanceDays } from './hooks';
import { PeriodSummary } from './DayProgress';
import { PagedDays } from './PagedDays';
import { useAttendanceErrors } from './use-attendance-errors';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HISTORY_SORTS = ['newest', 'oldest', 'most', 'fewest', 'attention'] as const;
/** Days per request: the server groups and sorts the whole period, the list loads it ten days at a time. */
const PAGE = 10;

/** Your own days over a period, loaded a page at a time while scrolling. */
export function HistoryTab({ today }: { today: string }) {
  const { t } = useTranslation('attendance');
  const errors = useAttendanceErrors();
  const own = useOwnEmployee();
  const [from, setFrom] = useState(addDays(today, -30));
  const [to, setTo] = useState(today);
  const [sort, setSort] = useState<AttendanceSort>('newest');
  const valid = DATE.test(from) && DATE.test(to) && from <= to;
  const list = useAttendanceDays(
    { employeeId: own.data?.id, from, to, sort, take: PAGE },
    valid && Boolean(own.data),
  );
  // a period being typed (invalid) shows nothing rather than the days of the previous one
  const first = valid ? list.data?.pages[0] : undefined;
  const total = first?.total ?? 0;

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('history.from')}>
          {(field) => (
            <Input {...field} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          )}
        </Field>
        <Field label={t('history.to')}>
          {(field) => (
            <Input {...field} type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          )}
        </Field>
      </div>
      {!valid && <p className="text-sm text-danger">{t('history.invalidRange')}</p>}
      {own.isError && <Alert tone="info">{t('noRecord')}</Alert>}
      {list.isError && !list.isFetchNextPageError && (
        <Alert tone="danger">{errors.apiError(list.error)}</Alert>
      )}
      {list.isPending && valid && own.data && (
        <SkeletonGroup label={t('history.loading')} className="space-y-3">
          <SkeletonCard rows={3} />
          <SkeletonCard rows={2} />
        </SkeletonGroup>
      )}
      {first && total === 0 && (
        <Card>
          <p className="text-center text-sm text-muted-foreground">{t('history.empty')}</p>
        </Card>
      )}
      {first && total > 0 && (
        <>
          <PeriodSummary summary={first.summary} />
          <PagedDays
            list={list}
            label={t('history.list')}
            sort={sort}
            sorts={HISTORY_SORTS}
            onSort={setSort}
          />
        </>
      )}
    </div>
  );
}
