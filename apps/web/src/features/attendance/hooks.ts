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
  fetchStatus,
  updateRecord,
  type DayParams,
} from './api';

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
