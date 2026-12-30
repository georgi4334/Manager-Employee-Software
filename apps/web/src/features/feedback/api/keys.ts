import type { FeedbackQuery } from '@intime/contracts';

export interface ListParams {
  box: FeedbackQuery['box'];
  /** Received feedback of this person (shared with their manager); empty = yourself. */
  employeeId: string;
  page: number;
}

/** Everything under "feedback" is user data: signing out removes it (see clearSession). */
export const feedbackKeys = {
  all: ['feedback'] as const,
  list: (params: ListParams) => ['feedback', 'list', params] as const,
};
