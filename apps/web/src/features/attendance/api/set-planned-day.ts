import type { PlannedDayRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefreshTeamWeek } from './use-refresh-team-week';

export const setPlannedDay = ({ date, place }: PlannedDayRequest & { date: string }) =>
  apiRequest<void>(`/team-week/days/${date}`, { method: 'PUT', body: { place } });

export function useSetPlannedDay() {
  const refresh = useRefreshTeamWeek();
  return useMutation({ mutationFn: setPlannedDay, onSuccess: refresh });
}
