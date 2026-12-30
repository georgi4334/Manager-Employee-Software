import type { PersonSkills } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const removeRating = (employeeId: string, skillId: string) =>
  apiRequest<PersonSkills>(`/skills/employees/${employeeId}/ratings/${skillId}`, {
    method: 'DELETE',
  });

export function useRemoveRating(employeeId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (skillId: string) => removeRating(employeeId, skillId),
    onSuccess: refresh,
  });
}
