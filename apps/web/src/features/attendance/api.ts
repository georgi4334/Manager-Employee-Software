import type {
  AttendanceDayPage,
  AttendanceRecord,
  AttendanceStatus,
  CheckInRequest,
  CheckOutRequest,
  CreateRecordRequest,
  AttendanceSort,
  Presence,
  PresencePage,
  PresenceSort,
  UpdateRecordRequest,
} from '@intime/contracts';
import { apiRequest } from '@/shared/api/client';

/** Everything under "attendance" is user data: signing out removes it (see clearSession). */
export const attendanceKeys = {
  all: ['attendance'] as const,
  status: ['attendance', 'status'] as const,
  presence: ['attendance', 'presence'] as const,
  presencePage: (sort: PresenceSort, take: number) =>
    ['attendance', 'presence-page', sort, take] as const,
  days: (params: DayParams) => ['attendance', 'days', params] as const,
};

/** A period of days; the page (`skip`) is added per request. */
export interface DayParams {
  employeeId?: string;
  from: string;
  to: string;
  sort: AttendanceSort;
  take: number;
}

export const fetchDays = (params: DayParams, skip: number) => {
  const query = new URLSearchParams({
    from: params.from,
    to: params.to,
    sort: params.sort,
    skip: String(skip),
    take: String(params.take),
  });
  if (params.employeeId) query.set('employeeId', params.employeeId);
  return apiRequest<AttendanceDayPage>(`/attendance/days?${query}`);
};

export const fetchStatus = () => apiRequest<AttendanceStatus>('/attendance/status');
export const fetchPresence = () => apiRequest<Presence>('/attendance/today');
export const fetchPresencePage = (sort: PresenceSort, take: number, skip: number) =>
  apiRequest<PresencePage>(
    `/attendance/today/people?${new URLSearchParams({ sort, skip: String(skip), take: String(take) })}`,
  );
export const checkIn = (body: CheckInRequest) =>
  apiRequest<AttendanceRecord>('/attendance/check-in', { method: 'POST', body });
export const checkOut = (body: CheckOutRequest) =>
  apiRequest<AttendanceRecord>('/attendance/check-out', { method: 'POST', body });
export const setAutoCheckout = (enabled: boolean) =>
  apiRequest<AttendanceStatus>('/attendance/auto-checkout', { method: 'PUT', body: { enabled } });
export const createRecord = (body: CreateRecordRequest) =>
  apiRequest<AttendanceRecord>('/attendance/records', { method: 'POST', body });
export const updateRecord = (id: string, body: UpdateRecordRequest) =>
  apiRequest<AttendanceRecord>(`/attendance/records/${id}`, { method: 'PATCH', body });
export const deleteRecord = (id: string) =>
  apiRequest(`/attendance/records/${id}`, { method: 'DELETE' });
