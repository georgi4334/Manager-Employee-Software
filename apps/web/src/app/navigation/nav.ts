import type { GrantedPermissions } from '@intime/contracts';
import {
  CalendarDays,
  CalendarOff,
  Briefcase,
  Clock,
  Gauge,
  Target,
  MessagesSquare,
  MessageSquareText,
  Award,
  ClipboardCheck,
  ChartColumn,
  Sparkles,
  Archive,
  ScrollText,
  Building2,
  ShieldCheck,
  ListChecks,
  ListTodo,
  Timer,
  LayoutDashboard,
  Inbox,
  PackageOpen,
  Network,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { paths } from '@/config/paths';
import type navMessages from '@/i18n/locales/en/nav.json';
import { userHasPermission, type PermissionRequirement } from '@/lib/authorization';

export interface NavItem {
  path: string;
  /** Key in the `nav` translation namespace. */
  labelKey: keyof typeof navMessages;
  icon: LucideIcon;
  /** A shorter label for the narrow bottom bar. */
  shortLabelKey?: keyof typeof navMessages;
  /** Shown in the mobile bottom bar; the rest live under "More". */
  primary: boolean;
  /** Who sees this entry (any one of the permissions is enough). Everyone, when omitted. */
  permission?: PermissionRequirement;
  /** The menu group it is listed under (docs/adr/0037-navigation-groups.md). */
  group: NavGroup;
}

/** Menu groups in order; `top` has no heading, `admin` sits apart at the bottom. */
export const NAV_GROUPS = [
  'top',
  'workday',
  'work',
  'people',
  'growth',
  'insights',
  'admin',
] as const;
export type NavGroup = (typeof NAV_GROUPS)[number];

export const GROUP_LABEL: Record<Exclude<NavGroup, 'top'>, keyof typeof navMessages> = {
  workday: 'groupWorkday',
  work: 'groupWork',
  people: 'groupPeople',
  growth: 'groupGrowth',
  insights: 'groupInsights',
  admin: 'groupAdmin',
};

export const NAV_ITEMS: NavItem[] = [
  {
    path: paths.dashboard.path,
    labelKey: 'dashboard',
    icon: LayoutDashboard,
    primary: true,
    group: 'top',
  },
  {
    path: paths.inbox.path,
    labelKey: 'inbox',
    shortLabelKey: 'inboxShort',
    icon: Inbox,
    primary: true,
    group: 'top',
  },
  {
    path: paths.assistant.path,
    labelKey: 'assistant',
    icon: Sparkles,
    primary: false,
    permission: 'ai.use',
    group: 'top',
  },
  {
    path: paths.attendance.path,
    labelKey: 'attendance',
    icon: Clock,
    primary: false,
    permission: ['attendance.record', 'attendance.view'],
    group: 'workday',
  },
  {
    path: paths.leave.path,
    labelKey: 'leave',
    icon: CalendarOff,
    primary: true,
    permission: ['leave.request', 'leave.view'],
    group: 'workday',
  },
  {
    path: paths.calendar.path,
    labelKey: 'calendar',
    icon: CalendarDays,
    primary: true,
    permission: ['calendar.manage_own', 'calendar.view_free_busy'],
    group: 'workday',
  },
  {
    path: paths.time.path,
    labelKey: 'time',
    icon: Timer,
    primary: false,
    permission: ['time.log', 'time.view'],
    group: 'workday',
  },
  {
    path: paths.requests.path,
    labelKey: 'requests',
    icon: PackageOpen,
    primary: false,
    permission: ['request.create', 'request.handle', 'request.manage_kinds'],
    group: 'workday',
  },
  {
    path: paths.projects.list.path,
    labelKey: 'projects',
    icon: Briefcase,
    primary: false,
    permission: 'project.view',
    group: 'work',
  },
  {
    path: paths.tasks.path,
    labelKey: 'tasks',
    icon: ListChecks,
    primary: false,
    permission: 'task.view',
    group: 'work',
  },
  {
    path: paths.capacity.path,
    labelKey: 'capacity',
    icon: Gauge,
    primary: false,
    permission: 'capacity.view',
    group: 'work',
  },
  {
    path: paths.employees.list.path,
    labelKey: 'employees',
    icon: Users,
    primary: false,
    permission: 'employee.view_directory',
    group: 'people',
  },
  {
    path: paths.organization.path,
    labelKey: 'organization',
    icon: Network,
    primary: false,
    permission: 'org.view',
    group: 'people',
  },
  {
    path: paths.checklists.list.path,
    labelKey: 'checklists',
    icon: ListTodo,
    primary: false,
    permission: ['checklist.view', 'checklist.manage'],
    group: 'people',
  },
  {
    path: paths.goals.list.path,
    labelKey: 'goals',
    icon: Target,
    primary: false,
    permission: 'goal.view',
    group: 'growth',
  },
  {
    path: paths.oneOnOnes.list.path,
    labelKey: 'oneOnOnes',
    icon: MessagesSquare,
    primary: false,
    permission: 'one_on_one.manage',
    group: 'growth',
  },
  {
    path: paths.feedback.path,
    labelKey: 'feedback',
    icon: MessageSquareText,
    primary: false,
    permission: ['feedback.give', 'feedback.view_received'],
    group: 'growth',
  },
  {
    path: paths.skills.path,
    labelKey: 'skills',
    icon: Award,
    primary: false,
    permission: 'skill.view',
    group: 'growth',
  },
  {
    path: paths.reviews.list.path,
    labelKey: 'reviews',
    icon: ClipboardCheck,
    primary: false,
    permission: 'review.view',
    group: 'growth',
  },
  {
    path: paths.analytics.path,
    labelKey: 'analytics',
    icon: ChartColumn,
    primary: false,
    permission: 'analytics.view_team',
    group: 'insights',
  },
  {
    path: paths.roles.list.path,
    labelKey: 'roles',
    icon: ShieldCheck,
    primary: false,
    permission: 'admin.role.view',
    group: 'admin',
  },
  {
    path: paths.retention.path,
    labelKey: 'retention',
    icon: Archive,
    primary: false,
    permission: 'gdpr.manage_retention',
    group: 'admin',
  },
  {
    path: paths.auditLog.path,
    labelKey: 'auditLog',
    icon: ScrollText,
    primary: false,
    permission: 'admin.audit_log.view',
    group: 'admin',
  },
  {
    path: paths.settings.workspace.path,
    labelKey: 'workspace',
    icon: Building2,
    primary: false,
    permission: 'admin.tenant.settings',
    group: 'admin',
  },
];

/** The entries the current user may open (cosmetic filtering; routes and the API enforce it). */
export function visibleNavItems(granted: GrantedPermissions | undefined): NavItem[] {
  return NAV_ITEMS.filter(
    (item) => !item.permission || userHasPermission(granted, item.permission),
  );
}
