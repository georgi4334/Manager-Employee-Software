import type { AttendanceSort, PresenceSort } from '@intime/contracts';

/** A period of days; the page (`skip`) is added per request. */
export interface DayParams {
  employeeId?: string;
  from: string;
  to: string;
  sort: AttendanceSort;
  take: number;
}

/** Everything under "attendance" is user data: signing out removes it (see clearSession). */
export const attendanceKeys = {
  all: ['attendance'] as const,
  status: ['attendance', 'status'] as const,
  presence: ['attendance', 'presence'] as const,
  presencePage: (sort: PresenceSort, take: number) =>
    ['attendance', 'presence-page', sort, take] as const,
  days: (params: DayParams) => ['attendance', 'days', params] as const,
  teamWeeks: ['attendance', 'team-week'] as const,
  teamWeek: (from: string) => ['attendance', 'team-week', from] as const,
};
