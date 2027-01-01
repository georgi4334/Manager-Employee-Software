import type { OneOnOneQuery } from '@intime/contracts';

export interface ListParams {
  status: OneOnOneQuery['status'];
  page: number;
}

/** Everything under "one-on-ones" is user data: signing out removes it (see clearSession). */
export const meetingKeys = {
  all: ['one-on-ones'] as const,
  list: (params: ListParams) => ['one-on-ones', 'list', params] as const,
  detail: (id: string) => ['one-on-ones', 'detail', id] as const,
  people: ['one-on-ones', 'people'] as const,
  calendar: (from: string, to: string) => ['one-on-ones', 'calendar', from, to] as const,
};
