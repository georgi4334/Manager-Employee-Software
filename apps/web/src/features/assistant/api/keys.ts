export type KeyScope = 'me' | 'workspace';

/** Everything under "ai" is user data: signing out removes it (see clearSession). */
export const aiKeys = {
  all: ['ai'] as const,
  status: ['ai', 'status'] as const,
  conversations: ['ai', 'conversations'] as const,
  conversation: (id: string) => ['ai', 'conversation', id] as const,
};
