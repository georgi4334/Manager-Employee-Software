import type { UsualWeekRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefreshTeamWeek } from './use-refresh-team-week';

export const setUsualWeek = (body: UsualWeekRequest) =>
  apiRequest<void>('/team-week/usual', { method: 'PUT', body });

export function useSetUsualWeek() {
  const refresh = useRefreshTeamWeek();
  return useMutation({ mutationFn: setUsualWeek, onSuccess: refresh });
}
