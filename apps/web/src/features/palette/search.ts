import type { EmployeeList, ProjectList, TaskList } from '@intime/contracts';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { usePermission } from '@/features/auth/permissions';
import { apiRequest } from '@/shared/api/client';

/** Results per kind, the delay after typing and the shortest query that is sent. */
export const REMOTE_LIMIT = 5;
export const REMOTE_DELAY_MS = 250;
export const REMOTE_MIN_CHARS = 2;

const list = (path: string, q: string, extra: Record<string, string>) =>
  `${path}?${new URLSearchParams({ q, page: '1', pageSize: String(REMOTE_LIMIT), ...extra })}`;

/** What the palette searches in: everything, or one kind (docs/adr/0039-command-palette.md). */
export type PaletteScope = 'all' | 'pages' | 'people' | 'projects' | 'tasks';

/** Which kinds of remote results a scope wants. */
const wants = (scope: PaletteScope, kind: 'people' | 'projects' | 'tasks') =>
  scope === 'all' || scope === kind;

/** The scopes the person can use: People, Projects and Tasks only with the permission of their page. */
export function usePaletteScopes(): PaletteScope[] {
  const canPeople = usePermission('employee.view_directory');
  const canProjects = usePermission('project.view');
  const canTasks = usePermission('task.view');
  return [
    'all',
    'pages',
    ...(canPeople ? (['people'] as const) : []),
    ...(canProjects ? (['projects'] as const) : []),
    ...(canTasks ? (['tasks'] as const) : []),
  ];
}

export const searchKeys = {
  people: (q: string) => ['palette', 'people', q] as const,
  projects: (q: string) => ['palette', 'projects', q] as const,
  tasks: (q: string) => ['palette', 'tasks', q] as const,
};

/** The typed text after a short pause, or '' while it is too short to send. */
export function useDebouncedQuery(text: string): string {
  const [value, setValue] = useState('');
  useEffect(() => {
    const trimmed = text.trim();
    const timer = setTimeout(
      () => setValue(trimmed.length >= REMOTE_MIN_CHARS ? trimmed : ''),
      REMOTE_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [text]);
  return value;
}

/**
 * People, projects and tasks through the existing scoped list endpoints, each only with the permission of its page
 * (docs/adr/0039-command-palette.md). The API decides what comes back. A scope asks only for its own kind.
 */
export function useRemoteSearch(q: string, scope: PaletteScope = 'all') {
  const canPeople = usePermission('employee.view_directory');
  const canProjects = usePermission('project.view');
  const canTasks = usePermission('task.view');
  const opts = { staleTime: 30_000, retry: false } as const;
  const people = useQuery({
    queryKey: searchKeys.people(q),
    queryFn: () => apiRequest<EmployeeList>(list('/employees', q, { status: 'active' })),
    enabled: q !== '' && canPeople && wants(scope, 'people'),
    ...opts,
  });
  const projects = useQuery({
    queryKey: searchKeys.projects(q),
    queryFn: () => apiRequest<ProjectList>(list('/projects', q, { status: 'all' })),
    enabled: q !== '' && canProjects && wants(scope, 'projects'),
    ...opts,
  });
  const tasks = useQuery({
    queryKey: searchKeys.tasks(q),
    queryFn: () => apiRequest<TaskList>(list('/tasks', q, { status: 'all', type: 'all' })),
    enabled: q !== '' && canTasks && wants(scope, 'tasks'),
    ...opts,
  });
  const all = [people, projects, tasks];
  // A kind outside the scope is not asked; an old error of it must not show.
  const inScope = (['people', 'projects', 'tasks'] as const)
    .filter((kind) => wants(scope, kind))
    .map((kind) => ({ people, projects, tasks })[kind]);
  return {
    people: wants(scope, 'people') ? (people.data?.items ?? []) : [],
    projects: wants(scope, 'projects') ? (projects.data?.items ?? []) : [],
    tasks: wants(scope, 'tasks') ? (tasks.data?.items ?? []) : [],
    searching: all.some((query) => query.isFetching),
    failed: inScope.some((query) => query.isError),
  };
}
