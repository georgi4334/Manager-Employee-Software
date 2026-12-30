import type { AuditPage } from '@intime/contracts';
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { type AuditFilters, auditKeys } from './keys';

export function getAuditLog(filters: AuditFilters): Promise<AuditPage> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  return apiRequest<AuditPage>(`/audit-log?${params}`);
}

export const getAuditLogQueryOptions = (filters: AuditFilters) =>
  queryOptions({
    queryKey: auditKeys.list(filters),
    queryFn: () => getAuditLog(filters),
    retry: false,
    placeholderData: keepPreviousData,
  });

export const useAuditLog = (filters: AuditFilters, enabled: boolean) =>
  useQuery({ ...getAuditLogQueryOptions(filters), enabled });
