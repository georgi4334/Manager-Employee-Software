import type { CreateLeaveRequest, LeaveRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createRequest = (body: CreateLeaveRequest) =>
  apiRequest<LeaveRequest>('/leave/requests', { method: 'POST', body });

export function useCreateRequest() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: createRequest, onSuccess: refresh });
}
