import type { RetentionOverview } from '@intime/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { retentionKeys } from './keys';

/** The answer of a change is the new overview, so it goes straight into the cache. */
export function useOverviewMutation<V>(run: (v: V) => Promise<RetentionOverview>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (overview) => client.setQueryData(retentionKeys.overview, overview),
  });
}
