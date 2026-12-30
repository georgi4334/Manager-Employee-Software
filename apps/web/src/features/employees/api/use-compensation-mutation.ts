import type { Compensation } from '@intime/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { compensationKeys } from './keys';

/** The answer of a change is the new state, so it goes straight into the cache. */
export function useCompensationMutation<V>(
  employeeId: string,
  run: (v: V) => Promise<Compensation>,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (state) => client.setQueryData(compensationKeys.of(employeeId), state),
  });
}
