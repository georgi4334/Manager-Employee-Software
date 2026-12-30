import type { Employee, InviteEmployeeRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useAfterChange } from './use-after-change';

export const inviteEmployee = (id: string, body: InviteEmployeeRequest) =>
  apiRequest<Employee>(`/employees/${id}/invitation`, { method: 'POST', body });

export function useInviteEmployee(id: string) {
  const after = useAfterChange();
  return useMutation({
    mutationFn: (body: Parameters<typeof inviteEmployee>[1]) => inviteEmployee(id, body),
    onSuccess: after,
  });
}
