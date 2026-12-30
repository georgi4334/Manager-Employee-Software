import type { CurrentUser } from '@intime/contracts';
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { apiRequest } from './api-client';
import { isApiError } from './api-error';

/** Who is signed in. Every feature needs it, so it is shared code; signing in is the `auth` feature. */
export const authKeys = {
  me: ['auth', 'me'] as const,
  providers: ['auth', 'providers'] as const,
  invitation: (token: string) => ['auth', 'invitation', token] as const,
};

/** The signed-in user, or null when nobody is signed in. Other failures (network, 5xx) are thrown. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  try {
    return await apiRequest<CurrentUser>('/auth/me');
  } catch (error) {
    if (isApiError(error, 'UNAUTHENTICATED')) return null;
    throw error;
  }
}

export const getCurrentUserQueryOptions = () =>
  queryOptions({
    queryKey: authKeys.me,
    queryFn: getCurrentUser,
    staleTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: true,
  });

export const useCurrentUser = () => useQuery(getCurrentUserQueryOptions());

export function startSession(client: QueryClient, user: CurrentUser): void {
  client.setQueryData(authKeys.me, user);
}

/**
 * Forgets who is signed in and drops every cached server response about that user, so nothing from the
 * previous user (possibly on a shared computer) can show up for the next one. Queries under the "auth"
 * key (sign-in methods, invitation checks) are not user data and stay: the login page is showing them.
 */
export function clearSession(client: QueryClient): void {
  client.removeQueries({ predicate: (query) => query.queryKey[0] !== 'auth' });
  client.setQueryData(authKeys.me, null);
}

export const logout = () => apiRequest('/auth/logout', { method: 'POST', skipRefresh: true });

export function useSignOut() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: logout,
    // The server forgets the session when it can; locally we always sign out, even if offline.
    onSettled: () => clearSession(client),
  });
}
