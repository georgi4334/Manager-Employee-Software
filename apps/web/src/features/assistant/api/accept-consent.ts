import type { AiStatus } from '@intime/contracts';
import { apiRequest } from '@/lib/api-client';
import { useStatusMutation } from './use-status-mutation';

export const acceptConsent = (sharePeopleData: boolean) =>
  apiRequest<AiStatus>('/ai/consent', { method: 'PUT', body: { accept: true, sharePeopleData } });

export const useConsent = () => useStatusMutation(acceptConsent);
