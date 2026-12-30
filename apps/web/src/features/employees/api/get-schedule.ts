import type { WorkSchedules } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { scheduleKeys } from './keys';

export const getSchedule = (employeeId: string) =>
  apiRequest<WorkSchedules>(`/employees/${employeeId}/schedule`);

export const getScheduleQueryOptions = (employeeId: string) =>
  queryOptions({
    queryKey: scheduleKeys.of(employeeId),
    queryFn: () => getSchedule(employeeId),
    retry: false,
  });

export const useSchedule = (employeeId: string, enabled: boolean) =>
  useQuery({ ...getScheduleQueryOptions(employeeId), enabled });
