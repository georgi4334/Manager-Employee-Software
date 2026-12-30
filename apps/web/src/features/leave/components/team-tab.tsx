import { addDays } from '@intime/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAbsences } from '@/api/leave/get-leave-requests';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { SkeletonCard, SkeletonGroup } from '@/components/ui/skeleton';
import { useLoadMore } from '@/hooks/use-load-more';
import { useLeaveErrors } from '../hooks/use-leave-errors';
import { RequestRow } from './request-row';

/** Who is off in a period, for the people the caller may see (the server applies the scope). */
export function TeamTab({ today }: { today: string }) {
  const { t } = useTranslation('leave');
  const errors = useLeaveErrors();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(addDays(today, 30));
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to) && from <= to;
  const list = useAbsences(from, to, valid);
  const pages = list.data?.pages ?? [];
  const absences = pages.flatMap((page) => page.items);
  const total = pages[0]?.total ?? 0;
  const canLoad = Boolean(list.hasNextPage) && !list.isFetching && !list.isFetchNextPageError;
  const sentinel = useLoadMore<HTMLDivElement>(() => {
    if (canLoad) void list.fetchNextPage();
  }, canLoad);

  return (
    <div className="space-y-3">
      <h2 className="text-base font-semibold">{t('team.title')}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('team.from')}>
          {(field) => (
            <Input {...field} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          )}
        </Field>
        <Field label={t('team.to')}>
          {(field) => (
            <Input {...field} type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          )}
        </Field>
      </div>
      {list.isLoading && (
        <SkeletonGroup label={t('loading')} className="space-y-2">
          <SkeletonCard rows={1} className="min-h-0" />
          <SkeletonCard rows={1} className="min-h-0" />
        </SkeletonGroup>
      )}
      {list.isError && !list.isFetchNextPageError && (
        <Alert tone="danger">{errors.apiError(list.error)}</Alert>
      )}
      {valid && list.data && absences.length === 0 && (
        <Card>
          <p className="text-center text-sm text-muted-foreground">{t('team.empty')}</p>
        </Card>
      )}
      {absences.length > 0 && (
        <ul className="space-y-2" aria-label={t('team.title')}>
          {absences.map((request) => (
            <RequestRow key={request.id} request={request} showEmployee cancel />
          ))}
        </ul>
      )}
      <div ref={sentinel} aria-hidden="true" />
      {list.isFetchingNextPage && (
        <SkeletonGroup label={t('team.loadingMore')} className="space-y-2">
          <SkeletonCard rows={1} className="min-h-0" />
          <SkeletonCard rows={1} className="min-h-0" />
        </SkeletonGroup>
      )}
      {list.isFetchNextPageError && <Alert tone="danger">{errors.apiError(list.error)}</Alert>}
      {list.hasNextPage && (
        <div className="flex flex-col items-center gap-1 pt-1">
          <Button
            variant="secondary"
            onClick={() => void list.fetchNextPage()}
            disabled={list.isFetching}
          >
            {t('team.loadMore')}
          </Button>
          <p className="text-xs text-muted-foreground">
            {t('team.shown', { shown: absences.length, total })}
          </p>
        </div>
      )}
      {absences.length > 0 && !list.hasNextPage && (
        <p className="pt-1 text-center text-sm text-muted-foreground">
          {t('team.allShown', { count: total })}
        </p>
      )}
    </div>
  );
}
