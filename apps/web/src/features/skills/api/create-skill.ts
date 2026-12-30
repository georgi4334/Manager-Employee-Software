import type { CreateSkillRequest, SkillCatalog } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createSkill = (body: CreateSkillRequest) =>
  apiRequest<SkillCatalog>('/skills', { method: 'POST', body });

export function useCreateSkill() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: createSkill, onSuccess: refresh });
}
