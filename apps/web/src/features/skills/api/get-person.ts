import type { PersonSkills } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { skillKeys } from './keys';

export const getPerson = (employeeId: string) =>
  apiRequest<PersonSkills>(`/skills/employees/${employeeId}`);

export const getPersonQueryOptions = (employeeId: string) =>
  queryOptions({
    queryKey: skillKeys.person(employeeId),
    queryFn: () => getPerson(employeeId),
    retry: false,
  });

export const usePerson = (employeeId: string, enabled = true) =>
  useQuery({ ...getPersonQueryOptions(employeeId), enabled: enabled && employeeId !== '' });
