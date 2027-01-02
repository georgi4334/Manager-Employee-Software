import type { TaskPeople } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { taskKeys } from '@/api/tasks/keys';
import { apiRequest } from '@/lib/api-client';

export const getTaskPeople = (taskId: string) => apiRequest<TaskPeople>(`/tasks/${taskId}/people`);

export const getTaskPeopleQueryOptions = (taskId: string) =>
  queryOptions({
    queryKey: taskKeys.people(taskId),
    queryFn: () => getTaskPeople(taskId),
    retry: false,
  });

/** Who can be mentioned on the task; asked for once somebody writes. */
export const useTaskPeople = (taskId: string, enabled: boolean) =>
  useQuery({ ...getTaskPeopleQueryOptions(taskId), enabled });
