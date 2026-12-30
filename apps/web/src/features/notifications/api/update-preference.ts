import type { NotificationPreference, UpdateNotificationPreference } from '@intime/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { notificationKeys } from './keys';

export const updatePreference = (body: UpdateNotificationPreference) =>
  apiRequest<NotificationPreference>('/notifications/preferences', { method: 'PUT', body });

export function useUpdatePreference() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: updatePreference,
    onSuccess: () => client.invalidateQueries({ queryKey: notificationKeys.preferences }),
  });
}
