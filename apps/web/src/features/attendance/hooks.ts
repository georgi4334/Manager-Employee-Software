import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  attendanceKeys,
  checkIn,
  checkOut,
  createRecord,
  deleteRecord,
  fetchDays,
  fetchPresence,
  fetchPresencePage,
  fetchStatus,
  setAutoCheckout,
  updateRecord,
  type DayParams,
} from './api';
import type { PresenceSort } from '@intime/contracts';

/** Days of a period, `take` at a time: the next page starts where the loaded days end. */
export const useAttendanceDays = (params: DayParams, enabled = true) =>
  useInfiniteQuery({
    queryKey: attendanceKeys.days(params),
    queryFn: ({ pageParam }) => fetchDays(params, pageParam),
    initialPageParam: 0,
    // a new sort or period keeps the current days on screen until the new first page arrives
    placeholderData: keepPreviousData,
    getNextPageParam: (last) => {
      const next = last.skip + last.items.length;
      return last.items.length > 0 && next < last.total ? next : undefined;
    },
    enabled,
    retry: false,
  });

/** Who is in today, `take` cards at a time, sorted on the server; the next page starts where the loaded cards end. */
export const usePresencePage = (sort: PresenceSort, take: number) =>
  useInfiniteQuery({
    queryKey: attendanceKeys.presencePage(sort, take),
    queryFn: ({ pageParam }) => fetchPresencePage(sort, take, pageParam),
    initialPageParam: 0,
    placeholderData: keepPreviousData,
    getNextPageParam: (last) => {
      const next = last.skip + last.items.length;
      return last.items.length > 0 && next < last.total ? next : undefined;
    },
    retry: false,
  });

/** Re-read when the page comes back to the front, so a day that went on elsewhere is current when looked at. */
export const useAttendanceStatus = (enabled = true) =>
  useQuery({
    queryKey: attendanceKeys.status,
    queryFn: fetchStatus,
    enabled,
    retry: false,
    refetchOnWindowFocus: true,
  });

export const usePresence = (enabled = true) =>
  useQuery({ queryKey: attendanceKeys.presence, queryFn: fetchPresence, enabled, retry: false });

/** A change moves today's status, the team view and every list, so everything under "attendance" is refreshed. */
function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: attendanceKeys.all });
}

export function useCheckIn() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: checkIn, onSuccess: refresh });
}

export function useCheckOut() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: checkOut, onSuccess: refresh });
}

/** Turns the auto check-out of today's open record on or off; the answer is the new status. */
export function useSetAutoCheckout() {
  const client = useQueryClient();
  const refresh = useRefresh();
  return useMutation({
    mutationFn: setAutoCheckout,
    onSuccess: (status) => {
      client.setQueryData(attendanceKeys.status, status);
      void refresh();
    },
  });
}

export function useCreateRecord() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: createRecord, onSuccess: refresh });
}

export function useUpdateRecord(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: Parameters<typeof updateRecord>[1]) => updateRecord(id, body),
    onSuccess: refresh,
  });
}

export function useDeleteRecord() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: deleteRecord, onSuccess: refresh });
}
