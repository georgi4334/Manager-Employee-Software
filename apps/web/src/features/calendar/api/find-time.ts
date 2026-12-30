import type { FindTimeRequest, FindTimeResponse } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';

export const findTime = (body: FindTimeRequest) =>
  apiRequest<FindTimeResponse>('/calendar/find-time', { method: 'POST', body });

export const useFindTime = () => useMutation({ mutationFn: findTime });
