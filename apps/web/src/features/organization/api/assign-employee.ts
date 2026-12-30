import type { AssignmentRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const assignEmployee = (id: string, body: AssignmentRequest) =>
  apiRequest(`/org/employees/${id}/assignment`, { method: 'PUT', body });

export function useAssignEmployee(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: Parameters<typeof assignEmployee>[1]) => assignEmployee(id, body),
    onSuccess: refresh,
  });
}
