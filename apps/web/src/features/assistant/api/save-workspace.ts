import type { AiStatus, AiWorkspaceRequest } from '@intime/contracts';
import { apiRequest } from '@/lib/api-client';
import { useStatusMutation } from './use-status-mutation';

export const saveWorkspace = (body: AiWorkspaceRequest) =>
  apiRequest<AiStatus>('/ai/workspace', { method: 'PUT', body });

export const useSaveWorkspace = () => useStatusMutation(saveWorkspace);
