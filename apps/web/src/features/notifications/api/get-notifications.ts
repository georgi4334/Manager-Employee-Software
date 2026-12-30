import type { NotificationList } from '@intime/contracts';
import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { notificationKeys, type NotificationFilter } from './keys';

export const PAGE_SIZE = 20;

export const getNotifications = (filter: NotificationFilter, before?: string) =>
  apiRequest<NotificationList>(
    `/notifications?limit=${PAGE_SIZE}${filter === 'unread' ? '&unreadOnly=true' : ''}${before ? `&before=${before}` : ''}`,
  );

export const getNotificationsQueryOptions = (filter: NotificationFilter) =>
  infiniteQueryOptions({
    queryKey: notificationKeys.list(filter),
    queryFn: ({ pageParam }) => getNotifications(filter, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    retry: false,
  });

export const useNotifications = (filter: NotificationFilter = 'all') =>
  useInfiniteQuery(getNotificationsQueryOptions(filter));
