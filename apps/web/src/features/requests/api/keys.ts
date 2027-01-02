import type { RequestBox } from '@intime/contracts';

export interface ListParams {
  box: RequestBox;
  page: number;
}

/** Everything under "requests" is user data: signing out removes it (see clearSession). */
export const requestKeys = {
  all: ['requests'] as const,
  list: (params: ListParams) => ['requests', 'list', params] as const,
  options: ['requests', 'options'] as const,
  kinds: ['requests', 'kinds'] as const,
};
