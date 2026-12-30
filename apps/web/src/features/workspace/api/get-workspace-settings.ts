import type { WorkspaceSettings } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { workspaceKeys } from './keys';

const getWorkspaceSettings = () => apiRequest<WorkspaceSettings>('/settings/workspace');

export const getWorkspaceSettingsQueryOptions = () =>
  queryOptions({
    queryKey: workspaceKeys.settings,
    queryFn: getWorkspaceSettings,
    retry: false,
  });

export const useWorkspaceSettings = () => useQuery(getWorkspaceSettingsQueryOptions());
