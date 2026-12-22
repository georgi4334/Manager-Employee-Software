import {
  addDays,
  ATTENDANCE_MODES,
  budgetUsage,
  formatDuration,
  GOAL_STATUSES,
  MAX_REPORT_DAYS,
  SYSTEM_LEAVE_TYPE_KEYS,
  TASK_STATUSES,
  timeWeekChart,
  weekStartOf,
  type BudgetLevel,
  type DashboardWidget,
} from '@intime/contracts';
import {
  Activity,
  Building2,
  CalendarRange,
  ChartNoAxesCombined,
  ClipboardCheck,
  Flag,
  Grid3x3,
  HeartPulse,
  KanbanSquare,
  MapPin,
  PieChart as PieChartIcon,
  Timer,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useCapacity } from '@/features/capacity/hooks';
import { useLeaveRequests } from '@/features/leave/hooks';
import { useTypeName } from '@/features/leave/names';
import { useProjects } from '@/features/projects/hooks';
import { useReport, useWeek } from '@/features/time/hooks';
import { formatDay, formatNumber } from '@/shared/lib/format';
import {
  average,
  foldOthers,
  heatLevel,
  lanesBy,
  niceMax,
  OTHER_SLOT,
  shares,
  slotOf,
  type HeatLevel,
} from './chart-data';
import {
  ChartValues,
  HEAT_BG,
  PieChart,
  Heatmap,
  HBars,
  Legend,
  SegmentBar,
  StackedColumns,
  Timeline,
  TrendLine,
  type HBar,
  type LegendItem,
  type PieSlice,
  type Segment,
} from './charts';
import { useWidgetSpan } from './grid';
import { Muted, Sparkline } from './ui';
import {
  ANALYTICS_WEEKS,
  Card,
  State,
  useDashboardAnalytics,
  useLang,
  useTaskTotal,
  useToday,
} from './widget-parts';

/*
 * Chart widgets (docs/adr/0045-dashboard-charts.md). Every one has three views by width (useWidgetSpan): a quarter shows
 * the figure and the smallest mark, a half the chart, three quarters and full the chart with every value and more data.
 */

const wide = (span: number) => span >= 3;

/** "Last 12 weeks" under a chart title, so the period is never a guess. */
function Period({ children }: { children: ReactNode }) {
  return <p className="-mt-2 mb-3 text-xs text-muted-foreground">{children}</p>;
}

/** The one number a compact view leads with, and what it means. */
function Figure({ value, note }: { value: ReactNode; note?: ReactNode }) {
  return (
    <div className="mb-3">
      <p className="text-2xl font-semibold">{value}</p>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
    </div>
  );
}

function Withheld() {
  const { t } = useTranslation('analytics');
  return <Muted>{t('suppressed')}</Muted>;
}

/** Segments plus their legend for one whole: values and shares in text, the bar is decoration. */
function Split({
  parts,
  valueText,
  size,
  columns = 1,
}: {
  parts: { key: string; label: string; value: number; slot: number }[];
  valueText: (value: number) => string;
  size: 'thin' | 'tall';
  columns?: 1 | 2 | 3;
}) {
  const { t } = useLang();
  const percents = shares(parts.map((p) => p.value));
  const segments: Segment[] = parts.map((p, i) => ({
    key: p.key,
    value: p.value,
    slot: p.slot,
    title: t('partTitle', { label: p.label, value: valueText(p.value), percent: percents[i] }),
  }));
  const legend: LegendItem[] = parts.map((p, i) => ({
    key: p.key,
    label: p.label,
    value: t('partValue', { value: valueText(p.value), percent: percents[i] }),
    slot: p.slot,
  }));
  return (
    <div className="space-y-3">
      <SegmentBar segments={segments} size={size} />
      <Legend items={legend} columns={columns} />
    </div>
  );
}

