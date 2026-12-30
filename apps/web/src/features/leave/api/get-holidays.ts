import type { Holiday } from '@intime/contracts';
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { leaveKeys } from '@/api/leave/keys';
import { apiRequest } from '@/lib/api-client';

export const getHolidays = (year: number, country: string) => {
  const query = new URLSearchParams({ year: String(year) });
  if (country) query.set('country', country);
  return apiRequest<Holiday[]>(`/leave/holidays?${query}`);
};

export const getHolidaysQueryOptions = (year: number, country: string) =>
  queryOptions({
    queryKey: leaveKeys.holidays(year, country),
    queryFn: () => getHolidays(year, country),
    retry: false,
  });

export const useHolidays = (year: number, country: string) =>
  useQuery(getHolidaysQueryOptions(year, country));

export const getHolidayYearQueryOptions = (year: number, country: string | null) =>
  queryOptions({
    queryKey: leaveKeys.holidays(year, country ?? ''),
    queryFn: () => getHolidays(year, country ?? ''),
    placeholderData: keepPreviousData,
    retry: false,
  });

/** The holidays of a year for the settings page; the shown days stay while others load. No country = nothing asked. */
export const useHolidayYear = (year: number, country: string | null) =>
  useQuery({ ...getHolidayYearQueryOptions(year, country), enabled: country !== null });
