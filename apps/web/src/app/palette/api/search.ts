import type { EmployeeList, ProjectList, TaskList } from '@intime/contracts';
import { queryOptions } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';

/** Results per kind. */
export const REMOTE_LIMIT = 5;

const searchKeys = {
  people: (q: string) => ['palette', 'people', q] as const,
  projects: (q: string) => ['palette', 'projects', q] as const,
  tasks: (q: string) => ['palette', 'tasks', q] as const,
};

const searchList = <List>(path: string, q: string, extra: Record<string, string>) =>
  apiRequest<List>(
    `${path}?${new URLSearchParams({ q, page: '1', pageSize: String(REMOTE_LIMIT), ...extra })}`,
  );

export const searchPeople = (q: string) =>
  searchList<EmployeeList>('/employees', q, { status: 'active' });

export const searchProjects = (q: string) =>
  searchList<ProjectList>('/projects', q, { status: 'all' });

export const searchTasks = (q: string) =>
  searchList<TaskList>('/tasks', q, { status: 'all', type: 'all' });

const fresh = { staleTime: 30_000, retry: false } as const;

export const searchPeopleQueryOptions = (q: string) =>
  queryOptions({ queryKey: searchKeys.people(q), queryFn: () => searchPeople(q), ...fresh });

export const searchProjectsQueryOptions = (q: string) =>
  queryOptions({ queryKey: searchKeys.projects(q), queryFn: () => searchProjects(q), ...fresh });

export const searchTasksQueryOptions = (q: string) =>
  queryOptions({ queryKey: searchKeys.tasks(q), queryFn: () => searchTasks(q), ...fresh });
