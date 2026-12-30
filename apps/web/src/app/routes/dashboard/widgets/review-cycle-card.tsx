import { ClipboardCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { paths } from '@/config/paths';
import { HBars } from '@/features/dashboard/components/charts/h-bars';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { Muted } from '@/features/dashboard/components/ui';
import { formatNumber } from '@/utils/format';
import { useLang, useDashboardAnalytics, Card, State } from './widget-parts';

export function ReviewCycleCard() {
  const { t, language } = useLang();
  const { t: ta } = useTranslation('analytics');
  const span = useWidgetSpan();
  const query = useDashboardAnalytics();
  const cycle = query.data?.company?.reviews ?? null;
  const steps = cycle
    ? (['selfSubmitted', 'managerSubmitted', 'released'] as const).map((step) => ({
        step,
        count: cycle[step],
      }))
    : [];
  return (
    <Card
      id="chart_review_cycle"
      icon={ClipboardCheck}
      to={paths.reviews.list.getHref({ tab: 'cycles' })}
    >
      <State query={query}>
        {query.data &&
          (!cycle ? (
            <Muted>{t('widgets.chart_review_cycle.none')}</Muted>
          ) : (
            <div className="space-y-3">
              <p className="text-sm">
                <span className="font-semibold">{cycle.name}</span>{' '}
                <span className="text-muted-foreground">
                  {t(`widgets.chart_review_cycle.status.${cycle.status}`)}
                </span>
              </p>
              <HBars
                max={Math.max(cycle.total, 1)}
                items={steps.slice(0, span === 1 ? 2 : 3).map(({ step, count }) => ({
                  key: step,
                  label: ta(`company.review.${step}`),
                  value: count,
                  text: t('widgets.chart_review_cycle.of', {
                    done: formatNumber(count, language),
                    total: formatNumber(cycle.total, language),
                  }),
                }))}
              />
            </div>
          ))}
      </State>
    </Card>
  );
}
