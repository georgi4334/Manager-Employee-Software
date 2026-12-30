import type { AiStatus } from '@intime/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { aiKeys } from './keys';

/** Mutations that answer with the new status put it straight into the cache. */
export function useStatusMutation<V>(fn: (v: V) => Promise<AiStatus>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (status) => client.setQueryData(aiKeys.status, status),
  });
}
