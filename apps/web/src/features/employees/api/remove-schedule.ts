import type { WorkSchedules } from '@intime/contracts';
import { apiRequest } from '@/lib/api-client';
import { useScheduleMutation } from './use-schedule-mutation';

export const removeSchedule = (employeeId: string, scheduleId: string) =>
  apiRequest<WorkSchedules>(`/employees/${employeeId}/schedule/${scheduleId}`, {
    method: 'DELETE',
  });

export const useRemoveSchedule = (employeeId: string) =>
  useScheduleMutation(employeeId, (scheduleId: string) => removeSchedule(employeeId, scheduleId));
