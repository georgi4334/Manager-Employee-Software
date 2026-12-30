import type { TimesheetList, TimesheetQuery } from '@intime/contracts';
import {
  infiniteQueryOptions,
  queryOptions,
  useInfiniteQuery,
  useQuery,
} from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { timeKeys } from './keys';

export const SHEET_PAGE_SIZE = 10;

export const getTimesheets = (status: TimesheetQuery['status'], page = 1, pageSize = 50) =>
  apiRequest<TimesheetList>(
    `/time/timesheets?${new URLSearchParams({ status, page: String(page), pageSize: String(pageSize) })}`,
  );

export const getTimesheetsQueryOptions = (status: TimesheetQuery['status']) =>
  queryOptions({
    queryKey: timeKeys.sheets(status),
    queryFn: () => getTimesheets(status),
    retry: false,
  });

export const useTimesheets = (status: TimesheetQuery['status'], enabled = true) =>
  useQuery({ ...getTimesheetsQueryOptions(status), enabled });

export const getSheetPagesQueryOptions = (status: TimesheetQuery['status']) =>
  infiniteQueryOptions({
    queryKey: timeKeys.sheetPages(status),
    queryFn: ({ pageParam }) => getTimesheets(status, pageParam, SHEET_PAGE_SIZE),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    retry: false,
  });

/** The approvals list, ten weeks at a time. */
export const useSheetPages = (status: TimesheetQuery['status']) =>
  useInfiniteQuery(getSheetPagesQueryOptions(status));
