import type { OneOnOnePeople } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { meetingKeys } from './keys';

export const getMeetingPeople = () => apiRequest<OneOnOnePeople>('/one-on-ones/people');

export const getMeetingPeopleQueryOptions = () =>
  queryOptions({
    queryKey: meetingKeys.people,
    queryFn: getMeetingPeople,
    retry: false,
  });

export const useMeetingPeople = (enabled = true) =>
  useQuery({ ...getMeetingPeopleQueryOptions(), enabled });
