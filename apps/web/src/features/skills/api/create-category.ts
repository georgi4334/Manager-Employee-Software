import type { CreateSkillCategoryRequest, SkillCatalog } from '@intime/contracts';
import { apiRequest } from '@/lib/api-client';

/** Answers with the whole catalog. */
export const createCategory = (body: CreateSkillCategoryRequest) =>
  apiRequest<SkillCatalog>('/skills/categories', { method: 'POST', body });
