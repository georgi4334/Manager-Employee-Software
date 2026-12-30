/** Everything under "org" is user data: signing out removes it (see clearSession). */
export const orgKeys = {
  all: ['org'] as const,
  chart: ['org', 'chart'] as const,
  departments: ['org', 'departments'] as const,
  teams: ['org', 'teams'] as const,
};
