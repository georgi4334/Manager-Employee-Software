import type { AttendanceRecord, CheckInRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const checkIn = (body: CheckInRequest) =>
  apiRequest<AttendanceRecord>('/attendance/check-in', { method: 'POST', body });

export function useCheckIn() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: checkIn, onSuccess: refresh });
}
