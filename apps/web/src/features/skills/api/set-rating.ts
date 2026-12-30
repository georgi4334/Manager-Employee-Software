import type { PersonSkills } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const setRating = (employeeId: string, skillId: string, level: number) =>
  apiRequest<PersonSkills>(`/skills/employees/${employeeId}/ratings/${skillId}`, {
    method: 'PUT',
    body: { level },
  });

export function useSetRating(employeeId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ skillId, level }: { skillId: string; level: number }) =>
      setRating(employeeId, skillId, level),
    onSuccess: refresh,
  });
}
