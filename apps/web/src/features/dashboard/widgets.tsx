import {
  addDays,
  formatDuration,
  weekStartOf,
  type DashboardWidget,
  type GrantedPermissions,
} from '@intime/contracts';
import {
  Archive,
  Award,
  Bell,
  CalendarCheck,
  CalendarDays,
  CalendarOff,
  ChartColumn,
  CircleAlert,
  CircleCheck,
  ClipboardList,
  ClipboardCheck,
  Clock,
  Gauge,
  Inbox,
  ListChecks,
  MessageSquareText,
  MessagesSquare,
  Network,
  ShieldCheck,
  Sparkles,
  Target,
  Timer,
  TriangleAlert,
  Briefcase,
  UserCog,
  UserCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useAiStatus } from '@/features/assistant/hooks';
import { useAttendanceStatus, usePresence } from '@/features/attendance/hooks';
import { userHasPermission, type PermissionRequirement } from '@/features/auth/permissions';
import { useEvents } from '@/features/calendar/hooks';
import { useCapacity } from '@/features/capacity/hooks';
import { useEmployees, useOwnEmployee } from '@/features/employees/hooks';
import { useFeedback } from '@/features/feedback/hooks';
import { useGoals } from '@/features/goals/hooks';
import { CountUp } from '@/shared/ui/count-up';
import { countByKind, countLate, INBOX_KINDS, useInbox } from '@/features/inbox/use-inbox';
import { useBalances, useLeaveRequests, useLeaveTypes } from '@/features/leave/hooks';
import { useTypeName } from '@/features/leave/names';
import { NotificationText } from '@/features/notifications/NotificationText';
import {
  countByArea,
  groupByDay,
  notificationArea,
  type NotificationArea,
} from '@/features/notifications/feed';
import {
  useMarkAllRead,
  useNotifications,
  useOpenNotification,
} from '@/features/notifications/hooks';
import { useMeetings } from '@/features/one-on-ones/hooks';
import { useDepartments, useTeams } from '@/features/organization/hooks';
import { useProjects } from '@/features/projects/hooks';
import { useRetention } from '@/features/retention/hooks';
import { useReviews } from '@/features/reviews/hooks';
import { useRoles } from '@/features/roles/hooks';
import { usePerson } from '@/features/skills/hooks';
import { useTasks } from '@/features/tasks/hooks';
import { useWeek } from '@/features/time/hooks';
import { CHART_WIDGETS, TimeChartCard } from './chart-widgets';
import { useWidgetSpan } from './grid';
import { cn } from '@/shared/lib/cn';
import { formatDate, formatDay, formatNumber, formatRelative } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { byDueDate, dueChip, shares, slotOf } from './chart-data';
import { HBars, Legend, SegmentBar } from './charts';
import { Bars, Meter, Muted, Pill, Row, Rows, StatCard, WidgetCard, type Tone } from './ui';
import {
  Card,
  State,
  useDashboardAnalytics,
  useLang,
  useTaskTotal,
  useTimeZone,
  useToday,
} from './widget-parts';

export interface WidgetDef {
  id: DashboardWidget;
  icon: LucideIcon;
  /** Who can use the widget (cosmetic: every request it makes is checked by the server). */
  permission?: PermissionRequirement;
  Component: () => ReactNode;
}

/* ---------- figures on top ---------- */

function Stat({
  id,
  icon,
  tone,
  to,
  query,
  value,
  note,
  trend,
}: {
  id: DashboardWidget;
  icon: LucideIcon;
  tone: Tone;
  to: string;
  query: { isPending: boolean; isError: boolean };
  value: ReactNode;
  note?: ReactNode;
  trend?: number[];
}) {
  const { t } = useLang();
  const shown = query.isPending ? '…' : query.isError ? '–' : value;
  return (
    <StatCard
      title={t(`widgets.${id}.title`)}
      icon={icon}
      tone={tone}
      to={to}
      value={shown}
      note={query.isPending || query.isError ? undefined : note}
      trend={query.isPending || query.isError ? undefined : trend}
    />
  );
}

function PresenceStat() {
  const { t } = useLang();
  const query = usePresence();
  const items = query.data?.items ?? [];
  const working = items.filter((i) => i.state === 'working').length;
  const away = items.filter((i) => i.state === 'leave').length;
  return (
    <Stat
      id="stat_presence"
      icon={UserCheck}
      tone="success"
      to="/attendance?tab=team"
      query={query}
      value={formatNumber(working, 'en')}
      note={t('widgets.stat_presence.note', { count: away })}
    />
  );
}

function ApprovalsStat() {
  const { t } = useLang();
  const query = useLeaveRequests({ status: 'pending', approvable: true, page: 1, pageSize: 1 });
  return (
    <Stat
      id="stat_approvals"
      icon={Inbox}
      tone="warning"
      to="/leave?tab=approvals"
      query={query}
      value={query.data?.total ?? 0}
      note={t('widgets.stat_approvals.note')}
    />
  );
}

