import type { EmployeeList, ProjectList, TaskList } from '@intime/contracts';
import { Briefcase, ListChecks, UserRound, type LucideIcon } from 'lucide-react';
import { paths } from '@/config/paths';
import type { PaletteEntry } from './entries';
import { rank } from './match';
import type { PaletteScope } from './use-palette-scopes';

export type GroupId = 'actions' | 'pages' | 'people' | 'projects' | 'tasks';

export interface PaletteOption {
  id: string;
  group: GroupId;
  label: string;
  /** A section's path, shown as crumbs instead of the flat label. */
  crumbs?: readonly string[];
  /** Second line: what this is or where it belongs. */
  detail?: string;
  to: string;
  icon: LucideIcon;
}

/** Pages and actions shown at once; the rest comes up by typing. */
const LOCAL_LIMIT = 8;
const GROUP_ORDER: GroupId[] = ['actions', 'pages', 'people', 'projects', 'tasks'];
/** The groups each scope shows; Pages covers pages, sections and actions. */
const SCOPE_GROUPS: Record<PaletteScope, readonly GroupId[]> = {
  all: GROUP_ORDER,
  pages: ['actions', 'pages'],
  people: ['people'],
  projects: ['projects'],
  tasks: ['tasks'],
};

/** What the dialog offers for the typed text, in the order the arrow keys go through. */
export function paletteOptions({
  text,
  q,
  scope,
  entries,
  ...remote
}: {
  text: string;
  /** The query the remote results were asked for; empty when nothing was asked. */
  q: string;
  scope: PaletteScope;
  entries: readonly PaletteEntry[];
  people: EmployeeList['items'];
  projects: ProjectList['items'];
  tasks: TaskList['items'];
}): PaletteOption[] {
  const local = rank(text, entries, (e) => e.label);
  const actions = local
    .filter((e) => e.kind === 'action')
    .slice(0, text.trim() ? LOCAL_LIMIT : 4)
    .map((e): PaletteOption => ({ ...e, group: 'actions' }));
  const pages = local
    .filter((e) => e.kind !== 'action')
    .slice(0, LOCAL_LIMIT)
    .map((e): PaletteOption => ({ ...e, group: 'pages' }));
  // Remote results belong to the query they were asked for; while typing on they stay until the next answer.
  const fresh = q !== '' && text.trim() !== '';
  const people = fresh
    ? remote.people.map((p): PaletteOption => ({
        id: `person:${p.id}`,
        group: 'people',
        label: `${p.firstName} ${p.lastName}`,
        detail: [p.jobTitle, p.department?.name].filter(Boolean).join(' · ') || undefined,
        to: paths.employees.detail.getHref(p.id),
        icon: UserRound,
      }))
    : [];
  const projects = fresh
    ? remote.projects.map((p): PaletteOption => ({
        id: `project:${p.id}`,
        group: 'projects',
        label: p.name,
        detail: p.client ? `${p.code} · ${p.client.name}` : p.code,
        to: paths.projects.detail.getHref(p.id),
        icon: Briefcase,
      }))
    : [];
  const tasks = fresh
    ? remote.tasks.map((task): PaletteOption => ({
        id: `task:${task.id}`,
        group: 'tasks',
        label: task.title,
        detail: `${task.key} · ${task.project.name}`,
        to: paths.tasks.getHref({ project: task.project.id, q: task.key }),
        icon: ListChecks,
      }))
    : [];
  const byGroup: Record<GroupId, PaletteOption[]> = { actions, pages, people, projects, tasks };
  // With a query, places come before actions; on an empty palette, actions are the quick start.
  const order: GroupId[] = text.trim()
    ? ['pages', 'actions', 'people', 'projects', 'tasks']
    : GROUP_ORDER;
  return order
    .filter((group) => SCOPE_GROUPS[scope].includes(group))
    .flatMap((group) => byGroup[group]);
}

export interface PaletteGroup {
  group: GroupId;
  /** Each option with its position in the whole list. */
  items: { option: PaletteOption; index: number }[];
}

/** The options under their headings; groups without an option are left out. */
export const groupOptions = (options: readonly PaletteOption[]): PaletteGroup[] =>
  GROUP_ORDER.map((group) => ({
    group,
    items: options
      .map((option, index) => ({ option, index }))
      .filter(({ option }) => option.group === group),
  }))
    .filter((g) => g.items.length > 0)
    .sort((a, b) => a.items[0]!.index - b.items[0]!.index);
