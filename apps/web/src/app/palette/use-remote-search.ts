import { useQuery } from '@tanstack/react-query';
import { usePermission } from '@/lib/authorization';
import {
  searchPeopleQueryOptions,
  searchProjectsQueryOptions,
  searchTasksQueryOptions,
} from './api/search';
import type { PaletteScope } from './use-palette-scopes';

/** Which kinds of remote results a scope wants. */
const wants = (scope: PaletteScope, kind: 'people' | 'projects' | 'tasks') =>
  scope === 'all' || scope === kind;

/**
 * People, projects and tasks through the existing scoped list endpoints, each only with the permission of its page
 * (docs/adr/0039-command-palette.md). The API decides what comes back. A scope asks only for its own kind.
 */
export function useRemoteSearch(q: string, scope: PaletteScope = 'all') {
  const canPeople = usePermission('employee.view_directory');
  const canProjects = usePermission('project.view');
  const canTasks = usePermission('task.view');
  const people = useQuery({
    ...searchPeopleQueryOptions(q),
    enabled: q !== '' && canPeople && wants(scope, 'people'),
  });
  const projects = useQuery({
    ...searchProjectsQueryOptions(q),
    enabled: q !== '' && canProjects && wants(scope, 'projects'),
  });
  const tasks = useQuery({
    ...searchTasksQueryOptions(q),
    enabled: q !== '' && canTasks && wants(scope, 'tasks'),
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