function HoursStat() {
  const { t } = useLang();
  const today = useToday();
  const query = useWeek(weekStartOf(today));
  const week = query.data;
  return (
    <Stat
      id="stat_hours"
      icon={Timer}
      tone="primary"
      to="/time"
      query={query}
      value={formatDuration(week?.totalMinutes ?? 0)}
      note={t('widgets.stat_hours.note', { billable: formatDuration(week?.billableMinutes ?? 0) })}
      trend={week?.days.map((d) => d.minutes)}
    />
  );
}

/** Planned share of the available time, in whole percent (0 when nothing is available). */
const loadPercent = (planned: number, available: number) =>
  available > 0 ? Math.round((planned / available) * 100) : 0;

function WorkloadStat() {
  const { t } = useLang();
  const today = useToday();
  const from = weekStartOf(today);
  const query = useCapacity({ from, to: addDays(from, 6), projectId: '', q: '', page: 1 });
  const people = query.data?.items ?? [];
  const available = people.reduce((s, p) => s + p.availableMinutes, 0);
  const planned = people.reduce((s, p) => s + p.plannedMinutes, 0);
  const percent = loadPercent(planned, available);
  const level =
    available === 0 ? 'none' : percent > 100 ? 'over' : percent >= 85 ? 'busy' : 'balanced';
  const days = people[0]?.days.map((_, i) =>
    loadPercent(
      people.reduce((s, p) => s + (p.days[i]?.plannedMinutes ?? 0), 0),
      people.reduce((s, p) => s + (p.days[i]?.availableMinutes ?? 0), 0),
    ),
  );
  return (
    <Stat
      id="stat_workload"
      icon={Gauge}
      tone="info"
      to="/capacity"
      query={query}
      value={`${percent} %`}
      note={t(`widgets.stat_workload.level.${level}`)}
      trend={days}
    />
  );
}

function TasksStat() {
  const { t } = useLang();
  const query = useTasks({
    projectId: '',
    mine: true,
    status: 'open',
    type: 'all',
    q: '',
    page: 1,
    pageSize: 50,
  });
  const overdue = query.data?.items.filter((i) => i.overdue).length ?? 0;
  return (
    <Stat
      id="stat_tasks"
      icon={ListChecks}
      tone="primary"
      to="/tasks"
      query={query}
      value={query.data?.total ?? 0}
      note={t('widgets.stat_tasks.note', { count: overdue })}
    />
  );
}

/* ---------- cards ---------- */

/** Everything waiting for the user, by kind, the longest list first (docs/adr/0038-waiting-for-me.md). */
function WaitingCard() {
  const { t, language } = useLang();
  const { t: ti } = useTranslation('inbox');
  const span = useWidgetSpan();
  const today = useToday();
  const inbox = useInbox();
  const counts = countByKind(inbox.items);
  const late = countLate(inbox.items, today);
  const kinds = INBOX_KINDS.filter((k) => counts[k] > 0).sort((a, b) => counts[b] - counts[a]);
  const lateTotal = kinds.reduce((sum, k) => sum + late[k], 0);
  const shown = span === 1 ? kinds.slice(0, 3) : kinds;
  return (
    <Card id="waiting" icon={Inbox} to="/inbox">
      <State
        query={{
          isPending: inbox.isPending && inbox.items.length === 0,
          isError: Boolean(inbox.error),
        }}
      >
        {kinds.length === 0 ? (
          <Muted>{t('widgets.waiting.empty')}</Muted>
        ) : (
          <div className="space-y-3">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-2xl font-semibold tabular-nums">
                <CountUp value={inbox.items.length} />
              </span>
              <span className="text-sm text-muted-foreground">
                {t('widgets.waiting.total', { count: inbox.items.length })}
              </span>
              {lateTotal > 0 && (
                <span className="text-sm font-medium text-danger">
                  {t('widgets.waiting.late', { count: lateTotal })}
                </span>
              )}
            </p>
            <HBars
              max={Math.max(...kinds.map((k) => counts[k]))}
              items={shown.map((kind) => ({
                key: kind,
                label: ti(`group.${kind}`),
                value: counts[kind],
                text: formatNumber(counts[kind], language),
                tone: late[kind] > 0 ? 'danger' : 'neutral',
                note:
                  late[kind] > 0 ? (
                    <span className="text-danger">
                      {t('widgets.waiting.late', { count: late[kind] })}
                    </span>
                  ) : undefined,
              }))}
            />
            {kinds.length > shown.length && (
              <p className="text-xs text-muted-foreground">
                {t('moreRows', { count: kinds.length - shown.length })}
              </p>
            )}
          </div>
        )}
      </State>
    </Card>
  );
}

