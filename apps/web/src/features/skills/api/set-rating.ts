import type { PersonSkills } from '@intime/contracts';
import { apiRequest } from '@/lib/api-client';

export const setRating = (employeeId: string, skillId: string, level: number) =>
  apiRequest<PersonSkills>(`/skills/employees/${employeeId}/ratings/${skillId}`, {
    method: 'PUT',
    body: { level },
  });
