import { useMutation, useMutationState } from '@tanstack/react-query';
import { useState } from 'react';
import { apiRequest } from '@/lib/api-client';
import { isApiError } from '@/lib/api-error';
import { useOwnUnreadStore } from '../stores/own-unread.store';
import { notificationKeys } from './keys';
import { useRefresh } from './use-refresh';

export const markNotificationRead = (id: string) =>
  apiRequest(`/notifications/${id}/read`, { method: 'POST' });

export const markNotificationUnread = (id: string) =>
  apiRequest(`/notifications/${id}/unread`, { method: 'POST' });

interface SetRead {
  id: string;
  read: boolean;
}

export function useSetRead() {
  const refresh = useRefresh();
  const countOwn = useOwnUnreadStore((state) => state.add);
  const [error, setError] = useState<Error | null>(null);
  const { mutate } = useMutation({
    mutationKey: notificationKeys.setRead,
    // In the order of the clicks, one after the other: "read" and "unread" of one row must not overtake each other.
    scope: { id: notificationKeys.setRead.join('.') },
    mutationFn: async ({ id, read }: SetRead) => {
      if (read) return markNotificationRead(id);
      // Counted when it is sent, not when it is clicked, so it meets the count that includes it.
      countOwn(1);
      try {
        return await markNotificationUnread(id);
      } catch (failure) {
        countOwn(-1);
        throw failure;
      }
    },
    onMutate: () => setError(null),
    // Kept here: the mutation itself only remembers the last of several. One that is gone made room for a newer one about
    // the same thing (ADR 0053): the list shows that one instead.
    onError: (failure) => (isApiError(failure, 'NOT_FOUND') ? refresh() : setError(failure)),
    onSuccess: refresh,
  });
  return { mutate, error };
}

/** Every switch on its way, oldest first, from wherever it was clicked. */
export const useSwitching = () =>
  useMutationState({
    filters: { mutationKey: notificationKeys.setRead, status: 'pending' },
    select: (mutation) => mutation.state.variables as SetRead,
  });
