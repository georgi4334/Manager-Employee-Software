import type { LeaveType, UpdateLeaveTypeRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const updateType = (id: string, body: UpdateLeaveTypeRequest) =>
  apiRequest<LeaveType>(`/leave/types/${id}`, { method: 'PATCH', body });

export function useUpdateType(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: Parameters<typeof updateType>[1]) => updateType(id, body),
    onSuccess: refresh,
  });
}
