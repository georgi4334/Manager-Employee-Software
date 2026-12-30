import type { Employee } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useAfterChange } from './use-after-change';

export const reactivateEmployee = (id: string) =>
  apiRequest<Employee>(`/employees/${id}/reactivate`, { method: 'POST' });

export function useReactivateEmployee(id: string) {
  const after = useAfterChange();
  return useMutation({ mutationFn: () => reactivateEmployee(id), onSuccess: after });
}
