import { addDays, type AttendanceSort } from '@intime/contracts';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { SkeletonCard, SkeletonGroup } from '@/components/ui/skeleton';
import { usePermission } from '@/lib/authorization';
import { useAttendanceDays } from '../api/get-attendance-days';
import { usePresence } from '../api/get-presence';
import { useAttendanceErrors } from '../hooks/use-attendance-errors';
import { PagedDays } from './paged-days';
import { PresenceSection } from './presence-cards';
import { RecordForm } from './record-form';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TEAM_SORTS = ['newest', 'oldest', 'name', 'most', 'fewest', 'attention'] as const;
/** Person-days per request, like History. */
const DAYS_PAGE = 10;

/** Who is in today, and the records of the people the caller may see (the server applies the scope). */
export function TeamTab({ today }: { today: string }) {
  const { t } = useTranslation('attendance');
  const errors = useAttendanceErrors();
  const canCorrect = usePermission('attendance.correct');
  const [from, setFrom] = useState(addDays(today, -7));
  const [to, setTo] = useState(today);
  const [adding, setAdding] = useState(false);
  const [sort, setSort] = useState<AttendanceSort>('newest');
  const valid = DATE.test(from) && DATE.test(to) && from <= to;
  const list = useAttendanceDays({ from, to, sort, take: DAYS_PAGE }, valid);
  const first = valid ? list.data?.pages[0] : undefined;
  // the form needs everybody in scope, not a page: read the whole list only while it is open
  const everybody = usePresence(canCorrect && adding);
  const people = (everybody.data?.items ?? []).map((item) => ({
    id: item.employee.id,
    name: `${item.employee.firstName} ${item.employee.lastName}`,
  }));

  return (
    <div className="space-y-4">
      <PresenceSection />

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">{t('team.records')}</h2>
          {canCorrect && !adding && (
            <Button variant="secondary" onClick={() => setAdding(true)}>
              <Plus className="size-4" aria-hidden="true" />
              {t('team.addTitle')}
            </Button>
          )}
        </div>
        {canCorrect && adding && (
          <Card className="space-y-3">
            <CardTitle>{t('team.addTitle')}</CardTitle>
            <p className="text-sm text-muted-foreground">{t('team.addHint')}</p>
            <RecordForm people={people} defaultDate={today} onDone={() => setAdding(false)} />
          </Card>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('history.from')}>
            {(field) => (
              <Input
                {...field}
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            )}
          </Field>
          <Field label={t('history.to')}>
            {(field) => (
              <Input {...field} type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            )}
          </Field>
        </div>
        {!valid && <p className="text-sm text-danger">{t('history.invalidRange')}</p>}
        {list.isError && !list.isFetchNextPageError && (
          <Alert tone="danger">{errors.apiError(list.error)}</Alert>
        )}
        {list.isPending && valid && (
          <SkeletonGroup label={t('history.loading')} className="space-y-3">
            <SkeletonCard rows={3} />
            <SkeletonCard rows={2} />
          </SkeletonGroup>
        )}
        {first && first.total === 0 && (
          <Card>
            <p className="text-center text-sm text-muted-foreground">{t('history.empty')}</p>
          </Card>
        )}
        {first && first.total > 0 && (
          <PagedDays
            list={list}
            label={t('team.records')}
            sort={sort}
            sorts={TEAM_SORTS}
            onSort={setSort}
            showEmployee
          />
        )}
      </div>
    </div>
  );
}
