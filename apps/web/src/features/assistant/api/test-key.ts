import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import type { KeyScope } from './keys';

export const testKey = (scope: KeyScope) =>
  apiRequest<{ ok: boolean }>(`/ai/key/${scope}/test`, { method: 'POST' });

export const useTestKey = (scope: KeyScope) => useMutation({ mutationFn: () => testKey(scope) });