/** One whole of at most three parts as a pie beside (or above) its legend; ADR 0045 allows nothing larger. */
function PieSplit({
  parts,
  valueText,
  stacked,
  center,
}: {
  parts: { key: string; label: string; value: number; slot: number }[];
  valueText: (value: number) => string;
  stacked: boolean;
  /** The whole, written in the donut's hole. */
  center?: ReactNode;
}) {
  const { t } = useLang();
  const percents = shares(parts.map((p) => p.value));
  const slices: PieSlice[] = parts.map((p, i) => ({
    key: p.key,
    value: p.value,
    slot: p.slot,
    title: t('partTitle', { label: p.label, value: valueText(p.value), percent: percents[i] }),
  }));
  const legend: LegendItem[] = parts.map((p, i) => ({
    key: p.key,
    label: p.label,
    value: t('partValue', { value: valueText(p.value), percent: percents[i] }),
    slot: p.slot,
  }));
  return (
    <div className={stacked ? 'space-y-3' : 'flex items-center gap-5'}>
      <PieChart slices={slices} hole={0.62} className={stacked ? 'mx-auto w-32' : 'w-40'}>
        {center}
      </PieChart>
      <div className="min-w-0 flex-1">
        <Legend items={legend} />
      </div>
    </div>
  );
}

/* ---------- Time & projects ---------- */

/** My hours this week: billable and not billable per day against the 8-hour line (ADR 0015 chart data). */
export function TimeChartCard() {
  const { t, language } = useLang();
  const span = useWidgetSpan();
  const today = useToday();
  const query = useWeek(weekStartOf(today));
  const chart = query.data ? timeWeekChart(query.data) : null;
  const legend = (billable: number, nonBillable: number): LegendItem[] => [
    {
      key: 'billable',
      label: t('widgets.time.billable'),
      value: formatDuration(billable),
      slot: 1,
    },
    {
      key: 'not',
      label: t('widgets.time.notBillable'),
      value: formatDuration(nonBillable),
      slot: OTHER_SLOT,
    },
  ];
  return (
    <Card id="time" icon={Timer} to="/time">
      <State query={query}>
        {chart && (
          <div className="space-y-3">
            <p className="text-sm">
              {t('widgets.time.total', { duration: formatDuration(chart.total) })}{' '}
              <span className="text-muted-foreground">
                {t('widgets.time.share', { percent: chart.sharePercent })}
              </span>
            </p>
            {span === 1 ? (
              <>
                <SegmentBar
                  segments={[
                    { key: 'b', value: chart.billable, slot: 1, title: t('widgets.time.billable') },
                    {
                      key: 'n',
                      value: chart.nonBillable,
                      slot: OTHER_SLOT,
                      title: t('widgets.time.notBillable'),
                    },
                  ]}
                />
                <Legend items={legend(chart.billable, chart.nonBillable)} />
              </>
            ) : (
              <div className={wide(span) ? 'grid gap-6 md:grid-cols-[3fr_2fr]' : 'space-y-3'}>
                <div className="space-y-3">
                  <StackedColumns
                    max={chart.scale}
                    target={{ value: 480, label: t('widgets.time.target') }}
                    columns={chart.days.map((d) => ({
                      key: d.date,
                      label: formatDay(d.date, language, { weekday: 'short' }),
                      text: formatDuration(d.total),
                      segments: [
                        {
                          key: 'b',
                          value: d.billable,
                          slot: 1,
                          title: `${t('widgets.time.billable')} ${formatDuration(d.billable)}`,
                        },
                        {
                          key: 'n',
                          value: d.nonBillable,
                          slot: OTHER_SLOT,
                          title: `${t('widgets.time.notBillable')} ${formatDuration(d.nonBillable)}`,
                        },
                      ],
                    }))}
                  />
                  <Legend items={legend(chart.billable, chart.nonBillable)} columns={2} />
                </div>
                {wide(span) && (
                  <section className="space-y-2">
                    <h3 className="text-sm font-semibold">{t('widgets.time.byProject')}</h3>
                    {chart.projects.length === 0 ? (
                      <Muted>{t('widgets.time.noProjects')}</Muted>
                    ) : (
                      <HBars
                        max={niceMax(chart.projects.map((p) => p.total))}
                        items={chart.projects.slice(0, 6).map((p) => ({
                          key: p.projectId,
                          label: p.name,
                          value: p.total,
                          text: formatDuration(p.total),
                          note: p.code,
                        }))}
                      />
                    )}
                  </section>
                )}
              </div>
            )}
            <ChartValues
              label={t('widgets.time.values')}
              items={chart.days.map((d) =>
                t('widgets.time.day', {
                  day: formatDay(d.date, language, { weekday: 'long' }),
                  total: formatDuration(d.total),
                  billable: formatDuration(d.billable),
                }),
              )}
            />
          </div>
        )}
      </State>
    </Card>
  );
}

