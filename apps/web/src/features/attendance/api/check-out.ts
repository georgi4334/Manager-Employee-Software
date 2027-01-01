import type { AttendanceRecord, CheckOutRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { isApiError } from '@/lib/api-error';
import { useRefresh } from './use-refresh';

export const checkOut = (body: CheckOutRequest) =>
  apiRequest<AttendanceRecord>('/attendance/check-out', { method: 'POST', body });

export function useCheckOut() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: checkOut,
    onSuccess: refresh,
    // Checked in or out somewhere else in the meantime: show what is true now.
    onError: (error) => (isApiError(error, 'CONFLICT') ? refresh() : undefined),
  });
}
