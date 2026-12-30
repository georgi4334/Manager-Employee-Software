import type { OneOnOneDetail, UpdateOneOnOneRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const updateMeeting = (id: string, body: UpdateOneOnOneRequest) =>
  apiRequest<OneOnOneDetail>(`/one-on-ones/${id}`, { method: 'PATCH', body });

export function useUpdateMeeting(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: Parameters<typeof updateMeeting>[1]) => updateMeeting(id, body),
    onSuccess: refresh,
  });
}
