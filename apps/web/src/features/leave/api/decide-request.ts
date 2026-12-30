import type { DecisionRequest, LeaveRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const decideRequest = (
  id: string,
  action: 'approve' | 'reject' | 'cancel',
  body: DecisionRequest,
) => apiRequest<LeaveRequest>(`/leave/requests/${id}/${action}`, { method: 'POST', body });

export function useDecideRequest(action: 'approve' | 'reject' | 'cancel') {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ request, comment }: { request: LeaveRequest; comment?: string }) =>
      decideRequest(request.id, action, comment ? { comment } : {}),
    onSuccess: refresh,
  });
}
