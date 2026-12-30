import type { StartTimerRequest, TimeEntry } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const startTimer = (body: StartTimerRequest) =>
  apiRequest<TimeEntry>('/time/timer/start', { method: 'POST', body });

export function useStartTimer() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: startTimer, onSuccess: refresh });
}
