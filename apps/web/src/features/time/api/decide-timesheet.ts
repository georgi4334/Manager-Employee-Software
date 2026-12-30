import type { Timesheet } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const decideTimesheet = (id: string, action: 'approve' | 'reject' | 'reopen') =>
  apiRequest<Timesheet>(`/time/timesheets/${id}/${action}`, { method: 'POST' });

export function useDecideTimesheet() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' | 'reopen' }) =>
      decideTimesheet(id, action),
    onSuccess: refresh,
  });
}
