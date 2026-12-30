/** Everything under "roles" is workspace data: signing out removes it (see clearSession). */
export const roleKeys = {
  all: ['roles'] as const,
  list: ['roles', 'list'] as const,
  one: (id: string) => ['roles', 'one', id] as const,
};