function AttendanceCard() {
  const { t } = useLang();
  const query = useAttendanceStatus();
  const status = query.data;
  return (
    <Card id="attendance" icon={Clock} to="/attendance">
      <State query={query}>
        {status && (
          <div className="space-y-2">
            <Pill tone={status.open ? 'accent' : 'muted'}>
              {status.open
                ? t('widgets.attendance.in', { time: status.open.startTime })
                : t('widgets.attendance.out')}
            </Pill>
            <p className="text-sm">
              {t('widgets.attendance.today', { duration: formatDuration(status.minutes ?? 0) })}
            </p>
          </div>
        )}
      </State>
    </Card>
  );
}

function LeaveCard() {
  const { t, language } = useLang();
  const today = useToday();
  const own = useOwnEmployee();
  const balances = useBalances(own.data?.id, Number(today.slice(0, 4)), Boolean(own.data));
  const types = useLeaveTypes();
  const typeName = useTypeName();
  const byId = new Map((types.data ?? []).map((ty) => [ty.id, ty]));
  return (
    <Card id="leave" icon={CalendarOff} to="/leave">
      <State query={own.data ? balances : own}>
        {(balances.data?.balances ?? []).length === 0 ? (
          <Muted>{t('widgets.leave.empty')}</Muted>
        ) : (
          <Rows>
            {(balances.data?.balances ?? []).map((b) => {
              const type = byId.get(b.leaveTypeId);
              return (
                <Row
                  key={b.leaveTypeId}
                  title={type ? typeName(type) : '—'}
                  aside={t('widgets.leave.left', {
                    count: b.remaining,
                    days: formatNumber(b.remaining, language),
                  })}
                />
              );
            })}
          </Rows>
        )}
      </State>
    </Card>
  );
}

function ApprovalsCard() {
  const { t, language } = useLang();
  const query = useLeaveRequests({ status: 'pending', approvable: true, page: 1, pageSize: 4 });
  return (
    <Card id="approvals" icon={Inbox} to="/leave?tab=approvals">
      <State query={query}>
        {query.data?.items.length ? (
          <Rows>
            {query.data.items.map((r) => (
              <Row
                key={r.id}
                title={`${r.employee.firstName} ${r.employee.lastName}`}
                detail={`${formatDay(r.startDate, language)} – ${formatDay(r.endDate, language)}`}
                aside={t('widgets.approvals.days', {
                  count: r.days,
                  days: formatNumber(r.days, language),
                })}
              />
            ))}
          </Rows>
        ) : (
          <Muted>{t('widgets.approvals.empty')}</Muted>
        )}
      </State>
    </Card>
  );
}

function CalendarCard() {
  const { t, language } = useLang();
  const today = useToday();
  const query = useEvents(today, addDays(today, 13));
  const items = (query.data?.items ?? []).slice(0, 5);
  return (
    <Card id="calendar" icon={CalendarDays} to="/calendar">
      <State query={query}>
        {items.length ? (
          <Rows>
            {items.map((e) => (
              <Row
                key={`${e.id}:${e.occurrenceDate}`}
                title={e.title}
                detail={formatDay(e.occurrenceDate ?? e.startDate, language, {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                })}
                aside={e.allDay ? t('widgets.calendar.allDay') : e.startTime}
              />
            ))}
          </Rows>
        ) : (
          <Muted>{t('widgets.calendar.empty')}</Muted>
        )}
      </State>
    </Card>
  );
}

const HEALTH_ORDER = { off_track: 0, at_risk: 1, on_track: 2 } as const;
const HEALTH_EDGE = { off_track: 'bg-danger', at_risk: 'bg-warning', on_track: '' } as const;
const HEALTH_PILL = { off_track: 'danger', at_risk: 'warning', on_track: 'muted' } as const;
const PROJECTS_BY_SPAN = { 1: 4, 2: 6, 3: 10, 4: 10 } as const;

