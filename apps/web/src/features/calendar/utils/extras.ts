import type { CalendarEvent } from '@intime/contracts';

/** What most events do without; each opens with its button. */
export type EventExtra = 'repeat' | 'reminder' | 'location' | 'description';

/** The optional fields an event uses already. */
export const usedExtras = (event?: CalendarEvent): EventExtra[] => [
  ...(event?.recurrence ? (['repeat'] as const) : []),
  ...(event?.reminderMinutes ? (['reminder'] as const) : []),
  ...(event?.location ? (['location'] as const) : []),
  ...(event?.description ? (['description'] as const) : []),
];
