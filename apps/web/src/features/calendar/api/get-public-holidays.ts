import {
  PUBLIC_HOLIDAY_LANGUAGES,
  type PublicHolidayLanguage,
  type PublicHolidayList,
} from '@intime/contracts';
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { calendarKeys } from './keys';

const HOLIDAY_STALE_MS = 60 * 60 * 1000;

/** The feed has names in these languages; anything else asks for English. */
export const holidayLanguage = (language: string): PublicHolidayLanguage =>
  PUBLIC_HOLIDAY_LANGUAGES.find((l) => l === language.slice(0, 2)) ?? 'en';

export const getPublicHolidays = (from: string, to: string, language: PublicHolidayLanguage) =>
  apiRequest<PublicHolidayList>(
    `/calendar/public-holidays?${new URLSearchParams({ from, to, language })}`,
  );

export const getPublicHolidaysQueryOptions = (from: string, to: string, language: string) =>
  queryOptions({
    queryKey: [
      ...calendarKeys.all,
      'public-holidays',
      from,
      to,
      holidayLanguage(language),
    ] as const,
    queryFn: () => getPublicHolidays(from, to, holidayLanguage(language)),
    placeholderData: keepPreviousData,
    staleTime: HOLIDAY_STALE_MS,
    retry: false,
  });

/** Public holidays of Bulgaria, Germany and England; a failure only hides the layer, never the page. */
export const usePublicHolidays = (from: string, to: string, language: string, enabled: boolean) =>
  useQuery({ ...getPublicHolidaysQueryOptions(from, to, language), enabled });
