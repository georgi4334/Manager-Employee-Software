import type { OneOnOneDetail, OneOnOneMode, UpdateOneOnOneRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { isApiError } from '@/lib/api-error';
import { useRefresh } from './use-refresh';

interface Change {
  body: UpdateOneOnOneRequest;
  /** `following`: a new time or a cancellation for all later meetings of the series too. */
  mode?: OneOnOneMode;
}

export const updateMeeting = (id: string, { body, mode = 'this' }: Change) =>
  apiRequest<OneOnOneDetail>(`/one-on-ones/${id}${mode === 'this' ? '' : `?mode=${mode}`}`, {
    method: 'PATCH',
    body,
  });

export function useUpdateMeeting(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (change: Change) => updateMeeting(id, change),
    onSuccess: refresh,
    // The other person was faster: show what the series looks like now.
    onError: (error, { mode }) => {
      if (mode === 'following' && isApiError(error, 'CONFLICT')) void refresh();
    },
  });
}
