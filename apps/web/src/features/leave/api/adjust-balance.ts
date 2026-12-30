import type { AdjustBalanceRequest, LeaveBalance } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const adjustBalance = (body: AdjustBalanceRequest) =>
  apiRequest<LeaveBalance>('/leave/balances/adjustments', { method: 'POST', body });

export function useAdjustBalance() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: adjustBalance, onSuccess: refresh });
}
