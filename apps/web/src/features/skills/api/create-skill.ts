import type { CreateSkillRequest, SkillCatalog } from '@intime/contracts';
import { apiRequest } from '@/lib/api-client';

export const createSkill = (body: CreateSkillRequest) =>
  apiRequest<SkillCatalog>('/skills', { method: 'POST', body });
