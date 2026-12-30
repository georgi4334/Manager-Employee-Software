import type { ProjectQuery } from '@intime/contracts';

export interface ListParams {
  q: string;
  status: ProjectQuery['status'];
  clientId: string;
  page: number;
}

/** Everything under "projects" is user data: signing out removes it (see clearSession). */
export const projectKeys = {
  all: ['projects'] as const,
  list: (params: ListParams) => ['projects', 'list', params] as const,
  detail: (id: string) => ['projects', 'detail', id] as const,
  clients: ['projects', 'clients'] as const,
};
