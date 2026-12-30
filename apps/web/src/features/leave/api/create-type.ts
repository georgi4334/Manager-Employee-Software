import type { CreateLeaveTypeRequest, LeaveType } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createType = (body: CreateLeaveTypeRequest) =>
  apiRequest<LeaveType>('/leave/types', { method: 'POST', body });

export function useCreateType() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: createType, onSuccess: refresh });
}
