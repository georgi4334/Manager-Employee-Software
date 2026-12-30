export interface ListParams {
  q: string;
  status: 'active' | 'inactive' | 'all';
  page: number;
}

/** Everything under "employees" is user data: signing out removes it (see clearSession). */
export const employeeKeys = {
  all: ['employees'] as const,
  list: (params: ListParams) => ['employees', 'list', params] as const,
  detail: (id: string) => ['employees', 'detail', id] as const,
  me: ['employees', 'me'] as const,
};
