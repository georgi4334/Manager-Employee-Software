import type { CreateSkillCategoryRequest, SkillCatalog } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createCategory = (body: CreateSkillCategoryRequest) =>
  apiRequest<SkillCatalog>('/skills/categories', { method: 'POST', body });

export function useCreateCategory() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: createCategory, onSuccess: refresh });
}
