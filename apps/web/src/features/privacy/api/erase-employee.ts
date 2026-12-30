import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';

export const eraseEmployee = (employeeId: string) =>
  apiRequest(`/privacy/erase/${employeeId}`, { method: 'POST', body: { confirm: true } });

export function useEraseEmployee(employeeId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => eraseEmployee(employeeId),
    // The record now shows a placeholder everywhere (lists, details, leave, attendance).
    onSuccess: () => client.invalidateQueries(),
  });
}
