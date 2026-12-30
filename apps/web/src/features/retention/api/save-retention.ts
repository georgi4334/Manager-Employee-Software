import type { RetentionOverview, UpdateRetentionRequest } from '@intime/contracts';
import { apiRequest } from '@/lib/api-client';
import { useOverviewMutation } from './use-overview-mutation';

export const saveRetention = (body: UpdateRetentionRequest) =>
  apiRequest<RetentionOverview>('/privacy/retention', { method: 'PUT', body });

export const useSaveRetention = () => useOverviewMutation(saveRetention);
