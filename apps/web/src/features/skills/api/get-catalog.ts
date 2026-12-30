import type { SkillCatalog } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { skillKeys } from './keys';

export const getCatalog = () => apiRequest<SkillCatalog>('/skills/catalog');

export const getCatalogQueryOptions = () =>
  queryOptions({
    queryKey: skillKeys.catalog,
    queryFn: getCatalog,
    retry: false,
  });

export const useCatalog = () => useQuery(getCatalogQueryOptions());
