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

/** The headed groups a person may arrange (docs/adr/0046-menu-group-order.md); `top` and `admin` stay in place. */
export const MOVABLE_NAV_GROUPS = ['workday', 'work', 'people', 'growth', 'insights'] as const;
export type MovableNavGroup = (typeof MOVABLE_NAV_GROUPS)[number];

function isMovable(value: unknown): value is MovableNavGroup {
  return (MOVABLE_NAV_GROUPS as readonly unknown[]).includes(value);
}

/** A stored order made safe: known ids once each, missing groups appended in the default order. */
export function normalizeGroupOrder(stored: unknown): MovableNavGroup[] {
  const known = Array.isArray(stored) ? stored.filter(isMovable) : [];
  const unique = [...new Set(known)];
  return [...unique, ...MOVABLE_NAV_GROUPS.filter((g) => !unique.includes(g))];
}

export function isDefaultGroupOrder(order: readonly MovableNavGroup[]): boolean {
  return order.every((group, i) => group === MOVABLE_NAV_GROUPS[i]);
}

/**
 * Swaps a group with its nearest visible neighbour in the given direction; groups the person cannot see keep their
 * places. Past either end (or for a group that is not visible) the order is returned unchanged.
 */
export function moveNavGroup(
  order: readonly MovableNavGroup[],
  group: MovableNavGroup,
  direction: 'up' | 'down',
  visible: readonly NavGroup[] = order,
): MovableNavGroup[] {
  const next = [...order];
  const from = next.indexOf(group);
  if (from < 0 || !visible.includes(group)) return next;
  const step = direction === 'up' ? -1 : 1;
  for (let to = from + step; to >= 0 && to < next.length; to += step) {
    if (visible.includes(next[to]!)) {
      [next[from], next[to]] = [next[to]!, next[from]!];
      return next;
    }
  }
  return next;
}

/** The menu order of all groups: `top`, the movable groups as arranged, then `admin`. */
export function navGroupOrder(order: readonly MovableNavGroup[] = MOVABLE_NAV_GROUPS): NavGroup[] {
  return ['top', ...normalizeGroupOrder(order), 'admin'];
}

/** The visible entries by group, in menu order; groups without a visible entry are left out. */
export function groupNavItems(
  items: readonly NavItem[],
  order: readonly MovableNavGroup[] = MOVABLE_NAV_GROUPS,
): { group: NavGroup; items: NavItem[] }[] {
  return navGroupOrder(order)
    .map((group) => ({
      group,
      items: items.filter((i) => i.group === group),
    }))
    .filter((g) => g.items.length > 0);
}
