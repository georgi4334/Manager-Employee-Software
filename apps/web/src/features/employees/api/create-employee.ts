import type { CreateEmployeeRequest, Employee } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useAfterChange } from './use-after-change';

export const createEmployee = (body: CreateEmployeeRequest) =>
  apiRequest<Employee>('/employees', { method: 'POST', body });

export function useCreateEmployee() {
  const after = useAfterChange();
  return useMutation({ mutationFn: createEmployee, onSuccess: after });
}
