import type { TaskList } from '@intime/contracts';
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { type ListParams, taskKeys } from './keys';

export const PAGE_SIZE = 50;

export const getTasks = (params: ListParams) => {
  const query = new URLSearchParams({
    status: params.status,
    type: params.type,
    page: String(params.page),
    pageSize: String(params.pageSize ?? PAGE_SIZE),
  });
  if (params.projectId) query.set('projectId', params.projectId);
  if (params.mine) query.set('assignee', 'me');
  if (params.q.trim()) query.set('q', params.q.trim());
  return apiRequest<TaskList>(`/tasks?${query}`);
};

export const getTasksQueryOptions = (params: ListParams) =>
  queryOptions({
    queryKey: taskKeys.list(params),
    queryFn: () => getTasks(params),
    placeholderData: keepPreviousData,
    retry: false,
  });

export const useTasks = (params: ListParams, enabled = true) =>
  useQuery({ ...getTasksQueryOptions(params), enabled });
