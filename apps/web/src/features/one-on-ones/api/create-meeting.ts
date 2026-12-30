import type { CreateOneOnOneRequest, OneOnOneDetail } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createMeeting = (body: CreateOneOnOneRequest) =>
  apiRequest<OneOnOneDetail>('/one-on-ones', { method: 'POST', body });

export function useCreateMeeting() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: createMeeting, onSuccess: refresh });
}
