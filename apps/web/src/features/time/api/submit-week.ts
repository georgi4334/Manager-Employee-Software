import type { Timesheet } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const submitWeek = (weekStart: string) =>
  apiRequest<Timesheet>('/time/timesheets/submit', { method: 'POST', body: { weekStart } });

export function useSubmitWeek() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: submitWeek, onSuccess: refresh });
}
