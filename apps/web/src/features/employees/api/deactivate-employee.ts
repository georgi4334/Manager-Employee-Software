import type { DeactivateEmployeeRequest, Employee } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useAfterChange } from './use-after-change';

export const deactivateEmployee = (id: string, body: DeactivateEmployeeRequest) =>
  apiRequest<Employee>(`/employees/${id}/deactivate`, { method: 'POST', body });

export function useDeactivateEmployee(id: string) {
  const after = useAfterChange();
  return useMutation({
    mutationFn: (body: Parameters<typeof deactivateEmployee>[1]) => deactivateEmployee(id, body),
    onSuccess: after,
  });
}
