import type { AttendanceStatus } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { attendanceKeys } from './keys';

export const getAttendanceStatus = () => apiRequest<AttendanceStatus>('/attendance/status');

export const getAttendanceStatusQueryOptions = () =>
  queryOptions({
    queryKey: attendanceKeys.status,
    queryFn: getAttendanceStatus,
    retry: false,
    refetchOnWindowFocus: true,
  });

/** Re-read when the page comes back to the front, so a day that went on elsewhere is current when looked at. */
export const useAttendanceStatus = (enabled = true) =>
  useQuery({ ...getAttendanceStatusQueryOptions(), enabled });