/** Active projects, the ones that are off track first and marked in colour and words (ADR 0013 health). */
function ProjectsCard() {
  const { t, language } = useLang();
  const span = useWidgetSpan();
  const today = useToday();
  const query = useProjects({ q: '', status: 'active', clientId: '', page: 1 });
  const items = [...(query.data?.items ?? [])].sort(
    (a, b) =>
      HEALTH_ORDER[a.health ?? 'on_track'] - HEALTH_ORDER[b.health ?? 'on_track'] ||
      a.name.localeCompare(b.name),
  );
  const off = items.filter((p) => p.health === 'off_track').length;
  const risk = items.filter((p) => p.health === 'at_risk').length;
  const shown = items.slice(0, PROJECTS_BY_SPAN[span]);
  const hiddenAttention = items
    .slice(shown.length)
    .filter((p) => p.health && p.health !== 'on_track');
  const total = query.data?.total ?? 0;
  return (
    <Card id="projects" icon={Briefcase} to="/projects">
      <State query={query}>
        {items.length ? (
          <div className="space-y-3">
            {off + risk > 0 ? (
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium">
                {off > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-danger">
                    <TriangleAlert aria-hidden="true" className="size-4" />
                    {t('widgets.projects.offTrack', { count: off })}
                  </span>
                )}
                {risk > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-warning">
                    <CircleAlert aria-hidden="true" className="size-4" />
                    {t('widgets.projects.atRisk', { count: risk })}
                  </span>
                )}
              </p>
            ) : (
              <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                <CircleCheck aria-hidden="true" className="size-4" />
                {t('widgets.projects.allOnTrack', { count: items.length })}
              </p>
            )}
            <Rows>
              {shown.map((p) => {
                const health = p.health ?? 'on_track';
                const ended = health === 'off_track' && p.endDate !== null && p.endDate < today;
                return (
                  <li
                    key={p.id}
                    className="relative flex items-center justify-between gap-3 py-2.5 pl-3"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'absolute inset-y-2 left-0 w-[3px] rounded-full',
                        HEALTH_EDGE[health],
                      )}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{p.name}</p>
                      <p
                        className={cn(
                          'truncate text-xs',
                          ended ? 'text-danger' : 'text-muted-foreground',
                        )}
                      >
                        {ended
                          ? t('widgets.projects.ended', { date: formatDay(p.endDate!, language) })
                          : p.lead
                            ? `${p.code} · ${p.lead.firstName} ${p.lead.lastName}`
                            : p.code}
                      </p>
                    </div>
                    {p.health && (
                      <div className="shrink-0">
                        <Pill tone={HEALTH_PILL[health]}>{t(`health.${health}`)}</Pill>
                      </div>
                    )}
                  </li>
                );
              })}
            </Rows>
            {hiddenAttention.length > 0 && (
              <p className="text-xs font-medium text-danger">
                {t('widgets.projects.moreAttention', { count: hiddenAttention.length })}
              </p>
            )}
            {total > items.length && (
              <p className="text-xs text-muted-foreground">
                {t('widgets.projects.ofFirst', { count: items.length, total })}
              </p>
            )}
          </div>
        ) : (
          <Muted>{t('widgets.projects.empty')}</Muted>
        )}
      </State>
    </Card>
  );
}

/** The same list as the "My open tasks" figure, so both share one request. */
const MY_OPEN_TASKS = {
  projectId: '',
  mine: true,
  status: 'open',
  type: 'all',
  q: '',
  page: 1,
  pageSize: 50,
} as const;
const OPEN_STATUSES = ['todo', 'in_progress', 'review'] as const;
const TASKS_BY_SPAN = { 1: 3, 2: 5, 3: 8, 4: 8 } as const;

function DueChip({ dueDate, today }: { dueDate: string | null; today: string }) {
  const { t, language } = useLang();
  const chip = dueChip(dueDate, today);
  switch (chip.kind) {
    case 'none':
      return null;
    case 'overdue':
      return <Pill tone="danger">{t('widgets.tasks.dueOverdue', { count: chip.days })}</Pill>;
    case 'today':
      return <Pill tone="warning">{t('widgets.tasks.dueToday')}</Pill>;
    case 'tomorrow':
      return <Pill>{t('widgets.tasks.dueTomorrow')}</Pill>;
    case 'date':
      return (
        <Pill>
          {formatDay(chip.date, language, { weekday: 'short', day: 'numeric', month: 'short' })}
        </Pill>
      );
  }
}

