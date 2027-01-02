import type { DashboardWidget, GrantedPermissions } from '@intime/contracts';
import {
  type LucideIcon,
  MapPinned,
  UserCheck,
  Inbox,
  Timer,
  Gauge,
  ListChecks,
  Clock,
  CalendarOff,
  CalendarDays,
  Briefcase,
  Target,
  MessagesSquare,
  MessageSquareText,
  Award,
  ClipboardCheck,
  ChartColumn,
  Sparkles,
  Archive,
  ShieldCheck,
  Users,
  Network,
  Bell,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { Features } from '@/app/navigation/sections';
import { type PermissionRequirement, userHasPermission } from '@/lib/authorization';
import { AnalyticsCard } from './analytics-card';
import { ApprovalsCard } from './approvals-card';
import { ApprovalsStat } from './approvals-stat';
import { AssistantCard } from './assistant-card';
import { AttendanceCard } from './attendance-card';
import { CalendarCard } from './calendar-card';
import { CapacityCard } from './capacity-card';
import { CHART_WIDGETS } from './chart-widgets';
import { EmployeesCard } from './employees-card';
import { FeedbackCard } from './feedback-card';
import { GoalsCard } from './goals-card';
import { HoursStat } from './hours-stat';
import { LeaveCard } from './leave-card';
import { NotificationsCard } from './notifications-card';
import { OneOnOnesCard } from './one-on-ones-card';
import { OrganizationCard } from './organization-card';
import { PresenceStat } from './presence-stat';
import { ProjectsCard } from './projects-card';
import { RetentionCard } from './retention-card';
import { ReviewsCard } from './reviews-card';
import { RolesCard } from './roles-card';
import { SkillsCard } from './skills-card';
import { TasksCard } from './tasks-card';
import { TasksStat } from './tasks-stat';
import { TeamWeekStat } from './team-week-stat';
import { TimeChartCard } from './time-chart-card';
import { WaitingCard } from './waiting-card';
import { WorkloadStat } from './workload-stat';

export interface WidgetDef {
  id: DashboardWidget;
  icon: LucideIcon;
  /** Who can use the widget (cosmetic: every request it makes is checked by the server). */
  permission?: PermissionRequirement;
  /** A company switch the widget needs. */
  feature?: keyof Features;
  Component: () => ReactNode;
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
  stat_team_week: {
    id: 'stat_team_week',
    icon: MapPinned,
    permission: ['attendance.record', 'attendance.view'],
    feature: 'teamWeek',
    Component: TeamWeekStat,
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

export const canUse = (
  widget: WidgetDef,
  granted: GrantedPermissions | undefined,
  features: Features = {},
) =>
  (!widget.permission || userHasPermission(granted, widget.permission)) &&
  (!widget.feature || features[widget.feature] === true);
