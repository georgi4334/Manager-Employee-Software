/** Everything under "retention" is user data: signing out removes it (see clearSession). */
export const retentionKeys = {
  all: ['retention'] as const,
  overview: ['retention', 'overview'] as const,
};
