import type { ReviewBox } from '@intime/contracts';

export interface ListParams {
  box: ReviewBox;
  cycleId: string;
  page: number;
}

/** Everything under "reviews" is user data: signing out removes it (see clearSession). */
export const reviewKeys = {
  all: ['reviews'] as const,
  cycles: ['reviews', 'cycles'] as const,
  list: (params: ListParams) => ['reviews', 'list', params] as const,
  detail: (id: string) => ['reviews', 'detail', id] as const,
};
