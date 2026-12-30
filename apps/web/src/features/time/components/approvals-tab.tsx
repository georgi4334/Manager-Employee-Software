import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { SkeletonCard, SkeletonGroup } from '@/components/ui/skeleton';
import { BottomToast } from '@/components/ui/toast';
import { useLoadMore } from '@/hooks/use-load-more';
import { useSheetPages } from '../api/get-timesheets';
import { useTimeErrors } from '../hooks/use-time-errors';
import { SheetCard, type SheetAction } from './sheet-card';

type Filter = 'submitted' | 'approved' | 'rejected' | 'all';

/** Weeks of the people the caller decides for, ten at a time. */
export function ApprovalsTab() {
  const { t } = useTranslation('time');
  const errors = useTimeErrors();
  const [status, setStatus] = useState<Filter>('submitted');
  const [toast, setToast] = useState<{ action: SheetAction; stamp: number } | null>(null);
  const list = useSheetPages(status);
  const pages = list.data?.pages ?? [];
  const sheets = pages.flatMap((page) => page.items);
  const total = pages[0]?.total ?? 0;
  const canLoad = Boolean(list.hasNextPage) && !list.isFetching && !list.isFetchNextPageError;
  const sentinel = useLoadMore<HTMLDivElement>(() => {
    if (canLoad) void list.fetchNextPage();
  }, canLoad);

  return (
    <div className="space-y-4">
      <Select
        className="sm:w-56"
        aria-label={t('approvals.filter')}
        value={status}
        onChange={(e) => setStatus(e.target.value as Filter)}
      >
        {(['submitted', 'approved', 'rejected', 'all'] as const).map((s) => (
          <option key={s} value={s}>
            {t(`approvals.filters.${s}`)}
          </option>
        ))}
      </Select>
      {list.isPending && (
        <SkeletonGroup label={t('loading')} className="space-y-2">
          <SkeletonCard rows={2} className="min-h-0" />
          <SkeletonCard rows={2} className="min-h-0" />
        </SkeletonGroup>
      )}
      {list.isError && !list.isFetchNextPageError && (
        <Card className="space-y-3 text-center">
          <Alert tone="danger">{errors.apiError(list.error)}</Alert>
          <Button onClick={() => void list.refetch()}>{t('retry')}</Button>
        </Card>
      )}
      {list.data && sheets.length === 0 && (
        <Card>
          <p className="text-center text-sm text-muted-foreground">{t('approvals.empty')}</p>
        </Card>
      )}
      {sheets.length > 0 && (
        <ul className="space-y-2" aria-label={t('tabs.approvals')}>
          {sheets.map((sheet) => (
            <SheetCard
              key={sheet.id}
              sheet={sheet}
              onDecided={(action) => setToast({ action, stamp: Date.now() })}
            />
          ))}
        </ul>
      )}
      <div ref={sentinel} aria-hidden="true" />
      {list.isFetchingNextPage && (
        <SkeletonGroup label={t('approvals.loadingMore')} className="space-y-2">
          <SkeletonCard rows={2} className="min-h-0" />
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
            {t('approvals.loadMore')}
          </Button>
          <p className="text-xs text-muted-foreground">
            {t('approvals.shown', { shown: sheets.length, total })}
          </p>
        </div>
      )}
      <BottomToast
        message={toast && t(`approvals.done.${toast.action}`)}
        stamp={toast?.stamp ?? 0}
        dismissLabel={t('approvals.dismiss')}
        onDismiss={() => setToast(null)}
      />
    </div>
  );
}
