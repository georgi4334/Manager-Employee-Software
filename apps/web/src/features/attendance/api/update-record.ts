import type { AttendanceRecord, UpdateRecordRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const updateRecord = (id: string, body: UpdateRecordRequest) =>
  apiRequest<AttendanceRecord>(`/attendance/records/${id}`, { method: 'PATCH', body });

export function useUpdateRecord(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: Parameters<typeof updateRecord>[1]) => updateRecord(id, body),
    onSuccess: refresh,
  });
}
