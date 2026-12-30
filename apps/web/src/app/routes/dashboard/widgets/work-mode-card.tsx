import { ATTENDANCE_MODES, formatDuration } from '@intime/contracts';
import { MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { paths } from '@/config/paths';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { Muted } from '@/features/dashboard/components/ui';
import { slotOf } from '@/features/dashboard/utils/chart-data';
import { formatNumber } from '@/utils/format';
import { Period, Withheld, PieSplit } from './chart-parts';
import { useLang, useDashboardAnalytics, Card, ANALYTICS_WEEKS, State } from './widget-parts';

export function WorkModeCard() {
  const { t, language } = useLang();
  const { t: ta } = useTranslation('analytics');
  const span = useWidgetSpan();
  const query = useDashboardAnalytics();
  const attendance = query.data?.attendance;
  const parts = (attendance?.byMode ?? []).map((m) => ({
    key: m.mode,
    // the mode keeps its colour whatever the server's order or the share
    slot: slotOf(ATTENDANCE_MODES.indexOf(m.mode)),
    label: ta(`mode.${m.mode}`),
    value: m.records,
  }));
  return (
    <Card id="chart_work_mode" icon={MapPin} to={paths.analytics.getHref()}>
      <Period>{t('lastWeeks', { count: ANALYTICS_WEEKS })}</Period>
      <State query={query}>
        {attendance &&
          (attendance.byMode === null ? (
            <Withheld />
          ) : parts.every((p) => p.value === 0) ? (
            <Muted>{t('widgets.chart_work_mode.empty')}</Muted>
          ) : (
            <div className="space-y-3">
              {span > 1 && (
                <p className="text-sm">
                  {t('widgets.chart_work_mode.summary', {
                    count: attendance.records,
                    records: formatNumber(attendance.records, language),
                    hours: formatDuration(attendance.workedMinutes),
                  })}
                </p>
              )}
              <PieSplit
                parts={parts}
                valueText={(v) =>
                  t('widgets.chart_work_mode.records', {
                    count: v,
                    formattedCount: formatNumber(v, language),
                  })
                }
                stacked={span === 1}
                center={
                  <span className="leading-tight">
                    <span className="block text-xl font-semibold tabular-nums">
                      {formatNumber(attendance.records, language)}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {t('widgets.chart_work_mode.recordsWord', { count: attendance.records })}
                    </span>
                  </span>
                }
              />
            </div>
          ))}
      </State>
    </Card>
  );
}
