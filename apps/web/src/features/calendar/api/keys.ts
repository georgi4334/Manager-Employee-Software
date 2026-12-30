/** Everything under "calendar" is user data: signing out removes it (see clearSession). */
export const calendarKeys = {
  all: ['calendar'] as const,
  events: (from: string, to: string) => ['calendar', 'events', from, to] as const,
};
