import type { SkillCatalog, UpdateSkillRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const updateSkill = (id: string, body: UpdateSkillRequest) =>
  apiRequest<SkillCatalog>(`/skills/${id}`, { method: 'PATCH', body });

export function useUpdateSkill() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Parameters<typeof updateSkill>[1] }) =>
      updateSkill(id, body),
    onSuccess: refresh,
  });
}
