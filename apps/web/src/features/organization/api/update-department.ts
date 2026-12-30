import type { Department, UpdateDepartmentRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const updateDepartment = (id: string, body: UpdateDepartmentRequest) =>
  apiRequest<Department>(`/org/departments/${id}`, { method: 'PATCH', body });

export function useUpdateDepartment(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: Parameters<typeof updateDepartment>[1]) => updateDepartment(id, body),
    onSuccess: refresh,
  });
}
