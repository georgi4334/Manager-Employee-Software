import type { Task } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { taskKeys } from '@/api/tasks/keys';
import { apiRequest } from '@/lib/api-client';

/** An open task looks for news this often, and when the person comes back to the tab. */
export const OPEN_TASK_POLL_MS = 60_000;

export const getTask = (id: string) => apiRequest<Task>(`/tasks/${encodeURIComponent(id)}`);

export const getTaskQueryOptions = (id: string) =>
  queryOptions({
    queryKey: taskKeys.detail(id),
    queryFn: () => getTask(id),
    staleTime: 0, // opened from a notification, it must show what that is about
    refetchInterval: OPEN_TASK_POLL_MS,
    refetchOnWindowFocus: true,
    retry: false,
  });

/** `known` is what the list already says about the task: shown until the answer is there. */
export const useTask = (id: string, options: { enabled: boolean; known?: Task }) =>
  useQuery({
    ...getTaskQueryOptions(id),
    enabled: options.enabled,
    placeholderData: options.known,
  });
