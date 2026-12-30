import type { GoalQuery } from '@intime/contracts';

export interface ListParams {
  scope: GoalQuery['scope'];
  status: GoalQuery['status'];
  q: string;
  page: number;
  pageSize?: number;
}

/** Everything under "goals" is user data: signing out removes it (see clearSession). */
export const goalKeys = {
  all: ['goals'] as const,
  list: (params: ListParams) => ['goals', 'list', params] as const,
  detail: (id: string) => ['goals', 'detail', id] as const,
  teams: ['goals', 'teams'] as const,
};
