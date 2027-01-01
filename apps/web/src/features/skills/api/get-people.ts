import type { SkillPeople } from '@intime/contracts';
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { type PeopleParams, skillKeys } from './keys';

/** Full rows of two and of three cards. */
export const PAGE_SIZE = 24;

export const getPeople = (p: PeopleParams) => {
  const query = new URLSearchParams({ page: String(p.page), pageSize: String(PAGE_SIZE) });
  if (p.q.trim()) query.set('q', p.q.trim());
  if (p.categoryId) query.set('categoryId', p.categoryId);
  if (p.skillId) {
    query.set('skillId', p.skillId);
    if (p.minLevel) query.set('minLevel', p.minLevel);
  }
  return apiRequest<SkillPeople>(`/skills/people?${query}`);
};

export const getPeopleQueryOptions = (params: PeopleParams) =>
  queryOptions({
    queryKey: skillKeys.people(params),
    queryFn: () => getPeople(params),
    placeholderData: keepPreviousData,
    retry: false,
  });

export const usePeople = (params: PeopleParams, enabled = true) =>
  useQuery({ ...getPeopleQueryOptions(params), enabled });
