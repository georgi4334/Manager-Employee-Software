import type { Compensation } from '@intime/contracts';
import { apiRequest } from '@/lib/api-client';
import { useCompensationMutation } from './use-compensation-mutation';

export const removeCompensation = (employeeId: string, rowId: string) =>
  apiRequest<Compensation>(`/employees/${employeeId}/compensation/${rowId}`, { method: 'DELETE' });

export const useRemoveCompensation = (employeeId: string) =>
  useCompensationMutation(employeeId, (rowId: string) => removeCompensation(employeeId, rowId));
