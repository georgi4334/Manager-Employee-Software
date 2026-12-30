import type { Employee, UpdateEmployeeRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useAfterChange } from './use-after-change';

export const updateEmployee = (id: string, body: UpdateEmployeeRequest) =>
  apiRequest<Employee>(`/employees/${id}`, { method: 'PATCH', body });

export function useUpdateEmployee(id: string) {
  const after = useAfterChange();
  return useMutation({
    mutationFn: (body: Parameters<typeof updateEmployee>[1]) => updateEmployee(id, body),
    onSuccess: after,
  });
}
