import type { InvitationInfo } from '@intime/contracts';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { authKeys } from '@/lib/auth';

/** A POST, so the one-time token never stands in an address. */
export const getInvitation = (token: string) =>
  apiRequest<InvitationInfo>('/auth/invitations/inspect', {
    method: 'POST',
    body: { token },
    skipRefresh: true,
  });

export const getInvitationQueryOptions = (token: string) =>
  queryOptions({
    queryKey: authKeys.invitation(token),
    queryFn: () => getInvitation(token),
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  });

export const useInvitation = (token: string, enabled: boolean) =>
  useQuery({ ...getInvitationQueryOptions(token), enabled });
