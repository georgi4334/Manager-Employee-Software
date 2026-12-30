import type { Report } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { reportKeys, type ReportParams } from './keys';
import { periodQuery } from './period-query';

export const getReport = (p: ReportParams) => {
  const query = periodQuery(p);
  query.set('groupBy', p.groupBy);
  return apiRequest<Report>(`/time/reports?${query}`);
};

export const getReportQueryOptions = (params: ReportParams) =>
  queryOptions({
    queryKey: reportKeys.report(params),
    queryFn: () => getReport(params),
    retry: false,
  });

export const useReport = (params: ReportParams, enabled: boolean) =>
  useQuery({ ...getReportQueryOptions(params), enabled });
