import type { LeaveRequest } from '@intime/contracts';

export interface RequestParams {
  employeeId?: string;
  status?: LeaveRequest['status'];
  from?: string;
  to?: string;
  approvable?: boolean;
  /** Leave out rejected and cancelled requests. */
  absences?: boolean;
  page: number;
  pageSize: number;
}

/** Everything under "leave" is user data: signing out removes it (see clearSession). */
export const leaveKeys = {
  all: ['leave'] as const,
  types: ['leave', 'types'] as const,
  settings: ['leave', 'settings'] as const,
  balances: (employeeId: string | undefined, year: number) =>
    ['leave', 'balances', employeeId ?? 'me', year] as const,
  conflicts: (requestId: string) => ['leave', 'conflicts', requestId] as const,
  requests: (params: RequestParams) => ['leave', 'requests', params] as const,
  absences: (from: string, to: string) => ['leave', 'absences', from, to] as const,
  holidays: (year: number, country: string) => ['leave', 'holidays', year, country] as const,
};
