import type { CalibrationRequest, ReviewDetail } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { useRefresh } from './use-refresh';

export const calibrate = (id: string, body: CalibrationRequest) =>
  apiRequest<ReviewDetail>(`/reviews/${id}/calibration`, { method: 'PUT', body });

export function useCalibrate(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (rating: number | null) => calibrate(id, { rating }),
    onSuccess: refresh,
  });
}
