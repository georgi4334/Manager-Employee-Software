import type { Employee, UpdateOwnEmployeeRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useAfterChange } from './use-after-change';

export const updateOwnEmployee = (body: UpdateOwnEmployeeRequest) =>
  apiRequest<Employee>('/employees/me', { method: 'PATCH', body });

export function useUpdateOwnEmployee() {
  const after = useAfterChange();
  return useMutation({ mutationFn: updateOwnEmployee, onSuccess: after });
}
