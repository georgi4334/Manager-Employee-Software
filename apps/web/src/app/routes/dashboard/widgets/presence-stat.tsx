import { ATTENDANCE_MODES } from '@intime/contracts';
import { UserCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { paths } from '@/config/paths';
import { usePresence } from '@/features/attendance/api/get-presence';
import { SegmentBar } from '@/features/dashboard/components/charts/segment-bar';
import { useWidgetSpan } from '@/features/dashboard/components/grid';
import { OTHER_SLOT, slotOf } from '@/features/dashboard/utils/chart-data';
import { presenceSplit } from '@/features/dashboard/utils/figure-data';
import { formatNumber, formatList } from '@/utils/format';
import { Stat, InlineLegend, Faces, fullName } from './stat-parts';
import { useLang } from './widget-parts';

const PRESENCE_PARTS = ['working', 'done', 'leave', 'none'] as const;

export function PresenceStat() {
  const { t, language } = useLang();
  const { t: ta } = useTranslation('analytics');
  const span = useWidgetSpan();
  const query = usePresence();
  const items = query.data?.items ?? [];
  const split = presenceSplit(items);
  const parts = PRESENCE_PARTS.map((key, i) => ({
    key,
    slot: key === 'none' ? OTHER_SLOT : slotOf(i),
    label: t(`widgets.stat_presence.state.${key}`),
    value: split[key],
  }));
  const working = items.filter((i) => i.state === 'working').map((i) => i.employee);
  const onLeave = items.filter((i) => i.state === 'leave').map((i) => i.employee);
  const modes = ATTENDANCE_MODES.map((mode, i) => ({
    key: mode,
    slot: slotOf(i),
    label: ta(`mode.${mode}`),
    value: split.modes[mode],
  }));
  const hasModes = modes.some((m) => m.value > 0);
  return (
    <Stat
      id="stat_presence"
      icon={UserCheck}
      tone="success"
      to={paths.attendance.getHref({ tab: 'team' })}
      query={query}
      value={formatNumber(split.in, language)}
      note={t('widgets.stat_presence.of', {
        count: items.length,
        total: formatNumber(items.length, language),
      })}
      chart={
        items.length > 0 && (
          <>
            <SegmentBar segments={parts.map((p) => ({ ...p, title: `${p.label}: ${p.value}` }))} />
            <InlineLegend
              items={parts
                .filter((p) => p.value > 0)
                .map((p) => ({ ...p, value: formatNumber(p.value, language) }))}
            />
            {span > 1 && working.length > 0 && (
              <>
                <Faces
                  people={working}
                  max={span === 2 ? 6 : 12}
                  label={t('widgets.stat_presence.workingNow')}
                />
                <p className="sr-only">{formatList(working.map(fullName), language)}</p>
              </>
            )}
            {span > 1 && hasModes && (
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">{t('widgets.stat_presence.modes')}</p>
                <SegmentBar
                  segments={modes.map((m) => ({ ...m, title: `${m.label}: ${m.value}` }))}
                />
                <InlineLegend
                  items={modes
                    .filter((m) => m.value > 0)
                    .map((m) => ({ ...m, value: formatNumber(m.value, language) }))}
                />
              </div>
            )}
            {span > 2 && onLeave.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {t('widgets.stat_presence.onLeave', {
                  names: formatList(onLeave.map(fullName), language),
                })}
              </p>
            )}
          </>
        )
      }
    />
  );
}
