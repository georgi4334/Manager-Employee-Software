import type { SkillCatalog, UpdateSkillCategoryRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const updateCategory = (id: string, body: UpdateSkillCategoryRequest) =>
  apiRequest<SkillCatalog>(`/skills/categories/${id}`, { method: 'PATCH', body });

export function useUpdateCategory() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => updateCategory(id, { name }),
    onSuccess: refresh,
  });
}
