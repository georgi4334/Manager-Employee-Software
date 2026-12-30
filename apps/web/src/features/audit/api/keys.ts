export interface AuditFilters {
  area?: string;
  from?: string;
  to?: string;
  entityId?: string;
  actorUserId?: string;
  page: number;
}

/** Everything under "audit" is user data: signing out removes it (see clearSession). */
export const auditKeys = {
  all: ['audit'] as const,
  list: (filters: AuditFilters) => ['audit', 'list', filters] as const,
};
