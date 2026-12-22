import {
  addDays,
  ATTENDANCE_MODES,
  formatDuration,
  timeWeekChart,
  weekStartOf,
  type DashboardWidget,
} from '@intime/contracts';
import {
  CircleAlert,
  Gauge,
  Inbox,
  Timer,
  TriangleAlert,
  UserCheck,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { usePresence } from '@/features/attendance/hooks';
import { useCapacity } from '@/features/capacity/hooks';
import { LEAVE_PARAMS } from '@/features/inbox/use-inbox';
import { useLeaveRequests } from '@/features/leave/hooks';
import { cn } from '@/shared/lib/cn';
import { formatDay, formatList, formatNumber } from '@/shared/lib/format';
import { TargetBar } from '@/shared/ui/progress';
import { initials } from '@/shared/ui/tiles';
import {
  approvalUrgency,
  OTHER_SLOT,
  presenceSplit,
  shares,
  slotOf,
  WAIT_BUCKETS,
  weekPace,
  workdayLoad,
} from './chart-data';
import { ChartValues, HBars, MiniColumns, SegmentBar, SLOT_BG } from './charts';
import { useWidgetSpan } from './grid';
import { StatCard, type Tone } from './ui';
import { useLang, useToday } from './widget-parts';
import { useWeek } from '@/features/time/hooks';

/**
 * The figure cards on top of the dashboard (docs/adr/0045-dashboard-charts.md, "Figure cards"). Each leads with one
 * number; a small chart and its words follow, more of them as the card gets wider. Graphics are `aria-hidden`, every
 * value is also text.
 */

export function Stat({
  id,
  icon,
  tone,
  to,
  query,
  value,
  note,
  trend,
  chart,
}: {
  id: DashboardWidget;
  icon: LucideIcon;
  tone: Tone;
  to: string;
  query: { isPending: boolean; isError: boolean };
  value: ReactNode;
  note?: ReactNode;
  trend?: number[];
  chart?: ReactNode;
}) {
  const { t } = useLang();
  const ready = !query.isPending && !query.isError;
  return (
    <StatCard
      title={t(`widgets.${id}.title`)}
      icon={icon}
      tone={tone}
      to={to}
      value={query.isPending ? '…' : query.isError ? '–' : value}
      note={ready ? note : undefined}
      trend={ready ? trend : undefined}
      chart={ready ? chart : undefined}
    />
  );
}

/** Names with a swatch and a count on one wrapping line (a compact legend for small cards). */
function InlineLegend({
  items,
}: {
  items: { key: string; label: string; value: string; slot: number }[];
}) {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
      {items.map((item) => (
        <li key={item.key} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={cn('inline-block size-2 shrink-0 rounded-[2px]', SLOT_BG[item.slot])}
          />
          <span>{item.label}</span>
          <span className="tabular-nums text-muted-foreground">{item.value}</span>
        </li>
      ))}
    </ul>
  );
}

/** Initials of up to `max` people, then "+N"; the names are read from `label`. */
function Faces({
  people,
  max,
  label,
}: {
  people: { id: string; firstName: string; lastName: string }[];
  max: number;
  label: string;
}) {
  const { t } = useLang();
  const shown = people.slice(0, max);
  const more = people.length - shown.length;
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <ul className="flex -space-x-1.5" aria-hidden="true">
        {shown.map((p) => (
          <li
            key={p.id}
            className="grid size-7 place-items-center rounded-full border-2 border-surface bg-accent text-[0.625rem] font-semibold text-accent-foreground"
          >
            {initials(p.firstName, p.lastName)}
          </li>
        ))}
        {more > 0 && (
          <li className="grid size-7 place-items-center rounded-full border-2 border-surface bg-secondary text-[0.625rem] font-semibold text-secondary-foreground">
            {t('widgets.stat_presence.more', { count: more })}
          </li>
        )}
      </ul>
    </div>
  );
}

