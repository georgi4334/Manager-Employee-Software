import type { CurrentUser, LoginRequest } from '@intime/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { startSession } from '@/lib/auth';
import type { MutationConfig } from '@/lib/react-query';

export const login = (body: LoginRequest) =>
  apiRequest<CurrentUser>('/auth/login', { method: 'POST', body, skipRefresh: true });

/** Signs in: PublicOnly sees the user appear and moves on to the page the user came from. */
export function useLogin({ onSuccess, ...config }: MutationConfig<typeof login> = {}) {
  const client = useQueryClient();
  return useMutation({
    ...config,
    mutationFn: login,
    onSuccess: (user, ...rest) => {
      startSession(client, user);
      return onSuccess?.(user, ...rest);
    },
  });
}