/** My open tasks: how they split by status, how many are overdue, and what is due next. */
function TasksCard() {
  const { t, language } = useLang();
  const span = useWidgetSpan();
  const today = useToday();
  const query = useTasks(MY_OPEN_TASKS);
  const totals = [
    useTaskTotal('todo', true),
    useTaskTotal('in_progress', true),
    useTaskTotal('review', true),
  ];
  const parts = OPEN_STATUSES.map((status, i) => ({
    key: status,
    slot: slotOf(i),
    label: t(`taskStatus.${status}`),
    value: totals[i]?.data?.total ?? 0,
  }));
  const open = query.data?.total ?? 0;
  const overdue = query.data?.items.filter((task) => task.overdue).length ?? 0;
  const next = [...(query.data?.items ?? [])].sort(byDueDate).slice(0, TASKS_BY_SPAN[span]);
  const percents = shares(parts.map((p) => p.value));
  return (
    <Card id="tasks" icon={ListChecks} to="/tasks">
      <State query={query}>
        {next.length ? (
          <div className="space-y-3">
            <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="font-semibold">{t('widgets.tasks.open', { count: open })}</span>
              {overdue > 0 && (
                <span className="font-medium text-danger">
                  {t('widgets.tasks.overdue', { count: overdue })}
                </span>
              )}
            </p>
            {totals.every((q) => q.data) && (
              <div className="space-y-2">
                <SegmentBar
                  size={span === 1 ? 'thin' : 'tall'}
                  segments={parts.map((p, i) => ({
                    key: p.key,
                    value: p.value,
                    slot: p.slot,
                    title: t('partTitle', {
                      label: p.label,
                      value: formatNumber(p.value, language),
                      percent: percents[i],
                    }),
                  }))}
                />
                <Legend
                  columns={span === 1 ? 1 : 3}
                  items={parts.map((p) => ({
                    key: p.key,
                    label: p.label,
                    value: formatNumber(p.value, language),
                    slot: p.slot,
                  }))}
                />
              </div>
            )}
            <section className="space-y-1">
              <h3 className="text-xs font-semibold text-muted-foreground">
                {t('widgets.tasks.nextDue')}
              </h3>
              <Rows>
                {next.map((task) => (
                  <Row
                    key={task.id}
                    title={task.title}
                    detail={`${task.key} · ${task.project.name}`}
                    aside={<DueChip dueDate={task.dueDate} today={today} />}
                  />
                ))}
              </Rows>
            </section>
          </div>
        ) : (
          <Muted>{t('widgets.tasks.empty')}</Muted>
        )}
      </State>
    </Card>
  );
}

function CapacityCard() {
  const { t } = useLang();
  const today = useToday();
  const from = weekStartOf(today);
  const query = useCapacity({ from, to: addDays(from, 6), projectId: '', q: '', page: 1 });
  const people = (query.data?.items ?? []).slice(0, 6);
  return (
    <Card id="capacity" icon={Gauge} to="/capacity">
      <State query={query}>
        {people.length ? (
          <ul>
            {people.map((p) => {
              const percent = loadPercent(p.plannedMinutes, p.availableMinutes);
              return (
                <Meter
                  key={p.employee.id}
                  label={`${p.employee.firstName} ${p.employee.lastName}`}
                  percent={percent}
                  text={t('widgets.capacity.planned', { percent })}
                />
              );
            })}
          </ul>
        ) : (
          <Muted>{t('widgets.capacity.empty')}</Muted>
        )}
      </State>
    </Card>
  );
}

/** More goals as the card gets wider: 4, then 6 in two columns, then 8 in three. */
const GOALS_BY_SPAN = { 1: 4, 2: 6, 3: 8, 4: 8 } as const;
const GOALS_GRID = {
  1: '',
  2: 'grid gap-x-6 sm:grid-cols-2',
  3: 'grid gap-x-6 sm:grid-cols-3',
  4: 'grid gap-x-6 sm:grid-cols-3',
} as const;

function GoalsCard() {
  const { t } = useLang();
  const span = useWidgetSpan();
  const query = useGoals({
    scope: 'all',
    status: 'open',
    q: '',
    page: 1,
    pageSize: GOALS_BY_SPAN[span],
  });
  return (
    <Card id="goals" icon={Target} to="/goals">
      <State query={query}>
        {query.data?.items.length ? (
          <ul className={GOALS_GRID[span]}>
            {query.data.items.map((g) => (
              <Meter
                key={g.id}
                label={g.title}
                percent={g.progressPct}
                text={t('widgets.goals.progress', { percent: g.progressPct })}
              />
            ))}
          </ul>
        ) : (
          <Muted>{t('widgets.goals.empty')}</Muted>
        )}
      </State>
    </Card>
  );
}

function OneOnOnesCard() {
  const { t, language } = useLang();
  const query = useMeetings({ status: 'upcoming', page: 1 });
  return (
    <Card id="one_on_ones" icon={MessagesSquare} to="/one-on-ones">
      <State query={query}>
        {query.data?.items.length ? (
          <Rows>
            {query.data.items.slice(0, 4).map((m) => (
              <Row
                key={m.id}
                title={`${m.other.firstName} ${m.other.lastName}`}
                detail={formatDay(m.date, language, {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                })}
                aside={m.time}
              />
            ))}
          </Rows>
        ) : (
          <Muted>{t('widgets.one_on_ones.empty')}</Muted>
        )}
      </State>
    </Card>
  );
}

function FeedbackCard() {
  const { t, language } = useLang();
  const query = useFeedback({ box: 'received', employeeId: '', page: 1 });
  return (
    <Card id="feedback" icon={MessageSquareText} to="/feedback">
      <State query={query}>
        {query.data?.items.length ? (
          <Rows>
            {query.data.items.slice(0, 3).map((f) => (
              <Row
                key={f.id}
                title={`${f.from.firstName} ${f.from.lastName}`}
                detail={formatDay(f.createdAt.slice(0, 10), language)}
                aside={
                  <Pill tone={f.kind === 'praise' ? 'accent' : 'muted'}>
                    {t(`feedbackKind.${f.kind}`)}
                  </Pill>
                }
              />
            ))}
          </Rows>
        ) : (
          <Muted>{t('widgets.feedback.empty')}</Muted>
        )}
      </State>
    </Card>
  );
}

