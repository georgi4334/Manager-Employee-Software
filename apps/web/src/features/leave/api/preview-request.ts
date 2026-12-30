import type { LeavePreview, PreviewLeaveRequest } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';

export const previewRequest = (body: PreviewLeaveRequest) =>
  apiRequest<LeavePreview>('/leave/requests/preview', { method: 'POST', body });

export function usePreviewRequest() {
  return useMutation({ mutationFn: previewRequest });
}
