import type { AttendanceStatus } from '@intime/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { attendanceKeys } from './keys';
import { useRefresh } from './use-refresh';

export const setAutoCheckout = (enabled: boolean) =>
  apiRequest<AttendanceStatus>('/attendance/auto-checkout', { method: 'PUT', body: { enabled } });

/** Turns the auto check-out of today's open record on or off; the answer is the new status. */
export function useSetAutoCheckout() {
  const client = useQueryClient();
  const refresh = useRefresh();
  return useMutation({
    mutationFn: setAutoCheckout,
    onSuccess: (status) => {
      client.setQueryData(attendanceKeys.status, status);
      void refresh();
    },
  });
}
