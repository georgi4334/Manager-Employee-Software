/** Everything under "analytics" is user data: signing out removes it (see clearSession). */
export const analyticsKeys = {
  all: ['analytics'] as const,
  overview: (from: string, to: string) => ['analytics', 'overview', from, to] as const,
};
