import { SYSTEM_LEAVE_TYPE_KEYS } from '@intime/contracts';
import { PieChart as PieChartIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { paths } from '@/config/paths';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { Muted } from '@/features/dashboard/components/ui';
import { slotOf, OTHER_SLOT, foldOthers } from '@/features/dashboard/utils/chart-data';
import { useTypeName } from '@/features/leave/utils/names';
import { formatNumber } from '@/utils/format';
import { Period, Withheld, wide, Split } from './chart-parts';
import { useLang, useDashboardAnalytics, Card, ANALYTICS_WEEKS, State } from './widget-parts';

/* ---------- People & absence ---------- */

export function AbsenceTypesCard() {
  const { t, language } = useLang();
  const { t: tl } = useTranslation('leave');
  const span = useWidgetSpan();
  const typeName = useTypeName();
  const query = useDashboardAnalytics();
  const absence = query.data?.absence;
  const byType = absence?.byType;
  let custom = 0;
  const all = (byType ?? []).map((row, i) => ({
    key: row.key ?? row.name ?? `other-${i}`,
    // Slots follow the leave type, never the rank: system keys first in catalog order, then the workspace's own types.
    slot: row.key
      ? slotOf(SYSTEM_LEAVE_TYPE_KEYS.indexOf(row.key))
      : row.name
        ? slotOf(SYSTEM_LEAVE_TYPE_KEYS.length + custom++)
        : OTHER_SLOT,
    label: row.key || row.name ? typeName({ key: row.key, name: row.name }) : tl('absent'),
    value: row.days,
  }));
  const folded = foldOthers(all, span === 1 ? 3 : 6);
  const parts = [
    ...folded.parts,
    ...(folded.other > 0
      ? [{ key: 'other', slot: OTHER_SLOT, label: t('other'), value: folded.other }]
      : []),
  ];
  const days = (value: number) =>
    t('days', { count: value, formattedCount: formatNumber(value, language) });
  return (
    <Card id="chart_absence_types" icon={PieChartIcon} to={paths.analytics.getHref()}>
      <Period>{t('lastWeeks', { count: ANALYTICS_WEEKS })}</Period>
      <State query={query}>
        {absence &&
          (byType === null ? (
            <Withheld />
          ) : parts.length === 0 ? (
            <Muted>{t('widgets.chart_absence_types.empty')}</Muted>
          ) : (
            <div className="space-y-3">
              <p className="text-sm">
                {t('widgets.chart_absence_types.total', { days: days(absence.days) })}
                {wide(span) && absence.daysPerPerson !== null && (
                  <span className="text-muted-foreground">
                    {' · '}
                    {t('widgets.chart_absence_types.perPerson', {
                      days: days(absence.daysPerPerson),
                    })}
                  </span>
                )}
              </p>
              <Split
                parts={parts}
                valueText={days}
                size={span === 1 ? 'thin' : 'tall'}
                columns={wide(span) ? 2 : 1}
              />
            </div>
          ))}
      </State>
    </Card>
  );
}
