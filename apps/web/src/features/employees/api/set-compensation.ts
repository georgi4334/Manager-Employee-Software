import type { Compensation, CompensationRequest } from '@intime/contracts';
import { apiRequest } from '@/lib/api-client';
import { useCompensationMutation } from './use-compensation-mutation';

export const setCompensation = (employeeId: string, body: CompensationRequest) =>
  apiRequest<Compensation>(`/employees/${employeeId}/compensation`, { method: 'PUT', body });

export const useSetCompensation = (employeeId: string) =>
  useCompensationMutation(employeeId, (body: CompensationRequest) =>
    setCompensation(employeeId, body),
  );
