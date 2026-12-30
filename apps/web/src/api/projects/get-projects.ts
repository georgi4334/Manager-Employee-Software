import type { ProjectList } from '@intime/contracts';
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { type ListParams, projectKeys } from './keys';

export const PAGE_SIZE = 25;

export const getProjects = (params: ListParams) => {
  const query = new URLSearchParams({
    status: params.status,
    page: String(params.page),
    pageSize: String(PAGE_SIZE),
  });
  if (params.q.trim()) query.set('q', params.q.trim());
  if (params.clientId) query.set('clientId', params.clientId);
  return apiRequest<ProjectList>(`/projects?${query}`);
};

export const getProjectsQueryOptions = (params: ListParams) =>
  queryOptions({
    queryKey: projectKeys.list(params),
    queryFn: () => getProjects(params),
    placeholderData: keepPreviousData,
    retry: false,
  });

export const useProjects = (params: ListParams) => useQuery(getProjectsQueryOptions(params));
