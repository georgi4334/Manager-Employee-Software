import type { ProjectDetail } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { projectKeys } from './keys';

export const getProject = (id: string) => apiRequest<ProjectDetail>(`/projects/${id}`);

export const getProjectQueryOptions = (id: string) =>
  queryOptions({
    queryKey: projectKeys.detail(id),
    queryFn: () => getProject(id),
    retry: false,
  });

/** A form may not have a project yet: no id, no request. */
export const useProject = (id: string) =>
  useQuery({ ...getProjectQueryOptions(id), enabled: id !== '' });