function SkillsCard() {
  const { t, language } = useLang();
  const own = useOwnEmployee();
  const query = usePerson(own.data?.id ?? '', Boolean(own.data));
  const ratings = query.data?.ratings ?? [];
  const average = ratings.length ? ratings.reduce((s, r) => s + r.level, 0) / ratings.length : 0;
  return (
    <Card id="skills" icon={Award} to="/skills">
      <State query={own.data ? query : own}>
        {ratings.length ? (
          <div className="space-y-1">
            <p className="text-2xl font-semibold">{ratings.length}</p>
            <Muted>
              {t('widgets.skills.summary', {
                count: ratings.length,
                level: formatNumber(average, language, { maximumFractionDigits: 1 }),
              })}
            </Muted>
          </div>
        ) : (
          <Muted>{t('widgets.skills.empty')}</Muted>
        )}
      </State>
    </Card>
  );
}

function ReviewsCard() {
  const { t } = useLang();
  const query = useReviews({ box: 'mine', cycleId: '', page: 1 });
  return (
    <Card id="reviews" icon={ClipboardCheck} to="/reviews">
      <State query={query}>
        {query.data?.items.length ? (
          <Rows>
            {query.data.items.slice(0, 3).map((r) => (
              <Row
                key={r.id}
                title={r.cycle.name}
                aside={
                  <Pill tone={r.released ? 'accent' : 'muted'}>
                    {t(
                      r.released
                        ? 'widgets.reviews.released'
                        : r.selfSubmitted
                          ? 'widgets.reviews.submitted'
                          : 'widgets.reviews.todo',
                    )}
                  </Pill>
                }
              />
            ))}
          </Rows>
        ) : (
          <Muted>{t('widgets.reviews.empty')}</Muted>
        )}
      </State>
    </Card>
  );
}

function AnalyticsCard() {
  const { t, language } = useLang();
  const query = useDashboardAnalytics();
  const data = query.data;
  return (
    <Card id="analytics" icon={ChartColumn} to="/analytics">
      <State query={query}>
        {data && (
          <div className="space-y-3">
            <p className="text-sm">
              {t('widgets.analytics.summary', {
                people: formatNumber(data.people.headcount, language),
                days: formatNumber(data.absence.days, language),
              })}
            </p>
            <Bars
              items={data.time.weeks.slice(-8).map((w) => ({
                key: w.weekStart,
                label: formatDay(w.weekStart, language, { day: 'numeric', month: 'short' }),
                value: w.minutes,
                text: formatDuration(w.minutes),
              }))}
            />
          </div>
        )}
      </State>
    </Card>
  );
}

function AssistantCard() {
  const { t } = useLang();
  const query = useAiStatus();
  return (
    <WidgetCard
      title={t('widgets.assistant.title')}
      icon={Sparkles}
      to="/assistant"
      linkText={t('widgets.assistant.open')}
    >
      <State query={query}>
        <Muted>{t(query.data?.enabled ? 'widgets.assistant.on' : 'widgets.assistant.off')}</Muted>
      </State>
    </WidgetCard>
  );
}

function RetentionCard() {
  const { t } = useLang();
  const query = useRetention();
  const due = query.data?.candidates.filter((c) => c.due).length ?? 0;
  return (
    <Card id="retention" icon={Archive} to="/retention">
      <State query={query}>
        <div className="space-y-2">
          <Pill tone={query.data?.policy.enabled ? 'accent' : 'muted'}>
            {t(query.data?.policy.enabled ? 'widgets.retention.on' : 'widgets.retention.off')}
          </Pill>
          <Muted>{t('widgets.retention.due', { count: due })}</Muted>
        </div>
      </State>
    </Card>
  );
}

function RolesCard() {
  const { t } = useLang();
  const query = useRoles();
  return (
    <Card id="roles" icon={ShieldCheck} to="/roles">
      <State query={query}>
        <Rows>
          {(query.data ?? []).slice(0, 5).map((r) => (
            <Row
              key={r.id}
              title={r.name}
              aside={t('widgets.roles.people', { count: r.userCount })}
            />
          ))}
        </Rows>
      </State>
    </Card>
  );
}

