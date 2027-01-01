import type { PersonSkills } from '@intime/contracts';
import { apiRequest } from '@/lib/api-client';

export const removeRating = (employeeId: string, skillId: string) =>
  apiRequest<PersonSkills>(`/skills/employees/${employeeId}/ratings/${skillId}`, {
    method: 'DELETE',
  });
