import type { CreateDepartmentRequest, Department } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createDepartment = (body: CreateDepartmentRequest) =>
  apiRequest<Department>('/org/departments', { method: 'POST', body });

export function useCreateDepartment() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: createDepartment, onSuccess: refresh });
}
