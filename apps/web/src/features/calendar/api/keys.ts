/** Everything under "calendar" is user data: signing out removes it (see clearSession). */
export const calendarKeys = {
  all: ['calendar'] as const,
  /** The connected calendars of the person; the address of a new one never comes here. */
  links: ['calendar', 'links'] as const,
  events: (from: string, to: string) => ['calendar', 'events', from, to] as const,
};
