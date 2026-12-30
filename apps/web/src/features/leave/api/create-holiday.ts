import type { CreateHolidayRequest, Holiday } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createHoliday = (body: CreateHolidayRequest) =>
  apiRequest<Holiday>('/leave/holidays', { method: 'POST', body });

export function useCreateHoliday() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: createHoliday, onSuccess: refresh });
}
