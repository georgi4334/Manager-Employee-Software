import { addDays } from '@intime/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SkeletonGroup, Skeleton, SkeletonStatCard, SkeletonCard } from '@/components/ui/skeleton';
import { TabList } from '@/components/ui/tabs';
import { useAnalytics } from '@/features/analytics/api/get-analytics';
import { useMessages } from '@/hooks/use-messages';
import { useToday } from '@/hooks/use-today';
import { formatDay } from '@/utils/format';
import { Dashboard } from './analytics-dashboard';

const PERIODS = [7, 30, 90, 365] as const;

export default function AnalyticsPage() {
  const { t, i18n } = useTranslation('analytics');
  const language = i18n.resolvedLanguage ?? 'en';
  const messages = useMessages();
  const today = useToday();
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);
  const from = addDays(today, -(days - 1));
  const query = useAnalytics(from, today);
  const data = query.data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-2xl space-y-1">
          <h1 className="text-2xl font-semibold">{t('title')}</h1>
          <p className="text-sm text-muted-foreground">{t('intro')}</p>
        </div>
        <div className="w-full space-y-1 sm:w-auto">
          <TabList
            mode="toggle"
            label={t('period.label')}
            tabs={PERIODS.map((d) => ({
              name: String(d),
              label: t('period.lastDays', { count: d }),
            }))}
            value={String(days)}
            onChange={(name) => setDays(Number(name) as (typeof PERIODS)[number])}
          />
          <p className="text-right text-xs text-muted-foreground">
            {t('period.range', { from: formatDay(from, language), to: formatDay(today, language) })}
          </p>
        </div>
      </div>

      {query.isPending && (
        <SkeletonGroup label={t('loading')} className="space-y-4">
          <Skeleton className="h-4 w-56 max-w-full" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <SkeletonStatCard key={i} />
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard className="lg:col-span-2" rows={5} />
          </div>
        </SkeletonGroup>
      )}
      {query.isError && (
        <Card className="space-y-3 text-center">
          <Alert tone="danger">{messages.apiError(query.error)}</Alert>
          <Button onClick={() => void query.refetch()}>{t('retry')}</Button>
        </Card>
      )}
      {data && <Dashboard data={data} language={language} />}
    </div>
  );
}
