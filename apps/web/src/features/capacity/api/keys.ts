export interface CapacityParams {
  from: string;
  to: string;
  projectId: string;
  q: string;
  page: number;
}

/** Everything under "capacity" is user data: signing out removes it (see clearSession). */
export const capacityKeys = {
  all: ['capacity'] as const,
  list: (p: CapacityParams) => ['capacity', 'list', p] as const,
};
