import type {
  CurrentUser,
  GrantedPermissions,
  PermissionCode,
  PermissionScope,
} from '@intime/contracts';
import { paths } from '@/config/paths';
import { useCurrentUser } from '@/lib/auth';
import { userHasPermission, type PermissionRequirement } from '@/lib/authorization';

/** What a company can switch on (`workspace` of the signed-in user). */
export type Features = Partial<Pick<CurrentUser['workspace'], 'teamWeek'>>;

type Rule = (granted: GrantedPermissions | undefined, features: Features) => boolean;

export interface PageSections {
  /** The i18n namespace whose `tabs.<name>` keys label the sections. */
  ns:
    | 'attendance'
    | 'leave'
    | 'time'
    | 'projects'
    | 'tasks'
    | 'organization'
    | 'meetings'
    | 'feedback'
    | 'skills'
    | 'reviews'
    | 'assistant'
    | 'checklists'
    | 'requests';
  /** The query parameter that picks a section; the first visible section is the page without it. */
  param: 'tab' | 'box' | 'status' | 'view';
  /** Parameters of the address that apply to every section: a link to another section keeps them. */
  keep?: readonly string[];
  sections: readonly { name: string; when?: Rule }[];
}

const has =
  (requirement: PermissionRequirement, atLeast?: PermissionScope) =>
  (granted: GrantedPermissions | undefined): boolean =>
    userHasPermission(granted, requirement, atLeast);
const scopeOf = (granted: GrantedPermissions | undefined, code: PermissionCode) => granted?.[code];

/**
 * The sections (tabs) of each page and who sees them (docs/adr/0037-navigation-groups.md). The pages build their tab
 * lists from here and the side menu shows the same list under the open entry, so the two never drift apart. Cosmetic:
 * the routes and the API decide.
 */
export const PAGE_SECTIONS = {
  [paths.attendance.path]: {
    ns: 'attendance',
    param: 'tab',
    sections: [
      { name: 'today', when: has('attendance.record') },
      // docs/adr/0056-who-is-in.md
      {
        name: 'week',
        when: (g, features) =>
          features.teamWeek === true && has(['attendance.record', 'attendance.view'])(g),
      },
      {
        name: 'history',
        when: (g) => has('attendance.record')(g) && has('attendance.view')(g),
      },
      { name: 'team', when: has('attendance.view', 'reports') },
    ],
  },
  [paths.leave.path]: {
    ns: 'leave',
    param: 'tab',
    sections: [
      { name: 'my', when: has('leave.request') },
      { name: 'approvals', when: has('leave.approve') },
      { name: 'team', when: has('leave.view', 'reports') },
      { name: 'settings', when: has('leave.manage_types_policies') },
    ],
  },
  [paths.time.path]: {
    ns: 'time',
    param: 'tab',
    sections: [
      { name: 'week', when: has(['time.log', 'time.view']) },
      { name: 'approvals', when: has('timesheet.approve') },
      {
        name: 'reports',
        when: (g) => has('time.report_project')(g) || has('time.view', 'reports')(g),
      },
    ],
  },
  [paths.requests.path]: {
    ns: 'requests',
    param: 'tab',
    // Everybody sees "To handle": a kind can name anybody, and no permission says so (ADR 0055).
    sections: [
      { name: 'mine' },
      { name: 'handle' },
      { name: 'kinds', when: has('request.manage_kinds') },
    ],
  },
  [paths.projects.list.path]: {
    ns: 'projects',
    param: 'tab',
    sections: [{ name: 'projects' }, { name: 'clients', when: has('client.view') }],
  },
  [paths.tasks.path]: {
    ns: 'tasks',
    param: 'view',
    keep: ['project'],
    sections: [{ name: 'list' }, { name: 'board' }],
  },
  [paths.organization.path]: {
    ns: 'organization',
    param: 'tab',
    sections: [{ name: 'chart' }, { name: 'departments' }, { name: 'teams' }],
  },
  [paths.oneOnOnes.list.path]: {
    ns: 'meetings',
    param: 'status',
    sections: [{ name: 'upcoming' }, { name: 'past' }, { name: 'all' }],
  },
  [paths.feedback.path]: {
    ns: 'feedback',
    param: 'box',
    sections: [
      { name: 'received', when: has('feedback.view_received') },
      { name: 'given', when: has('feedback.give') },
      { name: 'reported', when: has('feedback.moderate') },
    ],
  },
  [paths.skills.path]: {
    ns: 'skills',
    param: 'tab',
    sections: [
      { name: 'mine' },
      { name: 'people' },
      { name: 'catalog', when: has('skill.manage_catalog') },
    ],
  },
  [paths.checklists.list.path]: {
    ns: 'checklists',
    param: 'tab',
    sections: [
      { name: 'mine' },
      {
        name: 'people',
        when: (g) =>
          (scopeOf(g, 'checklist.view') !== undefined && scopeOf(g, 'checklist.view') !== 'own') ||
          has('checklist.manage')(g),
      },
      { name: 'templates', when: has('checklist.manage_templates') },
    ],
  },
  [paths.reviews.list.path]: {
    ns: 'reviews',
    param: 'tab',
    sections: [
      { name: 'mine' },
      {
        name: 'team',
        when: (g) => ['reports', 'all'].includes(scopeOf(g, 'review.view') ?? ''),
      },
      { name: 'all', when: (g) => scopeOf(g, 'review.view') === 'all' },
      { name: 'cycles', when: has('review.manage_cycles') },
    ],
  },
  [paths.assistant.path]: {
    ns: 'assistant',
    param: 'tab',
    sections: [{ name: 'chat' }, { name: 'settings' }],
  },
} as const satisfies Record<string, PageSections>;

export type SectionPage = keyof typeof PAGE_SECTIONS;
export type SectionName<P extends SectionPage> =
  (typeof PAGE_SECTIONS)[P]['sections'][number]['name'];

/** The sections of a page the user sees, in order. */
export function visibleSections<P extends SectionPage>(
  page: P,
  granted: GrantedPermissions | undefined,
  features: Features = {},
): SectionName<P>[] {
  const sections: readonly { name: string; when?: Rule }[] = PAGE_SECTIONS[page].sections;
  return sections
    .filter((s) => !s.when || s.when(granted, features))
    .map((s) => s.name as SectionName<P>);
}

/** The link to a section: the first one is the page itself. `address` is the open page's, whose shared filters stay. */
export function sectionHref(
  page: SectionPage,
  name: string,
  first: string,
  address?: URLSearchParams,
): string {
  const { param, keep = [] }: PageSections = PAGE_SECTIONS[page];
  const query = new URLSearchParams();
  for (const key of keep) {
    const value = address?.get(key);
    if (value) query.set(key, value);
  }
  if (name !== first) query.set(param, name);
  const search = query.toString();
  return search ? `${page}?${search}` : page;
}

/** The sections of a page the signed-in user sees. */
export function useVisibleSections<P extends SectionPage>(page: P): SectionName<P>[] {
  const { data: user } = useCurrentUser();
  return visibleSections(
    page,
    user?.permissions as GrantedPermissions | undefined,
    user?.workspace,
  );
}
