import type { TaskQuery } from '@intime/contracts';

export interface ListParams {
  projectId: string;
  mine: boolean;
  status: TaskQuery['status'];
  type: TaskQuery['type'];
  q: string;
  page: number;
  pageSize?: number;
}

/** Everything under "tasks" is user data: signing out removes it (see clearSession). */
export const taskKeys = {
  all: ['tasks'] as const,
  list: (params: ListParams) => ['tasks', 'list', params] as const,
};
