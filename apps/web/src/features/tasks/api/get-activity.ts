import type { TaskActivityList } from '@intime/contracts';
import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query';
import { taskKeys } from '@/api/tasks/keys';
import { apiRequest } from '@/lib/api-client';
import { OPEN_TASK_POLL_MS } from './get-task';

export const getActivity = (taskId: string, before: string | null) =>
  apiRequest<TaskActivityList>(
    `/tasks/${taskId}/activity${before ? `?${new URLSearchParams({ before })}` : ''}`,
  );

/** Newest first, in pages: the next page has the entries before the last one. */
export const getActivityQueryOptions = (taskId: string) =>
  infiniteQueryOptions({
    queryKey: taskKeys.activity(taskId),
    queryFn: ({ pageParam }) => getActivity(taskId, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    staleTime: 0, // opened from a notification, it must show what that is about
    refetchInterval: OPEN_TASK_POLL_MS,
    refetchOnWindowFocus: true,
    retry: false,
  });

export const useActivity = (taskId: string) => useInfiniteQuery(getActivityQueryOptions(taskId));
