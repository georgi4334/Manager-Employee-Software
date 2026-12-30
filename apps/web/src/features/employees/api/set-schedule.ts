import type { WorkScheduleRequest, WorkSchedules } from '@intime/contracts';
import { apiRequest } from '@/lib/api-client';
import { useScheduleMutation } from './use-schedule-mutation';

export const setSchedule = (employeeId: string, body: WorkScheduleRequest) =>
  apiRequest<WorkSchedules>(`/employees/${employeeId}/schedule`, { method: 'PUT', body });

export const useSetSchedule = (employeeId: string) =>
  useScheduleMutation(employeeId, (body: WorkScheduleRequest) => setSchedule(employeeId, body));
