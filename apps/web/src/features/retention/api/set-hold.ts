import type { RetentionOverview } from '@intime/contracts';
import { apiRequest } from '@/lib/api-client';
import { useOverviewMutation } from './use-overview-mutation';

export const setHold = (employeeId: string, held: boolean) =>
  apiRequest<RetentionOverview>(`/privacy/retention/holds/${employeeId}`, {
    method: 'PUT',
    body: { held },
  });

export const useSetHold = () =>
  useOverviewMutation(({ employeeId, held }: { employeeId: string; held: boolean }) =>
    setHold(employeeId, held),
  );
