import type { TimeEntry } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { isApiError } from '@/lib/api-error';
import { useRefresh } from './use-refresh';

export const stopTimer = () => apiRequest<TimeEntry>('/time/timer/stop', { method: 'POST' });

export function useStopTimer() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: stopTimer,
    onSuccess: refresh,
    // Stopped somewhere else in the meantime: there is none to show any more.
    onError: (error) => (isApiError(error, 'NOT_FOUND') ? refresh() : undefined),
  });
}