function EmployeesCard() {
  const { t, language } = useLang();
  const query = useEmployees({ q: '', status: 'active', page: 1 });
  const people = query.data?.items ?? [];
  return (
    <Card id="employees" icon={Users} to="/employees">
      <State query={query}>
        <div className="space-y-3">
          <p className="text-sm">
            {t('widgets.employees.active', {
              count: query.data?.total ?? 0,
              total: formatNumber(query.data?.total ?? 0, language),
            })}
          </p>
          <ul className="flex -space-x-2" aria-hidden="true">
            {people.slice(0, 6).map((p) => (
              <li
                key={p.id}
                className="grid size-9 place-items-center rounded-full border-2 border-surface bg-accent text-xs font-semibold text-accent-foreground"
              >
                {`${p.firstName.charAt(0)}${p.lastName.charAt(0)}`}
              </li>
            ))}
          </ul>
        </div>
      </State>
    </Card>
  );
}

function OrganizationCard() {
  const { t, language } = useLang();
  const departments = useDepartments();
  const teams = useTeams();
  return (
    <Card id="organization" icon={Network} to="/organization">
      <State
        query={{
          isPending: departments.isPending || teams.isPending,
          isError: departments.isError || teams.isError,
        }}
      >
        <Rows>
          <Row
            title={t('widgets.organization.departments')}
            aside={formatNumber(departments.data?.length ?? 0, language)}
          />
          <Row
            title={t('widgets.organization.teams')}
            aside={formatNumber(teams.data?.length ?? 0, language)}
          />
        </Rows>
      </State>
    </Card>
  );
}

const AREA_ICON: Record<NotificationArea, LucideIcon> = {
  leave: CalendarOff,
  attendance: Clock,
  time: Timer,
  timesheet: CalendarCheck,
  task: ListChecks,
  project: Briefcase,
  calendar: CalendarDays,
  goal: Target,
  review: ClipboardCheck,
  feedback: MessageSquareText,
  one_on_one: MessagesSquare,
  checklist: ClipboardList,
  account: UserCog,
  other: Bell,
};
const NOTIFICATIONS_BY_SPAN = { 1: 4, 2: 6, 3: 10, 4: 10 } as const;

/** The latest notifications as a feed: by day, unread first in weight, opened (and marked read) in place. */
const wideSpan = (span: number) => span >= 3;

