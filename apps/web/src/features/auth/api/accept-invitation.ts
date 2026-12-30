import type { CurrentUser } from '@intime/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { startSession } from '@/lib/auth';
import type { MutationConfig } from '@/lib/react-query';

export const acceptInvitation = (body: { token: string; password: string }) =>
  apiRequest<CurrentUser>('/auth/invitations/accept', { method: 'POST', body, skipRefresh: true });

/** Sets the first password and signs the person in. */
export function useAcceptInvitation({
  onSuccess,
  ...config
}: MutationConfig<typeof acceptInvitation> = {}) {
  const client = useQueryClient();
  return useMutation({
    ...config,
    mutationFn: acceptInvitation,
    onSuccess: (user, ...rest) => {
      startSession(client, user);
      return onSuccess?.(user, ...rest);
    },
  });
}
