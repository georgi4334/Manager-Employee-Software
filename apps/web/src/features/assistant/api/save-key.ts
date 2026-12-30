import type { AiKeyRequest, AiStatus } from '@intime/contracts';
import { apiRequest } from '@/lib/api-client';
import type { KeyScope } from './keys';
import { useStatusMutation } from './use-status-mutation';

export const saveKey = (scope: KeyScope, body: AiKeyRequest) =>
  apiRequest<AiStatus>(`/ai/key/${scope}`, { method: 'PUT', body });

export const useSaveKey = (scope: KeyScope) =>
  useStatusMutation((body: Parameters<typeof saveKey>[1]) => saveKey(scope, body));
