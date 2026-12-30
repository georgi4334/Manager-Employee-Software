import type { AiStatus } from '@intime/contracts';
import { apiRequest } from '@/lib/api-client';
import type { KeyScope } from './keys';
import { useStatusMutation } from './use-status-mutation';

export const removeKey = (scope: KeyScope) =>
  apiRequest<AiStatus>(`/ai/key/${scope}`, { method: 'DELETE' });

export const useRemoveKey = (scope: KeyScope) => useStatusMutation(() => removeKey(scope));
