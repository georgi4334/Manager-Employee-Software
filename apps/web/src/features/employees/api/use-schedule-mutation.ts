import type { WorkSchedules } from '@intime/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { scheduleKeys } from './keys';

/** The answer of a change is the new state, so it goes straight into the cache. */
export function useScheduleMutation<V>(employeeId: string, run: (v: V) => Promise<WorkSchedules>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (state) => {
      client.setQueryData(scheduleKeys.of(employeeId), state);
      // Capacity shows the hours too.
      void client.invalidateQueries({ queryKey: ['capacity'] });
    },
  });
}