const fullName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`;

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
      to="/attendance?tab=team"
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

const NEXT_BY_SPAN = { 1: 0, 2: 2, 3: 4, 4: 4 } as const;

export function ApprovalsStat() {
  const { t, language } = useLang();
  const span = useWidgetSpan();
  const today = useToday();
  // the clock is read once per mount, so a render stays pure
  const [now] = useState(() => Date.now());
  // the inbox's own query: the same cache, so a decision anywhere updates both
  const query = useLeaveRequests(LEAVE_PARAMS);
  const pending = (query.data?.items ?? []).filter((r) => r.status === 'pending' && r.canApprove);
  const urgency = approvalUrgency(pending, today, now);
  const next = [...pending]
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(0, NEXT_BY_SPAN[span]);
  const range = (from: string, to: string) =>
    from === to
      ? formatDay(from, language, { day: 'numeric', month: 'short' })
      : t('widgets.stat_approvals.range', {
          from: formatDay(from, language, { day: 'numeric', month: 'short' }),
          to: formatDay(to, language, { day: 'numeric', month: 'short' }),
        });
  return (
    <Stat
      id="stat_approvals"
      icon={Inbox}
      tone="warning"
      to="/leave?tab=approvals"
      query={query}
      value={formatNumber(pending.length, language)}
      note={
        pending.length > 0 ? t('widgets.stat_approvals.note') : t('widgets.stat_approvals.none')
      }
      chart={
        pending.length > 0 && (
          <>
            <div className="space-y-0.5 text-xs">
              {urgency.soon > 0 && (
                <p className="flex items-center gap-1 font-medium text-warning">
                  <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
                  {t('widgets.stat_approvals.soon', { count: urgency.soon })}
                </p>
              )}
              <p className="text-muted-foreground">
                {urgency.oldestDays
                  ? t('widgets.stat_approvals.oldest', { count: urgency.oldestDays })
                  : t('widgets.stat_approvals.oldestToday')}
              </p>
            </div>
            <MiniColumns
              height="h-10"
              max={Math.max(...WAIT_BUCKETS.map((b) => urgency.buckets[b]), 1)}
              columns={WAIT_BUCKETS.map((bucket) => {
                const count = urgency.buckets[bucket];
                return {
                  key: bucket,
                  label: t(`widgets.stat_approvals.ageShort.${bucket}`),
                  title: `${t(`widgets.stat_approvals.age.${bucket}`)}: ${count}`,
                  value: count,
                  text: formatNumber(count, language),
                  state: bucket === 'late' && count > 0 ? 'warning' : 'normal',
                };
              })}
            />
            <ChartValues
              label={t('widgets.stat_approvals.ages')}
              items={WAIT_BUCKETS.map(
                (b) => `${t(`widgets.stat_approvals.age.${b}`)}: ${urgency.buckets[b]}`,
              )}
            />
            {next.length > 0 && (
              <ul className="divide-y divide-border border-t border-border">
                {next.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-baseline justify-between gap-2 py-1.5 text-xs"
                  >
                    <span className="min-w-0 truncate font-medium">{fullName(r.employee)}</span>
                    <span className="shrink-0 text-muted-foreground">
                      {range(r.startDate, r.endDate)} ·{' '}
                      {t('widgets.stat_approvals.days', {
                        count: r.days,
                        formatted: formatNumber(r.days, language),
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )
      }
    />
  );
}

export function HoursStat() {
  const { t, language } = useLang();
  const span = useWidgetSpan();
  const today = useToday();
  const query = useWeek(weekStartOf(today));
  const week = query.data;
  const chart = week ? timeWeekChart(week) : null;
  const total = week?.totalMinutes ?? 0;
  const billable = week?.billableMinutes ?? 0;
  const [share] = shares([billable, Math.max(0, total - billable)]);
  const pace = chart ? weekPace(total, chart.days, today) : null;
  const dayName = (date: string, form: 'narrow' | 'short' | 'long') =>
    formatDay(date, language, { weekday: form });
  return (
    <Stat
      id="stat_hours"
      icon={Timer}
      tone="primary"
      to="/time"
      query={query}
      value={formatDuration(total)}
      note={t('widgets.stat_hours.share', { percent: share ?? 0 })}
      chart={
        chart &&
        pace && (
          <>
            {pace.target > 0 && (
              <div className="space-y-0.5">
                <p className="flex flex-wrap justify-between gap-x-2 text-xs">
                  <span>
                    {t('widgets.stat_hours.ofTarget', {
                      logged: formatDuration(total),
                      target: formatDuration(pace.target),
                    })}
                  </span>
                  <span
                    className={pace.onPace ? 'text-muted-foreground' : 'font-medium text-warning'}
                  >
                    {pace.onPace
                      ? t('widgets.stat_hours.onPace')
                      : t('widgets.stat_hours.behind', { expected: formatDuration(pace.expected) })}
                  </span>
                </p>
                <TargetBar value={total} target={pace.target} thin />
              </div>
            )}
            <MiniColumns
              max={chart.scale}
              reference={{ value: 480, label: t('widgets.stat_hours.dayLine') }}
              columns={chart.days.map((d) => ({
                key: d.date,
                label: dayName(d.date, span === 1 ? 'narrow' : 'short'),
                title: `${dayName(d.date, 'long')}: ${formatDuration(d.total)}`,
                value: d.total,
                state: d.date > today ? 'future' : 'normal',
                today: d.date === today,
                quiet: d.target === 0,
                segments: [
                  { key: 'b', value: d.billable, slot: 1, title: t('widgets.time.billable') },
                  {
                    key: 'n',
                    value: d.nonBillable,
                    slot: OTHER_SLOT,
                    title: t('widgets.time.notBillable'),
                  },
                ],
              }))}
            />
            <ChartValues
              label={t('widgets.stat_hours.values')}
              items={chart.days.map((d) =>
                d.date > today
                  ? t('widgets.stat_hours.notYet', { day: dayName(d.date, 'long') })
                  : `${dayName(d.date, 'long')}: ${formatDuration(d.total)}`,
              )}
            />
            {span > 2 && chart.projects.length > 0 && (
              <HBars
                max={chart.projects[0]!.total}
                items={chart.projects.slice(0, 3).map((p) => ({
                  key: p.projectId,
                  label: p.name,
                  value: p.total,
                  text: formatDuration(p.total),
                }))}
              />
            )}
          </>
        )
      }
    />
  );
}

/** Planned share of the available time, in whole percent (0 when nothing is available). */
export const loadPercent = (planned: number, available: number) =>
  available > 0 ? Math.round((planned / available) * 100) : 0;

export function WorkloadStat() {
  const { t, language } = useLang();
  const span = useWidgetSpan();
  const today = useToday();
  const from = weekStartOf(today);
  const query = useCapacity({ from, to: addDays(from, 6), projectId: '', q: '', page: 1 });
  const people = query.data?.items ?? [];
  const available = people.reduce((s, p) => s + p.availableMinutes, 0);
  const planned = people.reduce((s, p) => s + p.plannedMinutes, 0);
  const percent = loadPercent(planned, available);
  const level =
    available === 0 ? 'none' : percent > 100 ? 'over' : percent >= 85 ? 'busy' : 'balanced';
  const days = workdayLoad(people);
  const over = people.filter((p) => p.level === 'over');
  const free = people.filter((p) => p.level === 'free').length;
  const dayName = (date: string, form: 'narrow' | 'short' | 'long') =>
    formatDay(date, language, { weekday: form });
  return (
    <Stat
      id="stat_workload"
      icon={Gauge}
      tone="info"
      to="/capacity"
      query={query}
      value={`${percent} %`}
      note={t(`widgets.stat_workload.level.${level}`)}
      chart={
        available > 0 && (
          <>
            <div className="space-y-0.5 text-xs">
              <p className="flex flex-wrap gap-x-3">
                {over.length > 0 && (
                  <span className="flex items-center gap-1 font-medium text-danger">
                    <CircleAlert className="size-3.5 shrink-0" aria-hidden="true" />
                    {t('widgets.stat_workload.over', { count: over.length })}
                  </span>
                )}
                {free > 0 && (
                  <span className="text-muted-foreground">
                    {t('widgets.stat_workload.free', { count: free })}
                  </span>
                )}
              </p>
              {span > 1 && over.length > 0 && (
                <p className="truncate text-muted-foreground">
                  {formatList(
                    over.map((p) => fullName(p.employee)),
                    language,
                  )}
                </p>
              )}
            </div>
            <MiniColumns
              max={Math.max(120, ...days.map((d) => d.percent))}
              reference={{ value: 100, label: '100 %' }}
              columns={days.map((d) => ({
                key: d.date,
                label: dayName(d.date, span === 1 ? 'narrow' : 'short'),
                title: `${dayName(d.date, 'long')}: ${d.percent} %`,
                value: d.percent,
                state: d.percent > 100 ? 'over' : 'normal',
                today: d.date === today,
              }))}
            />
            <ChartValues
              label={t('widgets.stat_workload.values')}
              items={days.map((d) => `${dayName(d.date, 'long')}: ${d.percent} %`)}
            />
            <div className="space-y-0.5">
              <p className="text-xs">
                {t('widgets.stat_workload.plannedOf', {
                  planned: formatDuration(planned),
                  available: formatDuration(available),
                })}
              </p>
              {span > 1 && (
                <TargetBar
                  value={planned}
                  target={available}
                  thin
                  tone={percent > 100 ? 'danger' : 'info'}
                />
              )}
            </div>
          </>
        )
      }
    />
  );
}
