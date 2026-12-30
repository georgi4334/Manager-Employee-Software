import type { AttendanceRecord, CreateRecordRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const createRecord = (body: CreateRecordRequest) =>
  apiRequest<AttendanceRecord>('/attendance/records', { method: 'POST', body });

export function useCreateRecord() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: createRecord, onSuccess: refresh });
}