function HoursTrendCard() {
  const { t, language } = useLang();
  const { t: ta } = useTranslation('analytics');
  const span = useWidgetSpan();
  const query = useDashboardAnalytics();
  const weeks = query.data?.time.weeks ?? [];
  const shown = span === 2 ? weeks.slice(-8) : weeks;
  const avg = average(shown.map((w) => w.minutes));
  const last = weeks[weeks.length - 1];
  const weekLabel = (date: string) => formatDay(date, language, { day: 'numeric', month: 'short' });
  return (
    <Card id="chart_hours_trend" icon={ChartNoAxesCombined} to="/analytics">
      <Period>{t('lastWeeks', { count: span === 2 ? 8 : ANALYTICS_WEEKS })}</Period>
      <State query={query}>
        {query.data &&
          (weeks.every((w) => w.minutes === 0) ? (
            <Muted>{t('widgets.chart_hours_trend.empty')}</Muted>
          ) : (
            <div className="space-y-3">
              {span === 1 ? (
                <>
                  <Figure
                    value={formatDuration(last?.minutes ?? 0)}
                    note={t('widgets.chart_hours_trend.lastWeek')}
                  />
                  <Sparkline values={weeks.map((w) => w.minutes)} className="h-10 text-chart-2" />
                  <p className="text-sm text-muted-foreground">
                    {t('widgets.chart_hours_trend.average', {
                      value: formatDuration(Math.round(avg)),
                    })}
                  </p>
                </>
              ) : (
                <TrendLine
                  height={wide(span) ? 'h-40' : 'h-28'}
                  max={niceMax(shown.map((w) => w.minutes))}
                  average={{
                    value: avg,
                    label: t('widgets.chart_hours_trend.average', {
                      value: formatDuration(Math.round(avg)),
                    }),
                  }}
                  endText={formatDuration(last?.minutes ?? 0)}
                  points={shown.map((w) => ({
                    key: w.weekStart,
                    label: weekLabel(w.weekStart),
                    value: w.minutes,
                    title:
                      ta('time.weekOf', { date: weekLabel(w.weekStart) }) +
                      ': ' +
                      formatDuration(w.minutes),
                  }))}
                />
              )}
              {wide(span) && query.data.time.billablePercent !== null && (
                <dl className="grid grid-cols-3 gap-3 text-sm">
                  <div>
                    <dt className="text-muted-foreground">{ta('time.logged')}</dt>
                    <dd className="font-semibold">
                      {formatDuration(query.data.time.loggedMinutes)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{ta('time.billable')}</dt>
                    <dd className="font-semibold">
                      {t('percent', { percent: query.data.time.billablePercent })}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{ta('time.approved')}</dt>
                    <dd className="font-semibold">
                      {t('percent', { percent: query.data.time.approvedPercent ?? 0 })}
                    </dd>
                  </div>
                </dl>
              )}
              <ChartValues
                label={ta('time.perWeek')}
                items={weeks.map((w) =>
                  t('widgets.chart_hours_trend.week', {
                    date: weekLabel(w.weekStart),
                    value: formatDuration(w.minutes),
                  }),
                )}
              />
            </div>
          ))}
      </State>
    </Card>
  );
}

function TopProjectsCard() {
  const { t } = useLang();
  const span = useWidgetSpan();
  const query = useDashboardAnalytics();
  const projects = query.data?.time.topProjects ?? [];
  const count = span === 1 ? 3 : span === 2 ? 5 : 10;
  const shown = projects.slice(0, count);
  const total = query.data?.time.loggedMinutes ?? 0;
  return (
    <Card id="chart_top_projects" icon={Activity} to="/analytics">
      <Period>{t('lastWeeks', { count: ANALYTICS_WEEKS })}</Period>
      <State query={query}>
        {shown.length === 0 ? (
          <Muted>{t('widgets.chart_top_projects.empty')}</Muted>
        ) : (
          <HBars
            max={niceMax(shown.map((p) => p.minutes))}
            items={shown.map((p) => ({
              key: p.id,
              label: p.name,
              value: p.minutes,
              text: formatDuration(p.minutes),
              note: wide(span)
                ? t('widgets.chart_top_projects.share', {
                    code: p.code,
                    percent: total > 0 ? Math.round((p.minutes / total) * 100) : 0,
                  })
                : p.code,
            }))}
          />
        )}
      </State>
    </Card>
  );
}

const BUDGET_TONE: Record<BudgetLevel, HBar['tone']> = {
  ok: 'neutral',
  warning: 'warning',
  over: 'danger',
};

function BudgetsCard() {
  const { t } = useLang();
  const span = useWidgetSpan();
  const today = useToday();
  // The report lists only projects with hours in its period, so look back as far as it allows (a year): a project that
  // went quiet after running over its budget must still show. Usage is always against everything ever logged.
  const query = useReport(
    { from: addDays(today, -(MAX_REPORT_DAYS - 1)), to: today, groupBy: 'project', projectId: '' },
    true,
  );
  const rows = (query.data?.rows ?? [])
    .flatMap((row) => {
      const usage = budgetUsage(row.loggedMinutes ?? 0, row.budgetMinutes);
      return usage ? [{ row, usage }] : [];
    })
    .sort((a, b) => b.usage.percent - a.usage.percent);
  const count = span === 1 ? 2 : span === 2 ? 5 : 10;
  const levels = (['over', 'warning'] as const).map((level) => ({
    level,
    count: rows.filter((r) => r.usage.level === level).length,
  }));
  return (
    <Card id="chart_budgets" icon={Wallet} to="/time?tab=reports">
      <Period>{t('widgets.chart_budgets.period')}</Period>
      <State query={query}>
        {rows.length === 0 ? (
          <Muted>{t('widgets.chart_budgets.empty')}</Muted>
        ) : (
          <div className="space-y-3">
            {span === 1 && (
              <ul className="text-sm">
                {levels.map(({ level, count: n }) => (
                  <li key={level}>
                    {t('labelCount', {
                      label: t(`widgets.chart_budgets.level.${level}`),
                      count: n,
                    })}
                  </li>
                ))}
              </ul>
            )}
            <HBars
              max={Math.max(100, niceMax(rows.map((r) => r.usage.percent)))}
              target={100}
              items={rows.slice(0, count).map(({ row, usage }) => ({
                key: row.id ?? row.label,
                label: row.label,
                value: usage.percent,
                text: t('percent', { percent: usage.percent }),
                tone: BUDGET_TONE[usage.level],
                note: t(`widgets.chart_budgets.level.${usage.level}`),
              }))}
            />
          </div>
        )}
      </State>
    </Card>
  );
}

/* ---------- People & absence ---------- */

function AbsenceTypesCard() {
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
    <Card id="chart_absence_types" icon={PieChartIcon} to="/analytics">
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

function AwayCard() {
  const { t, language } = useLang();
  const { t: tl } = useTranslation('leave');
  const span = useWidgetSpan();
  const typeName = useTypeName();
  const today = useToday();
  const dayCount = wide(span) ? 14 : 7;
  const days = Array.from({ length: dayCount }, (_, i) => addDays(today, i));
  const query = useLeaveRequests({
    status: 'approved',
    from: today,
    to: addDays(today, dayCount - 1),
    page: 1,
    pageSize: 100,
  });
  const requests = query.data?.items ?? [];
  const nameOf = (r: (typeof requests)[number]) => `${r.employee.firstName} ${r.employee.lastName}`;
  const typeOf = (r: (typeof requests)[number]) =>
    r.masked || !r.leaveType ? tl('absent') : typeName(r.leaveType);
  const slotFor = (r: (typeof requests)[number]) =>
    r.masked || !r.leaveType
      ? OTHER_SLOT
      : r.leaveType.key
        ? slotOf(SYSTEM_LEAVE_TYPE_KEYS.indexOf(r.leaveType.key))
        : 7;
  const date = (d: string) => formatDay(d, language, { day: 'numeric', month: 'short' });
  const awayToday = requests.filter((r) => r.startDate <= today && r.endDate >= today);
  const lanes = lanesBy(requests, (r) => r.employee.id);
  const maxLanes = wide(span) ? 10 : 6;
  return (
    <Card id="chart_away" icon={CalendarRange} to="/leave?tab=team">
      <Period>{t('nextDays', { count: dayCount })}</Period>
      <State query={query}>
        {requests.length === 0 ? (
          <Muted>{t('widgets.chart_away.empty')}</Muted>
        ) : (
          <div className="space-y-3">
            {span === 1 ? (
              <>
                <Figure
                  value={formatNumber(awayToday.length, language)}
                  note={t('widgets.chart_away.awayToday', { count: awayToday.length })}
                />
                <ul className="space-y-1 text-sm">
                  {requests.slice(0, 3).map((r) => (
                    <li key={r.id} className="truncate">
                      {t('widgets.chart_away.until', { name: nameOf(r), date: date(r.endDate) })}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <Timeline
                  days={days}
                  todayLabel={t('widgets.chart_away.today')}
                  dayLabels={days.map((d) =>
                    formatDay(d, language, wide(span) ? { day: 'numeric' } : { weekday: 'short' }),
                  )}
                  lanes={lanes.slice(0, maxLanes).map((lane) => ({
                    key: lane.key,
                    label: nameOf(lane.items[0]!),
                    ranges: lane.items.map((r) => ({
                      key: r.id,
                      from: r.startDate,
                      to: r.endDate,
                      slot: slotFor(r),
                      title: t('widgets.chart_away.range', {
                        name: nameOf(r),
                        type: typeOf(r),
                        from: date(r.startDate),
                        to: date(r.endDate),
                      }),
                    })),
                  }))}
                />
                {lanes.length > maxLanes && (
                  <p className="text-xs text-muted-foreground">
                    {t('morePeople', { count: lanes.length - maxLanes })}
                  </p>
                )}
                <Legend
                  columns={wide(span) ? 3 : 2}
                  items={[...new Map(requests.map((r) => [slotFor(r), r])).values()].map((r) => ({
                    key: String(slotFor(r)),
                    label: typeOf(r),
                    slot: slotFor(r),
                  }))}
                />
              </>
            )}
            <ChartValues
              label={t('widgets.chart_away.values')}
              items={requests.map((r) =>
                t('widgets.chart_away.range', {
                  name: nameOf(r),
                  type: typeOf(r),
                  from: date(r.startDate),
                  to: date(r.endDate),
                }),
              )}
            />
          </div>
        )}
      </State>
    </Card>
  );
}

function DepartmentsCard() {
  const { t, language } = useLang();
  const { t: ta } = useTranslation('analytics');
  const span = useWidgetSpan();
  const query = useDashboardAnalytics();
  const people = query.data?.people;
  const rows = [...(people?.byDepartment ?? [])].sort((a, b) => b.count - a.count);
  const shown = rows.slice(0, span === 1 ? 3 : span === 2 ? 6 : rows.length);
  return (
    <Card id="chart_departments" icon={Building2} to="/organization">
      <State query={query}>
        {people &&
          (people.byDepartment === null ? (
            <Withheld />
          ) : shown.length === 0 ? (
            <Muted>{t('widgets.chart_departments.empty')}</Muted>
          ) : (
            <div className="space-y-3">
              <p className="text-sm">
                {t('widgets.chart_departments.headcount', {
                  count: people.headcount,
                  formattedCount: formatNumber(people.headcount, language),
                })}
              </p>
              <HBars
                max={niceMax(shown.map((d) => d.count))}
                items={shown.map((d) => ({
                  key: d.id ?? 'none',
                  label: d.name ?? ta('people.noDepartment'),
                  value: d.count,
                  text: formatNumber(d.count, language),
                }))}
              />
              {rows.length > shown.length && (
                <p className="text-xs text-muted-foreground">
                  {t('moreRows', { count: rows.length - shown.length })}
                </p>
              )}
            </div>
          ))}
      </State>
    </Card>
  );
}

function WorkModeCard() {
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
    <Card id="chart_work_mode" icon={MapPin} to="/analytics">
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

/* ---------- Workload & delivery ---------- */

const HEAT_ORDER: HeatLevel[] = ['free', 'busy', 'full', 'over', 'leave', 'off'];

function WorkloadHeatmapCard() {
  const { t, language } = useLang();
  const { t: tc } = useTranslation('capacity');
  const span = useWidgetSpan();
  const today = useToday();
  const from = weekStartOf(today);
  const query = useCapacity({ from, to: addDays(from, 6), projectId: '', q: '', page: 1 });
  const people = query.data?.items ?? [];
  const dayCount = wide(span) ? 7 : 5;
  const maxPeople = span === 2 ? 6 : 12;
  const levelText = (level: HeatLevel) =>
    level === 'leave' ? tc('day.leave') : level === 'off' ? tc('day.off') : tc(`level.${level}`);
  const cells = people.flatMap((p) => p.days.slice(0, dayCount).map((d) => heatLevel(d.status)));
  const counts = HEAT_ORDER.slice(0, 4).map((level) => ({
    level,
    count: cells.filter((c) => c === level).length,
  }));
  const dayName = (date: string) => formatDay(date, language, { weekday: 'short' });
  return (
    <Card id="chart_workload_heatmap" icon={Grid3x3} to="/capacity">
      <State query={query}>
        {people.length === 0 ? (
          <Muted>{t('widgets.chart_workload_heatmap.empty')}</Muted>
        ) : (
          <div className="space-y-3">
            {span === 1 ? (
              <ul className="space-y-1 text-sm">
                {counts.map(({ level, count }) => (
                  <li key={level} className="flex justify-between gap-2">
                    <span>{levelText(level)}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {t('widgets.chart_workload_heatmap.days', {
                        count,
                        formattedCount: formatNumber(count, language),
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <>
                <Heatmap
                  columns={(people[0]?.days ?? []).slice(0, dayCount).map((d) => ({
                    key: d.date,
                    label: dayName(d.date),
                  }))}
                  rows={people.slice(0, maxPeople).map((p) => ({
                    key: p.employee.id,
                    label: `${p.employee.firstName} ${p.employee.lastName}`,
                    cells: p.days.slice(0, dayCount).map((d) => ({
                      key: d.date,
                      level: heatLevel(d.status),
                      title: t('widgets.chart_workload_heatmap.cell', {
                        name: `${p.employee.firstName} ${p.employee.lastName}`,
                        day: dayName(d.date),
                        status: levelText(heatLevel(d.status)),
                      }),
                    })),
                  }))}
                />
                {people.length > maxPeople && (
                  <p className="text-xs text-muted-foreground">
                    {t('morePeople', { count: people.length - maxPeople })}
                  </p>
                )}
                <HeatLegend levelText={levelText} />
              </>
            )}
            <ChartValues
              label={t('widgets.chart_workload_heatmap.values')}
              items={people.flatMap((p) =>
                p.days.slice(0, dayCount).map((d) =>
                  t('widgets.chart_workload_heatmap.cell', {
                    name: `${p.employee.firstName} ${p.employee.lastName}`,
                    day: dayName(d.date),
                    status: levelText(heatLevel(d.status)),
                  }),
                ),
              )}
            />
          </div>
        )}
      </State>
    </Card>
  );
}

function HeatLegend({ levelText }: { levelText: (level: HeatLevel) => string }) {
  return (
    <ul aria-hidden="true" className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {HEAT_ORDER.map((level) => (
        <li key={level} className="flex items-center gap-1.5">
          <span className={`inline-block size-3 rounded-[3px] ${HEAT_BG[level]}`} />
          {levelText(level)}
        </li>
      ))}
    </ul>
  );
}

function TaskFlowCard() {
  const { t, language } = useLang();
  const span = useWidgetSpan();
  const queries = [
    useTaskTotal('todo'),
    useTaskTotal('in_progress'),
    useTaskTotal('review'),
    useTaskTotal('done'),
  ];
  const pending = queries.some((q) => q.isPending);
  const failed = queries.some((q) => q.isError);
  const parts = TASK_STATUSES.map((status, i) => ({
    key: status,
    // The stages keep their slot whatever their size.
    slot: slotOf(i),
    label: t(`taskStatus.${status}`),
    value: queries[i]?.data?.total ?? 0,
  }));
  const open = parts.filter((p) => p.key !== 'done').reduce((sum, p) => sum + p.value, 0);
  return (
    <Card id="chart_task_flow" icon={KanbanSquare} to="/tasks?view=board">
      <State query={{ isPending: pending, isError: failed }}>
        {parts.every((p) => p.value === 0) ? (
          <Muted>{t('widgets.chart_task_flow.empty')}</Muted>
        ) : (
          <div className="space-y-3">
            {span === 1 && (
              <Figure
                value={formatNumber(open, language)}
                note={t('widgets.chart_task_flow.open', { count: open })}
              />
            )}
            <Split
              parts={parts}
              valueText={(v) => formatNumber(v, language)}
              size={span === 1 ? 'thin' : 'tall'}
              columns={wide(span) ? 2 : 1}
            />
          </div>
        )}
      </State>
    </Card>
  );
}

const HEALTH_TONE: Record<'on_track' | 'at_risk' | 'off_track', HBar['tone']> = {
  on_track: 'neutral',
  at_risk: 'warning',
  off_track: 'danger',
};

function ProjectHealthCard() {
  const { t, language } = useLang();
  const span = useWidgetSpan();
  const query = useProjects({ q: '', status: 'active', clientId: '', page: 1 });
  const items = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const rows = (['on_track', 'at_risk', 'off_track'] as const).map((health) => ({
    health,
    count: items.filter((p) => p.health === health).length,
  }));
  const atRisk = items.filter((p) => p.health === 'at_risk' || p.health === 'off_track');
  return (
    <Card id="chart_project_health" icon={HeartPulse} to="/projects">
      <State query={query}>
        {items.length === 0 ? (
          <Muted>{t('widgets.chart_project_health.empty')}</Muted>
        ) : (
          <div className="space-y-3">
            <HBars
              max={niceMax(rows.map((r) => r.count))}
              items={rows.map((r) => ({
                key: r.health,
                label: t(`health.${r.health}`),
                value: r.count,
                text: formatNumber(r.count, language),
                tone: HEALTH_TONE[r.health],
              }))}
            />
            {total > items.length && (
              <p className="text-xs text-muted-foreground">
                {t('widgets.chart_project_health.ofTotal', { shown: items.length, total })}
              </p>
            )}
            {wide(span) && atRisk.length > 0 && (
              <section className="space-y-1">
                <h3 className="text-sm font-semibold">
                  {t('widgets.chart_project_health.attention')}
                </h3>
                <ul className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
                  {atRisk.slice(0, 6).map((p) => (
                    <li key={p.id} className="flex justify-between gap-2">
                      <span className="truncate">{p.name}</span>
                      <span className="shrink-0 text-muted-foreground">
                        {p.health && t(`health.${p.health}`)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </State>
    </Card>
  );
}

/* ---------- Growth ---------- */

function GoalStatusCard() {
  const { t, language } = useLang();
  const { t: ta } = useTranslation('analytics');
  const span = useWidgetSpan();
  const query = useDashboardAnalytics();
  const goals = query.data?.company?.goals;
  const parts = GOAL_STATUSES.map((status, i) => ({
    key: status,
    slot: slotOf(i),
    label: ta(`goalStatus.${status}`),
    value: goals?.byStatus.find((g) => g.status === status)?.count ?? 0,
  }));
  return (
    <Card id="chart_goal_status" icon={Flag} to="/goals">
      <State query={query}>
        {query.data &&
          (!goals || parts.every((p) => p.value === 0) ? (
            <Muted>{t('widgets.chart_goal_status.empty')}</Muted>
          ) : (
            <div className="space-y-3">
              {goals.overdue > 0 && (
                <p className="text-sm">
                  {t('widgets.chart_goal_status.overdue', { count: goals.overdue })}
                </p>
              )}
              <Split
                parts={parts}
                valueText={(v) => formatNumber(v, language)}
                size={span === 1 ? 'thin' : 'tall'}
                columns={wide(span) ? 2 : 1}
              />
            </div>
          ))}
      </State>
    </Card>
  );
}

function ReviewCycleCard() {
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
    <Card id="chart_review_cycle" icon={ClipboardCheck} to="/reviews?tab=cycles">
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

export interface ChartWidgetDef {
  id: DashboardWidget;
  icon: LucideIcon;
  permission: string;
  Component: () => ReactNode;
}

/** The chart widgets, registered in `WIDGETS` (widgets.tsx). */
export const CHART_WIDGETS = {
  chart_hours_trend: {
    icon: ChartNoAxesCombined,
    permission: 'analytics.view_team',
    Component: HoursTrendCard,
  },
  chart_top_projects: {
    icon: Activity,
    permission: 'analytics.view_team',
    Component: TopProjectsCard,
  },
  chart_budgets: { icon: Wallet, permission: 'time.report_project', Component: BudgetsCard },
  chart_absence_types: {
    icon: PieChartIcon,
    permission: 'analytics.view_team',
    Component: AbsenceTypesCard,
  },
  chart_away: { icon: CalendarRange, permission: 'leave.view', Component: AwayCard },
  chart_departments: {
    icon: Building2,
    permission: 'analytics.view_team',
    Component: DepartmentsCard,
  },
  chart_work_mode: { icon: MapPin, permission: 'analytics.view_team', Component: WorkModeCard },
  chart_workload_heatmap: {
    icon: Grid3x3,
    permission: 'capacity.view',
    Component: WorkloadHeatmapCard,
  },
  chart_task_flow: { icon: KanbanSquare, permission: 'task.view', Component: TaskFlowCard },
  chart_project_health: {
    icon: HeartPulse,
    permission: 'project.view',
    Component: ProjectHealthCard,
  },
  chart_goal_status: {
    icon: Flag,
    permission: 'analytics.view_company',
    Component: GoalStatusCard,
  },
  chart_review_cycle: {
    icon: ClipboardCheck,
    permission: 'analytics.view_company',
    Component: ReviewCycleCard,
  },
} as const;
