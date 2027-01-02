import { TEAM_DAY_STATES, weekStartOf } from '@intime/contracts';
import { MapPinned } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { paths } from '@/config/paths';
import { useTeamWeek } from '@/features/attendance/api/get-team-week';
import { SegmentBar } from '@/features/dashboard/components/charts/segment-bar';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { OTHER_SLOT, slotOf } from '@/features/dashboard/utils/chart-data';
import { useToday } from '@/hooks/use-today';
import { formatList, formatNumber } from '@/utils/format';
import { Faces, fullName, InlineLegend, Stat } from './stat-parts';
import { useLang } from './widget-parts';

/** Who is in the office today, and where the others are (docs/adr/0056-who-is-in.md). */
export function TeamWeekStat() {
  const { t, language } = useLang();
  const { t: ta } = useTranslation('attendance');
  const span = useWidgetSpan();
  const today = useToday();
  const query = useTeamWeek(weekStartOf(today));
  const pages = query.data?.pages ?? [];
  const total = pages[0]?.total ?? 0;
  // On a weekend without work nobody has a day.
  const count = pages[0]?.counts.find((day) => day.date === today);
  const people = pages.flatMap((page) => page.items);
  const inOffice = people
    .filter((p) => p.days.some((d) => d.date === today && d.state === 'office'))
    .map((p) => p.employee);
  const parts = TEAM_DAY_STATES.map((state, i) => ({
    key: state,
    slot: state === 'unset' ? OTHER_SLOT : slotOf(i),
    label: ta(`week.state.${state}`),
    value: count?.[state] ?? 0,
  })).filter((part) => part.value > 0);
  return (
    <Stat
      id="stat_team_week"
      icon={MapPinned}
      tone="info"
      to={paths.attendance.getHref({ tab: 'week' })}
      query={query}
      value={formatNumber(count?.office ?? 0, language)}
      note={t('widgets.stat_team_week.note', {
        count: total,
        total: formatNumber(total, language),
      })}
      chart={
        parts.length > 0 && (
          <>
            <SegmentBar segments={parts.map((p) => ({ ...p, title: `${p.label}: ${p.value}` }))} />
            <InlineLegend
              items={parts.map((p) => ({ ...p, value: formatNumber(p.value, language) }))}
            />
            {/* names only when everybody is loaded: a part of them would read like all */}
            {span > 1 && inOffice.length > 0 && people.length === total && (
              <>
                <Faces people={inOffice} max={span === 2 ? 6 : 12} label={ta('week.inOffice')} />
                <p className="sr-only">{formatList(inOffice.map(fullName), language)}</p>
              </>
            )}
          </>
        )
      }
    />
  );
}
