import type { NotificationPreference } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { notificationKeys } from './keys';

export const getPreferences = () =>
  apiRequest<NotificationPreference[]>('/notifications/preferences');

export const getPreferencesQueryOptions = () =>
  queryOptions({ queryKey: notificationKeys.preferences, queryFn: getPreferences, retry: false });

export const usePreferences = () => useQuery(getPreferencesQueryOptions());