function NotificationsCard() {
  const { t, language } = useLang();
  const span = useWidgetSpan();
  const today = useToday();
  const zone = useTimeZone();
  const query = useNotifications();
  const { open } = useOpenNotification();
  const markAll = useMarkAllRead();
  const page = query.data?.pages[0];
  const all = page?.items ?? [];
  const unread = page?.unreadCount ?? 0;
  const groups = groupByDay(all.slice(0, NOTIFICATIONS_BY_SPAN[span]), today, zone);
  // the start of the 14 days is taken once, when the card opens
  const [since] = useState(() => new Date(Date.now() - 14 * 24 * 3600 * 1000));
  const areas = wideSpan(span) ? countByArea(all, since) : [];
  return (
    <Card id="notifications" icon={Bell} to="/notifications">
      <State query={query}>
        {all.length ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm">
                {unread > 0 ? (
                  <span className="font-semibold">
                    {t('widgets.notifications.unread', { count: unread })}
                  </span>
                ) : (
                  <span className="text-muted-foreground">
                    {t('widgets.notifications.allRead')}
                  </span>
                )}
              </p>
              {unread > 0 && (
                <Button
                  variant="ghost"
                  disabled={markAll.isPending}
                  onClick={() => markAll.mutate()}
                >
                  {t('widgets.notifications.markAllRead')}
                </Button>
              )}
            </div>
            <div className={cn(wideSpan(span) && 'grid gap-6 md:grid-cols-[2fr_1fr]')}>
              <div className="space-y-3">
                {groups.map(({ group, items }) => (
                  <section key={group} className="space-y-1">
                    <h3 className="text-xs font-semibold text-muted-foreground">
                      {t(`widgets.notifications.group.${group}`)}
                    </h3>
                    <ul className="space-y-1">
                      {items.map((n) => {
                        const Icon = AREA_ICON[notificationArea(n.type)];
                        const isUnread = n.readAt === null;
                        return (
                          <li key={n.id}>
                            <button
                              type="button"
                              onClick={() => open(n)}
                              className="glass-hover flex min-h-11 w-full items-start gap-2.5 rounded-lg px-2 py-2 text-left text-sm"
                            >
                              <span
                                aria-hidden="true"
                                className={cn(
                                  'mt-2 size-2 shrink-0 rounded-full',
                                  isUnread ? 'bg-primary' : 'bg-transparent',
                                )}
                              />
                              <Icon
                                aria-hidden="true"
                                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                              />
                              <span className={cn('min-w-0 flex-1', isUnread && 'font-medium')}>
                                <NotificationText type={n.type} params={n.params} />
                                <time
                                  dateTime={n.createdAt}
                                  title={formatDate(n.createdAt, language, {
                                    dateStyle: 'medium',
                                    timeStyle: 'short',
                                  })}
                                  className="mt-0.5 block text-xs font-normal text-muted-foreground"
                                >
                                  {formatRelative(n.createdAt, language)}
                                </time>
                              </span>
                              {isUnread && (
                                <span className="sr-only">
                                  {t('widgets.notifications.unreadItem')}
                                </span>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
              {areas.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold text-muted-foreground">
                    {t('widgets.notifications.byArea')}
                  </h3>
                  <HBars
                    max={Math.max(...areas.map((a) => a.count))}
                    items={areas.slice(0, 6).map((a) => ({
                      key: a.area,
                      label: t(`widgets.notifications.area.${a.area}`),
                      value: a.count,
                      text: formatNumber(a.count, language),
                    }))}
                  />
                </section>
              )}
            </div>
          </div>
        ) : (
          <Muted>{t('widgets.notifications.empty')}</Muted>
        )}
      </State>
    </Card>
  );
}

export const WIDGETS: Record<DashboardWidget, WidgetDef> = {
  stat_presence: {
    id: 'stat_presence',
    icon: UserCheck,
    permission: 'attendance.view',
    Component: PresenceStat,
  },
  stat_approvals: {
    id: 'stat_approvals',
    icon: Inbox,
    permission: 'leave.approve',
    Component: ApprovalsStat,
  },
  stat_hours: {
    id: 'stat_hours',
    icon: Timer,
    permission: 'time.log',
    Component: HoursStat,
  },
  stat_workload: {
    id: 'stat_workload',
    icon: Gauge,
    permission: 'capacity.view',
    Component: WorkloadStat,
  },
  stat_tasks: {
    id: 'stat_tasks',
    icon: ListChecks,
    permission: 'task.view',
    Component: TasksStat,
  },
  attendance: {
    id: 'attendance',
    icon: Clock,
    permission: 'attendance.record',
    Component: AttendanceCard,
  },
  leave: {
    id: 'leave',
    icon: CalendarOff,
    permission: 'leave.request',
    Component: LeaveCard,
  },
  approvals: {
    id: 'approvals',
    icon: Inbox,
    permission: 'leave.approve',
    Component: ApprovalsCard,
  },
  calendar: {
    id: 'calendar',
    icon: CalendarDays,
    permission: 'calendar.manage_own',
    Component: CalendarCard,
  },
  projects: {
    id: 'projects',
    icon: Briefcase,
    permission: 'project.view',
    Component: ProjectsCard,
  },
  tasks: {
    id: 'tasks',
    icon: ListChecks,
    permission: 'task.view',
    Component: TasksCard,
  },
  time: { id: 'time', icon: Timer, permission: 'time.log', Component: TimeChartCard },
  capacity: {
    id: 'capacity',
    icon: Gauge,
    permission: 'capacity.view',
    Component: CapacityCard,
  },
  goals: { id: 'goals', icon: Target, permission: 'goal.view', Component: GoalsCard },
  one_on_ones: {
    id: 'one_on_ones',
    icon: MessagesSquare,
    permission: 'one_on_one.manage',
    Component: OneOnOnesCard,
  },
  feedback: {
    id: 'feedback',
    icon: MessageSquareText,
    permission: 'feedback.give',
    Component: FeedbackCard,
  },
  skills: {
    id: 'skills',
    icon: Award,
    permission: 'skill.view',
    Component: SkillsCard,
  },
  reviews: {
    id: 'reviews',
    icon: ClipboardCheck,
    permission: 'review.view',
    Component: ReviewsCard,
  },
  analytics: {
    id: 'analytics',
    icon: ChartColumn,
    permission: 'analytics.view_team',
    Component: AnalyticsCard,
  },
  assistant: {
    id: 'assistant',
    icon: Sparkles,
    permission: 'ai.use',
    Component: AssistantCard,
  },
  retention: {
    id: 'retention',
    icon: Archive,
    permission: 'gdpr.manage_retention',
    Component: RetentionCard,
  },
  roles: {
    id: 'roles',
    icon: ShieldCheck,
    permission: 'admin.role.view',
    Component: RolesCard,
  },
  employees: {
    id: 'employees',
    icon: Users,
    permission: 'employee.view_directory',
    Component: EmployeesCard,
  },
  organization: {
    id: 'organization',
    icon: Network,
    permission: 'org.view',
    Component: OrganizationCard,
  },
  notifications: { id: 'notifications', icon: Bell, Component: NotificationsCard },
  waiting: { id: 'waiting', icon: Inbox, Component: WaitingCard },
  ...(Object.fromEntries(
    Object.entries(CHART_WIDGETS).map(([id, def]) => [id, { id, ...def }]),
  ) as Record<keyof typeof CHART_WIDGETS, WidgetDef>),
};

export const canUse = (widget: WidgetDef, granted: GrantedPermissions | undefined) =>
  !widget.permission || userHasPermission(granted, widget.permission);
