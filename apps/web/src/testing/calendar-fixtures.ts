import type { CalendarEvent, Holiday, LeaveRequest, PublicHoliday, Team } from '@intime/contracts';
import { screen, within } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { ME, own, uuid } from './person-fixtures';
import { API, errorResponse, server, signedInHandlers, userWithRole } from './server';

/** Events, leave and teams for the calendar tests, and the server that answers with them. */
export const TEAM_A = uuid(70);
export const TEAM_B = uuid(71);
export const MARCH = '/calendar?view=month&date=2030-03-10';
export const AGENDA = '/calendar?view=agenda&date=2030-03-04';

export const event = (n: number, o: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: uuid(100 + n),
  scope: 'personal',
  team: null,
  owner: { id: ME, firstName: 'Maria', lastName: 'Ivanova' },
  title: `Event ${n}`,
  description: null,
  location: null,
  allDay: false,
  startDate: '2030-03-10',
  endDate: '2030-03-10',
  startTime: '09:00',
  endTime: '10:00',
  canEdit: true,
  recurrence: null,
  occurrenceDate: o.startDate ?? '2030-03-10',
  isOrganizer: true,
  attendees: [],
  myResponse: null,
  reminderMinutes: null,
  ...o,
});

export const leaveRequest = (n: number, o: Partial<LeaveRequest> = {}): LeaveRequest => ({
  id: uuid(200 + n),
  employee: { id: uuid(60 + n), firstName: 'Dan', lastName: 'Dimitrov' },
  leaveType: { id: uuid(1), key: 'annual', name: null, color: 'success', isSick: false },
  masked: false,
  startDate: '2030-03-11',
  endDate: '2030-03-12',
  halfDayStart: false,
  halfDayEnd: false,
  days: 2,
  status: 'approved',
  reason: null,
  decisionComment: null,
  decidedAt: null,
  createdAt: '2030-01-01T08:00:00.000Z',
  canApprove: false,
  canCancel: false,
  ...o,
});

export const team = (id: string, name: string, lead: string | null, members: string[]): Team => ({
  id,
  name,
  department: { id: uuid(80), name: 'Eng' },
  lead: lead ? { id: lead, firstName: 'L', lastName: 'Lead' } : null,
  members: members.map((m) => ({ id: m, firstName: 'M', lastName: 'Member' })),
});

export const feedDay = (
  date: string,
  country: PublicHoliday['country'],
  name: string,
  over: Partial<PublicHoliday> = {},
): PublicHoliday => ({
  date,
  endDate: date,
  country,
  name,
  key: null,
  source: 'openholidays',
  ...over,
});

export interface Served {
  events?: CalendarEvent[];
  leave?: LeaveRequest[];
  holidays?: Holiday[];
  publicHolidays?: PublicHoliday[];
  /** Makes the holiday feed answer with a server error. */
  feedDown?: boolean;
  teams?: Team[];
}

export function serve(o: Served = {}) {
  const calls = { events: [] as URL[], leave: [] as URL[], feed: [] as URL[] };
  server.use(
    http.get(`${API}/employees/me`, () => HttpResponse.json(own())),
    http.get(`${API}/org/teams`, () => HttpResponse.json(o.teams ?? [])),
    http.get(`${API}/calendar/events`, ({ request: r }) => {
      calls.events.push(new URL(r.url));
      return HttpResponse.json({ items: o.events ?? [] });
    }),
    http.get(`${API}/leave/requests`, ({ request: r }) => {
      calls.leave.push(new URL(r.url));
      const items = o.leave ?? [];
      return HttpResponse.json({ items, total: items.length, page: 1, pageSize: 100 });
    }),
    http.get(`${API}/leave/holidays`, () => HttpResponse.json(o.holidays ?? [])),
    http.get(`${API}/calendar/public-holidays`, ({ request: r }) => {
      calls.feed.push(new URL(r.url));
      if (o.feedDown) return errorResponse('INTERNAL', 500);
      return HttpResponse.json({ items: o.publicHolidays ?? [] });
    }),
  );
  return calls;
}
export const signInAs = (role: 'employee' | 'manager' | 'hr') =>
  server.use(...signedInHandlers(userWithRole(role)));

/** Opens the dialog of a card in the list (the first one, or the one with that title). */
export async function openCard(
  user: ReturnType<typeof userEvent.setup>,
  title?: string | RegExp,
  index = 0,
) {
  const main = within(await screen.findByRole('main'));
  const all = await main.findAllByRole('button', title ? { name: title } : {});
  const cards = all.filter((b) => b.getAttribute('aria-haspopup') === 'dialog' && b.closest('li'));
  await user.click(cards[index]!);
  return within(await screen.findByRole('dialog'));
}

/** The fields start filled in, so the old time goes first. */
export const setTime = async (
  user: ReturnType<typeof userEvent.setup>,
  field: HTMLElement,
  time: string,
) => {
  await user.clear(field);
  await user.type(field, time);
};

/** Opens the menu with the layers and countries. */
export const openFilter = async (user: ReturnType<typeof userEvent.setup>) =>
  user.click(await screen.findByRole('button', { name: /^Filter/ }));

/** Pretends the screen is wide (the month shows titles, the week a time grid). */
export function wideScreen() {
  const previous = window.matchMedia;
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: query.includes('min-width'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  });
  return () => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: previous,
    });
  };
}
