import type { ReportGroup, TimesheetQuery } from '@intime/contracts';

export interface ReportParams {
  from: string;
  to: string;
  groupBy: ReportGroup;
  projectId: string;
}

/** Everything under "time" is user data: signing out removes it (see clearSession). */
export const timeKeys = {
  all: ['time'] as const,
  timer: ['time', 'timer'] as const,
  week: (weekStart: string) => ['time', 'week', weekStart] as const,
  sheets: (status: TimesheetQuery['status']) => ['time', 'sheets', status] as const,
  sheetPages: (status: TimesheetQuery['status']) => ['time', 'sheet-pages', status] as const,
  compare: (weekStart: string, employeeId: string) =>
    ['time', 'compare', weekStart, employeeId] as const,
  sheet: (id: string) => ['time', 'sheet', id] as const,
};

export const reportKeys = {
  report: (p: ReportParams) => ['time', 'report', p] as const,
};
