import type {
  CalendarEvent,
  Employee,
  Holiday,
  LeaveRequest,
  PublicHoliday,
  Team,
} from '@intime/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { initTestI18n } from '@/testing/i18n';
import {
  API,
  errorResponse,
  server,
  signedInHandlers,
  userWithPermissions,
  userWithRole,
} from '@/testing/server';
import { expectDialogLocked, holdRequest, renderApp } from '@/testing/utils';

const uuid = (n: number) => `0192f5a0-0000-7000-8000-${String(n).padStart(12, '0')}`;
const ME = uuid(50);
const TEAM_A = uuid(70);
const TEAM_B = uuid(71);
const MARCH = '/calendar?view=month&date=2030-03-10';
const AGENDA = '/calendar?view=agenda&date=2030-03-04';

const own = (): Employee => ({
  id: ME,
  firstName: 'Maria',
  lastName: 'Ivanova',
  jobTitle: null,
  location: null,
  email: 'maria@acme.eu',
  status: 'active',
  department: null,
  manager: null,
  teams: [],
  isSelf: true,
  profile: null,
});

const event = (n: number, o: Partial<CalendarEvent> = {}): CalendarEvent => ({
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

const leaveRequest = (n: number, o: Partial<LeaveRequest> = {}): LeaveRequest => ({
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

const team = (id: string, name: string, lead: string | null, members: string[]): Team => ({
  id,
  name,
  department: { id: uuid(80), name: 'Eng' },
  lead: lead ? { id: lead, firstName: 'L', lastName: 'Lead' } : null,
  members: members.map((m) => ({ id: m, firstName: 'M', lastName: 'Member' })),
});

interface Served {
  events?: CalendarEvent[];
  leave?: LeaveRequest[];
  holidays?: Holiday[];
  publicHolidays?: PublicHoliday[];
  /** Makes the holiday feed answer with a server error. */
  feedDown?: boolean;
  teams?: Team[];
}

function serve(o: Served = {}) {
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
const as = (role: 'employee' | 'manager' | 'hr') =>
  server.use(...signedInHandlers(userWithRole(role)));

// ---------------------------------------------------------------------------------------------------
/** Opens the dialog of a card in the list (the first one, or the one with that title). */
async function openCard(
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

/** Opens the menu with the layers and countries. */
/** The fields start filled in, so the old time goes first. */
const setTime = async (
  user: ReturnType<typeof userEvent.setup>,
  field: HTMLElement,
  time: string,
) => {
  await user.clear(field);
  await user.type(field, time);
};

const openFilter = async (user: ReturnType<typeof userEvent.setup>) =>
  user.click(await screen.findByRole('button', { name: /^Filter/ }));

describe('access and structure', () => {
  it('is not for people without a calendar permission', async () => {
    server.use(
      ...signedInHandlers(userWithPermissions({ 'notification.manage_own_prefs': 'own' })),
    );
    await renderApp('/calendar');
    expect(await screen.findByText('No access')).toBeInTheDocument();
  });

  it('shows the four views and starts with the month on wide screens', async () => {
    serve();
    await renderApp('/calendar');
    expect(await screen.findByRole('heading', { name: 'Calendar' })).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Month',
      'Week',
      'Day',
      'Agenda',
    ]);
    expect(screen.getByRole('tab', { name: 'Month' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('grid')).toBeInTheDocument();
  });

  it('is in German and Bulgarian, with localized month names', async () => {
    serve();
    await initTestI18n('de');
    const { unmount } = await renderApp(MARCH);
    expect(await screen.findByRole('heading', { name: 'Kalender' })).toBeInTheDocument();
    expect(await screen.findByText('März 2030')).toBeInTheDocument();
    unmount();
    await initTestI18n('bg');
    await renderApp(MARCH);
    expect(await screen.findByRole('heading', { name: 'Календар' })).toBeInTheDocument();
    expect(await screen.findByRole('grid', { name: /март 2030/ })).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------------------------------
describe('month view', () => {
  it('shows six whole weeks, asks for exactly that period and lists the selected day', async () => {
    const calls = serve({
      events: [
        event(1, { title: 'Dentist' }),
        event(2, {
          title: 'Offsite',
          allDay: true,
          startTime: null,
          endTime: null,
          startDate: '2030-03-12',
          endDate: '2030-03-13',
        }),
      ],
    });
    await renderApp(MARCH);
    const grid = await screen.findByRole('grid');
    expect(within(grid).getAllByRole('gridcell')).toHaveLength(42);
    await waitFor(() => expect(calls.events.length).toBeGreaterThan(0));
    const q = calls.events.at(-1)!.searchParams;
    expect([q.get('from'), q.get('to')]).toEqual(['2030-02-25', '2030-04-07']);
    // 10 March is selected: its event is listed below the grid
    expect(await screen.findByText('Dentist')).toBeInTheDocument();
    const card = screen.getByText('Dentist').closest('li')!;
    expect(within(card).getByText('My events')).toBeInTheDocument();
    expect(within(card).getByText('09:00 – 10:00')).toBeInTheDocument();
    expect(within(card).getByText('1 h')).toBeInTheDocument();
    // a multi-day event marks every day it covers
    const day = (label: RegExp) => within(grid).getByRole('gridcell', { name: label });
    expect(day(/12 March 2030/)).toHaveAccessibleName(/1 entry/);
    expect(day(/13 March 2030/)).toHaveAccessibleName(/1 entry/);
    expect(day(/14 March 2030/)).not.toHaveAccessibleName(/entr/);
  });

  it('shows another day when tapped', async () => {
    serve({
      events: [
        event(1, { title: 'Dentist' }),
        event(3, { title: 'Review', startDate: '2030-03-20', endDate: '2030-03-20' }),
      ],
    });
    await renderApp(MARCH);
    await screen.findByText('Dentist');
    await userEvent.setup().click(screen.getByRole('gridcell', { name: /20 March 2030/ }));
    expect(await screen.findByText('Review')).toBeInTheDocument();
    expect(screen.queryByText('Dentist')).not.toBeInTheDocument();
  });

  it('picks a day of the month before or after without turning the page', async () => {
    serve({
      events: [
        event(1, { title: 'Ski trip', startDate: '2030-02-25', endDate: '2030-02-25' }),
        event(2, { title: 'Easter walk', startDate: '2030-04-07', endDate: '2030-04-07' }),
      ],
    });
    await renderApp(MARCH); // March 2030 starts on a Friday: the grid runs 25 Feb – 7 Apr
    const user = userEvent.setup();
    await screen.findByText('March 2030');
    const grid = () => screen.getByRole('grid');
    // top left: the last Monday of February
    await user.click(within(grid()).getByRole('gridcell', { name: /25 February 2030/ }));
    expect(screen.getByText('March 2030')).toBeInTheDocument();
    expect(grid()).toHaveAccessibleName('March 2030');
    expect(within(grid()).getByRole('gridcell', { name: /25 February 2030/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(await screen.findByText('Ski trip')).toBeInTheDocument();
    // bottom right: the first Sunday of April
    await user.click(within(grid()).getByRole('gridcell', { name: /7 April 2030/ }));
    expect(screen.getByText('March 2030')).toBeInTheDocument();
    expect(await screen.findByText('Easter walk')).toBeInTheDocument();
    expect(screen.queryByText('Ski trip')).not.toBeInTheDocument();
    // the arrows still turn the page, and the week view opens on the picked day
    await user.click(screen.getByRole('tab', { name: 'Week' }));
    expect(await screen.findByText(/1 Apr 2030.*7 Apr 2030/)).toBeInTheDocument();
  });

  it('forgets a picked day when the month changes', async () => {
    serve();
    await renderApp('/calendar?view=month&date=2030-03-10&day=2030-02-25');
    const user = userEvent.setup();
    await screen.findByText('March 2030');
    expect(screen.getByRole('gridcell', { name: /25 February 2030/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('April 2030')).toBeInTheDocument();
    expect(screen.getByRole('gridcell', { name: /^Monday,? 1 April 2030/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('ignores a picked day outside the shown weeks or that is not a date', async () => {
    serve();
    for (const day of ['2031-01-01', 'nonsense']) {
      const { unmount } = await renderApp(`/calendar?view=month&date=2030-03-10&day=${day}`);
      await screen.findByText('March 2030');
      expect(screen.getByRole('gridcell', { name: /10 March 2030/ })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      unmount();
    }
  });

  it('moves to the next and previous month and back to today', async () => {
    const calls = serve();
    await renderApp(MARCH);
    const user = userEvent.setup();
    await screen.findByText('March 2030');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('April 2030')).toBeInTheDocument();
    await waitFor(() => expect(calls.events.at(-1)!.searchParams.get('from')).toBe('2030-04-01'));
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(await screen.findByText('February 2030')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Today' }));
    expect(screen.queryByText('February 2030')).not.toBeInTheDocument();
  });
});

describe('month header, tiles and day panel', () => {
  const titled = (n: number, title: string, startTime: string, o: Partial<CalendarEvent> = {}) =>
    event(n, { title, startTime, endTime: '18:00', ...o });
  const panel = () => within(screen.getByRole('region', { name: /March 2030/ }));

  it('picks the month and the year by name', async () => {
    serve();
    const { router } = await renderApp(MARCH);
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Month' }), 'September');
    expect(await screen.findByRole('grid', { name: 'September 2030' })).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Year' }), '2031');
    expect(await screen.findByRole('grid', { name: 'September 2031' })).toBeInTheDocument();
    expect(router.state.location.search).toContain('date=2031-09-01');
  });

  it('says how much is hidden, and closes the filter on Escape and a click outside', async () => {
    serve();
    await renderApp(MARCH);
    const user = userEvent.setup();
    await openFilter(user);
    await user.click(screen.getByRole('checkbox', { name: 'Team events' }));
    await user.click(screen.getByRole('checkbox', { name: 'Germany' }));
    expect(screen.getByRole('button', { name: 'Filter 2 hidden' })).toBeInTheDocument();
    // without the holidays layer its countries do not count
    await user.click(screen.getByRole('checkbox', { name: 'Public holidays' }));
    const button = screen.getByRole('button', { name: 'Filter 2 hidden' });
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    await user.click(button);
    expect(screen.getByRole('checkbox', { name: 'Team events' })).not.toBeChecked();
    await user.click(screen.getByRole('heading', { name: 'Calendar' }));
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('shows three titles in a day and counts the rest', async () => {
    const restore = wideScreen();
    try {
      serve({
        events: [
          titled(1, 'One', '08:00'),
          titled(2, 'Two', '09:00'),
          titled(3, 'Three', '10:00'),
          titled(4, 'Four', '11:00'),
          titled(5, 'Five', '12:00'),
        ],
      });
      await renderApp(MARCH);
      const cell = within(
        await screen.findByRole('gridcell', { name: /10 March 2030, 5 entries/ }),
      );
      expect(cell.getAllByRole('button').map((b) => b.textContent)).toEqual([
        'One',
        'Two',
        'Three',
      ]);
      expect(cell.getByText('+2 more')).toBeInTheDocument();
    } finally {
      restore();
    }
  });

  it('lists the picked day along its times, with guests, and opens an item', async () => {
    const guest = (
      n: number,
      firstName: string,
      response: 'accepted' | 'declined' = 'accepted',
    ) => ({
      employee: { id: uuid(300 + n), firstName, lastName: 'Test' },
      response,
    });
    serve({
      events: [
        titled(1, 'Late', '13:00'),
        titled(2, 'Early', '09:00', {
          location: 'Room 2',
          endTime: '10:15',
          attendees: [
            guest(1, 'Ada'),
            guest(2, 'Bob'),
            guest(3, 'Cid'),
            guest(4, 'Never', 'declined'),
          ],
        }),
      ],
      publicHolidays: [feedDay('2030-03-10', 'BG', 'Free day')],
    });
    await renderApp(MARCH);
    await screen.findByText('Free day');
    await screen.findByText('Early');
    expect(
      panel()
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(['Public holidays', 'Events']);
    expect(
      panel()
        .getAllByRole('button', { name: /^(Free day|Early|Late)$/ })
        .map((b) => b.textContent),
    ).toEqual(['Free day', 'Early', 'Late']);
    const early = within(panel().getByText('Early').closest('li')!);
    expect(early.getByText('Room 2')).toBeInTheDocument();
    expect(early.getByText('1 h 15 min')).toBeInTheDocument();
    expect(early.getByText('Ada Test and Bob Test')).toBeInTheDocument();
    expect(early.getByText('+1 more')).toBeInTheDocument();
    await userEvent.setup().click(early.getByRole('button', { name: 'Early' }));
    expect(await screen.findByRole('dialog', { name: 'Early' })).toBeInTheDocument();
  });

  it('shows who is away with the kind of leave and the dates, after the events', async () => {
    as('hr');
    serve({
      events: [titled(1, 'Early', '09:00')],
      leave: [
        leaveRequest(1, { startDate: '2030-03-08', endDate: '2030-03-12', status: 'pending' }),
      ],
    });
    await renderApp(MARCH);
    const away = await waitFor(() => panel().getByRole('button', { name: 'Dan Dimitrov' }));
    const row = within(away.closest('li')!);
    expect(row.getByText('Annual leave (pending)')).toBeInTheDocument();
    expect(row.getByText('8 Mar – 12 Mar')).toBeInTheDocument();
    expect(
      panel()
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(['Events', 'Leave']);
  });

  it('steps day by day, and turns the month past the shown weeks', async () => {
    serve();
    await renderApp('/calendar?view=month&date=2030-03-10&day=2030-04-06');
    const user = userEvent.setup();
    const next = await screen.findByRole('button', { name: 'Next day' });
    await user.click(next);
    expect(screen.getByRole('grid', { name: 'March 2030' })).toBeInTheDocument();
    expect(screen.getByRole('gridcell', { name: /7 April 2030/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.click(next);
    expect(await screen.findByRole('grid', { name: 'April 2030' })).toBeInTheDocument();
    expect(screen.getByRole('gridcell', { name: /\b8 April 2030/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'Previous day' }));
    expect(screen.getByRole('gridcell', { name: /\b7 April 2030/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('offers a new event on an empty day; a failure keeps the dialog and the input', async () => {
    serve();
    let broken = true;
    server.use(
      http.post(`${API}/calendar/events`, () =>
        broken ? errorResponse('INTERNAL', 500) : HttpResponse.json(event(1), { status: 201 }),
      ),
    );
    await renderApp('/calendar?view=month&date=2030-03-10&day=2030-03-20');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Add an event' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'New event' }));
    expect(dialog.getByLabelText('Start date')).toHaveValue('2030-03-20');
    await user.type(dialog.getByLabelText('Title'), 'Dentist');
    await setTime(user, dialog.getByLabelText('Start time'), '09:00');
    await setTime(user, dialog.getByLabelText('End time'), '10:00');
    await user.click(dialog.getByRole('button', { name: 'Add event' }));
    expect(await dialog.findByRole('alert')).toBeInTheDocument();
    expect(dialog.getByLabelText('Title')).toHaveValue('Dentist');
    broken = false;
    await user.click(dialog.getByRole('button', { name: 'Add event' }));
    expect(await screen.findByText('Event added.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('week, day and agenda', () => {
  it('shows the week as seven tiles over the picked day on phones', async () => {
    const calls = serve({
      events: [event(1, { title: 'Dentist', startDate: '2030-03-05', endDate: '2030-03-05' })],
    });
    const { router } = await renderApp('/calendar?view=week&date=2030-03-04');
    const grid = within(await screen.findByRole('grid'));
    expect(grid.getAllByRole('gridcell')).toHaveLength(7);
    const q = calls.events.at(-1)!.searchParams;
    expect([q.get('from'), q.get('to')]).toEqual(['2030-03-04', '2030-03-10']);
    expect(await screen.findByText('Nothing on this day.')).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(await grid.findByRole('gridcell', { name: /5 March 2030, 1 entry/ }));
    expect(await screen.findByText('Dentist')).toBeInTheDocument();
    // a step past Sunday turns the week
    await user.click(screen.getByRole('gridcell', { name: /10 March 2030/ }));
    await user.click(screen.getByRole('button', { name: 'Next day' }));
    expect(await screen.findByRole('gridcell', { name: /11 March 2030/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(router.state.location.search).toContain('date=2030-03-11');
  });

  it('puts the hours of the week and the picked day in one card on wide screens', async () => {
    const restore = wideScreen();
    try {
      serve({
        events: [event(1, { title: 'Dentist', startDate: '2030-03-05', endDate: '2030-03-05' })],
      });
      await renderApp('/calendar?view=week&date=2030-03-04');
      const user = userEvent.setup();
      await user.click(await screen.findByRole('button', { name: /^Tuesday.*5 March 2030/ }));
      const panel = within(screen.getByRole('region', { name: /5 March 2030/ }));
      await user.click(await panel.findByRole('button', { name: 'Dentist' }));
      expect(await screen.findByRole('dialog', { name: 'Dentist' })).toBeInTheDocument();
    } finally {
      restore();
    }
  });

  it('shows one day, named once', async () => {
    const calls = serve({
      events: [event(1, { title: 'Dentist', startDate: '2030-03-04', endDate: '2030-03-04' })],
    });
    await renderApp('/calendar?view=day&date=2030-03-04');
    expect(await screen.findByText('Dentist')).toBeInTheDocument();
    const q = calls.events.at(-1)!.searchParams;
    expect([q.get('from'), q.get('to')]).toEqual(['2030-03-04', '2030-03-04']);
    expect(screen.queryByRole('button', { name: 'Next day' })).not.toBeInTheDocument();
    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
  });

  it('lists only days with something in the agenda, and says so when there is nothing', async () => {
    serve({
      events: [event(1, { title: 'Dentist', startDate: '2030-03-08', endDate: '2030-03-08' })],
    });
    const { unmount } = await renderApp(AGENDA);
    expect(await screen.findByText('Dentist')).toBeInTheDocument();
    expect(screen.queryByText('Nothing on this day.')).not.toBeInTheDocument();
    unmount();
    serve();
    await renderApp(AGENDA);
    expect(await screen.findByText('Nothing in this period.')).toBeInTheDocument();
  });

  it('shows the parts of a multi-day timed event', async () => {
    serve({
      events: [
        event(1, {
          title: 'Night trip',
          startDate: '2030-03-04',
          endDate: '2030-03-05',
          startTime: '22:00',
          endTime: '06:00',
        }),
      ],
    });
    await renderApp(AGENDA);
    expect(await screen.findByText(/From 22:00/)).toBeInTheDocument();
    expect(screen.getByText(/Until 06:00/)).toBeInTheDocument();
  });

  it('switches views from the tabs and keeps the date', async () => {
    const calls = serve();
    await renderApp(MARCH);
    await screen.findByRole('grid');
    await userEvent.setup().click(screen.getByRole('tab', { name: 'Week' }));
    await waitFor(() => expect(calls.events.at(-1)!.searchParams.get('from')).toBe('2030-03-04'));
    expect(screen.queryByRole('grid', { name: 'March 2030' })).not.toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------------------------------
const feedDay = (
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

describe('layers', () => {
  const holiday: Holiday = {
    id: null,
    date: '2030-03-03',
    key: 'BG.liberation_day',
    name: null,
    compensates: null,
    country: 'BG',
    halfDay: false,
  };

  it('merges leave and holidays with events, read-only', async () => {
    serve({
      events: [event(1, { title: 'Dentist', startDate: '2030-03-04', endDate: '2030-03-04' })],
      leave: [
        leaveRequest(1, { startDate: '2030-03-04', endDate: '2030-03-04' }),
        leaveRequest(2, { startDate: '2030-03-04', endDate: '2030-03-04', status: 'pending' }),
        leaveRequest(3, {
          startDate: '2030-03-04',
          endDate: '2030-03-04',
          leaveType: null,
          masked: true,
        }),
      ],
      holidays: [
        { ...holiday, date: '2030-03-04', key: null, name: 'Founders Day' },
        { ...holiday, date: '2030-05-05', key: null, name: 'Out of range' },
      ],
      publicHolidays: [feedDay('2030-03-04', 'BG', 'Liberation Day')],
    });
    await renderApp(AGENDA);
    expect(await screen.findByText('Dentist')).toBeInTheDocument();
    expect(await screen.findByText('BG · Liberation Day')).toBeInTheDocument();
    expect(screen.getByText('Founders Day')).toBeInTheDocument(); // the workspace's own day
    expect(screen.getAllByText(/Dan Dimitrov · Annual leave/)).toHaveLength(2);
    expect(screen.getByText('pending')).toBeInTheDocument();
    expect(screen.getByText(/Dan Dimitrov · Absent/)).toBeInTheDocument(); // a masked sick leave: only "absent"
    expect(screen.queryByText('Out of range')).not.toBeInTheDocument();
    // opening an item: the event can be changed, a colleague's leave and a holiday only read
    const user = userEvent.setup();
    expect((await openCard(user, 'Dentist')).getByRole('button', { name: 'Edit' })).toBeVisible();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const leave = await openCard(user, 'Dan Dimitrov · Annual leave');
    expect(leave.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(leave.getByText(/Details stay with the person/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    const holidayDialog = await openCard(user, 'BG · Liberation Day');
    expect(holidayDialog.getByText('A public holiday.')).toBeInTheDocument();
  });

  it('hides a layer when its box is cleared', async () => {
    serve({
      events: [event(1, { title: 'Dentist', startDate: '2030-03-04', endDate: '2030-03-04' })],
      publicHolidays: [feedDay('2030-03-04', 'BG', 'Liberation Day')],
    });
    await renderApp(AGENDA);
    await screen.findByText('BG · Liberation Day');
    const user = userEvent.setup();
    await openFilter(user);
    await user.click(screen.getByRole('checkbox', { name: 'Public holidays' }));
    expect(screen.queryByText('BG · Liberation Day')).not.toBeInTheDocument();
    expect(screen.getByText('Dentist')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'My events' }));
    expect(screen.queryByText('Dentist')).not.toBeInTheDocument();
  });

  it('does not ask for leave without the permission, and offers no leave layer', async () => {
    server.use(...signedInHandlers(userWithPermissions({ 'calendar.manage_own': 'own' })));
    const calls = serve({ leave: [leaveRequest(1)] });
    await renderApp(AGENDA);
    await openFilter(userEvent.setup());
    await screen.findByRole('checkbox', { name: 'My events' });
    expect(screen.queryByRole('checkbox', { name: 'Leave' })).not.toBeInTheDocument();
    expect(calls.leave).toEqual([]);
  });

  it('does not ask for leave when the layer is switched off', async () => {
    const calls = serve({ leave: [leaveRequest(1)] });
    await renderApp(AGENDA);
    await openFilter(userEvent.setup());
    await screen.findByRole('checkbox', { name: 'Leave' });
    await waitFor(() => expect(calls.leave.length).toBeGreaterThan(0));
    const before = calls.leave.length;
    await userEvent.setup().click(screen.getByRole('checkbox', { name: 'Leave' }));
    await userEvent.setup().click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('button', { name: 'Filter 1 hidden' });
    expect(calls.leave.length).toBe(before);
  });
});

// ---------------------------------------------------------------------------------------------------
describe('public holidays from the feed', () => {
  const days = [
    feedDay('2030-03-04', 'BG', 'Liberation Day'),
    feedDay('2030-03-04', 'DE', 'Tag der Einheit'),
    feedDay('2030-03-04', 'GB', 'Easter Monday'),
  ];

  it('shows Bulgaria, Germany and England side by side, each marked with its country', async () => {
    serve({ publicHolidays: days });
    await renderApp(AGENDA);
    expect(await screen.findByText('BG · Liberation Day')).toBeInTheDocument();
    expect(screen.getByText('DE · Tag der Einheit')).toBeInTheDocument();
    expect(screen.getByText('ENG · Easter Monday')).toBeInTheDocument();
  });

  it('asks for the period and the language of the page, and only when the layer is on', async () => {
    const calls = serve({ publicHolidays: days });
    await renderApp(AGENDA);
    await screen.findByText('BG · Liberation Day');
    const url = calls.feed.at(-1)!.searchParams;
    expect(url.get('language')).toBe('en');
    expect(url.get('from')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(url.get('to')! >= url.get('from')!).toBe(true);

    const user = userEvent.setup();
    await openFilter(user);
    await user.click(screen.getByRole('checkbox', { name: 'Public holidays' }));
    expect(screen.queryByRole('group', { name: 'Countries' })).not.toBeInTheDocument();
    const before = calls.feed.length;
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(calls.events.length).toBeGreaterThan(1));
    expect(calls.feed).toHaveLength(before); // switched off: nothing is fetched
  });

  it('lets a person hide one country at a time', async () => {
    serve({ publicHolidays: days });
    await renderApp(AGENDA);
    await screen.findByText('DE · Tag der Einheit');
    const user = userEvent.setup();
    await openFilter(user);
    const countries = within(screen.getByRole('group', { name: 'Countries' }));
    expect(countries.getAllByRole('checkbox').map((c) => (c as HTMLInputElement).checked)).toEqual([
      true,
      true,
      true,
    ]);
    await user.click(countries.getByRole('checkbox', { name: 'Germany' }));
    expect(screen.queryByText('DE · Tag der Einheit')).not.toBeInTheDocument();
    expect(screen.getByText('BG · Liberation Day')).toBeInTheDocument();
    expect(screen.getByText('ENG · Easter Monday')).toBeInTheDocument();
    await user.click(countries.getByRole('checkbox', { name: 'Germany' }));
    expect(await screen.findByText('DE · Tag der Einheit')).toBeInTheDocument();
  });

  it('translates built-in days when the feed is down and says so', async () => {
    serve({
      publicHolidays: [
        feedDay('2030-03-04', 'BG', '', {
          name: null,
          key: 'BG.liberation_day',
          source: 'builtin',
        }),
      ],
    });
    await renderApp(AGENDA);
    await openFilter(userEvent.setup());
    expect(await screen.findByText('BG · Liberation Day')).toBeInTheDocument();
    expect(screen.getByText(/feed could not be reached/)).toBeInTheDocument();
  });

  it('keeps the page working when the holiday request fails', async () => {
    serve({
      feedDown: true,
      events: [event(1, { title: 'Dentist', startDate: '2030-03-04', endDate: '2030-03-04' })],
    });
    await renderApp(AGENDA);
    expect(await screen.findByText('Dentist')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows a multi-day holiday on every day it covers', async () => {
    serve({
      publicHolidays: [feedDay('2030-03-03', 'DE', 'Long weekend', { endDate: '2030-03-05' })],
    });
    await renderApp(AGENDA);
    expect(await screen.findAllByText('DE · Long weekend')).not.toHaveLength(0);
  });
});

describe('creating events', () => {
  const open = async () => {
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'New event' }));
    return { user, form: within(await screen.findByRole('form', { name: 'New event' })) };
  };

  it('checks the form before sending anything', async () => {
    serve();
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/calendar/events`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json(event(1), { status: 201 });
      }),
    );
    await renderApp(AGENDA);
    const { user, form } = await open();
    await user.click(form.getByRole('button', { name: 'Add event' }));
    // the times start filled in, so only the title is missing
    expect(await screen.findAllByText('This field is required.')).toHaveLength(1);
    await user.type(form.getByLabelText('Title'), 'Dentist');
    await setTime(user, form.getByLabelText('Start time'), '10:00');
    await setTime(user, form.getByLabelText('End time'), '09:00');
    await user.click(form.getByRole('button', { name: 'Add event' }));
    expect(await screen.findByText('The end cannot be before the start.')).toBeInTheDocument();
    expect(bodies).toEqual([]);
  });

  it('sends a timed event for the selected day and closes the form', async () => {
    serve();
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/calendar/events`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json(event(1), { status: 201 });
      }),
    );
    await renderApp(AGENDA);
    const { user, form } = await open();
    expect(form.getByLabelText('Start date')).toHaveValue('2030-03-04');
    await user.type(form.getByLabelText('Title'), '  Dentist ');
    await setTime(user, form.getByLabelText('Start time'), '09:00');
    await setTime(user, form.getByLabelText('End time'), '10:30');
    await user.click(form.getByRole('button', { name: 'Add event' }));
    await waitFor(() =>
      expect(bodies).toEqual([
        {
          scope: 'personal',
          title: 'Dentist',
          allDay: false,
          startDate: '2030-03-04',
          endDate: '2030-03-04',
          startTime: '09:00',
          endTime: '10:30',
        },
      ]),
    );
    await waitFor(() =>
      expect(screen.queryByRole('form', { name: 'New event' })).not.toBeInTheDocument(),
    );
  });

  it('hides the times for an all-day event and sends none', async () => {
    serve();
    const bodies: Record<string, unknown>[] = [];
    server.use(
      http.post(`${API}/calendar/events`, async ({ request: r }) => {
        bodies.push((await r.json()) as Record<string, unknown>);
        return HttpResponse.json(event(1), { status: 201 });
      }),
    );
    await renderApp(AGENDA);
    const { user, form } = await open();
    await user.type(form.getByLabelText('Title'), 'Conference');
    await user.click(form.getByLabelText('All day'));
    expect(form.queryByLabelText('Start time')).not.toBeInTheDocument();
    await user.click(form.getByRole('button', { name: 'Add event' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ allDay: true });
    expect(bodies[0]).not.toHaveProperty('startTime');
  });

  it('starts in the title with an hour filled in, and keeps the length when the start moves', async () => {
    serve();
    await renderApp(AGENDA);
    const { user, form } = await open();
    expect(form.getByLabelText('Title')).toHaveFocus();
    expect(form.getByLabelText('Start time')).toHaveValue('09:00');
    expect(form.getByLabelText('End time')).toHaveValue('10:00');
    await user.click(form.getByRole('button', { name: '1 h 30 min' }));
    expect(form.getByLabelText('End time')).toHaveValue('10:30');
    expect(form.getByRole('button', { name: '1 h 30 min' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await setTime(user, form.getByLabelText('Start time'), '14:00');
    expect(form.getByLabelText('End time')).toHaveValue('15:30');
  });

  it('keeps the intended length when a late start cut the end off at midnight', async () => {
    serve();
    await renderApp(AGENDA);
    const { user, form } = await open();
    const start = form.getByLabelText('Start time');
    const end = form.getByLabelText('End time');
    await user.click(form.getByRole('button', { name: '2 h' }));
    await setTime(user, start, '23:00');
    expect(end).toHaveValue('23:59');
    await setTime(user, start, '10:00');
    expect(end).toHaveValue('12:00');
    // an end the person set to the last minute is meant as it is
    await setTime(user, start, '22:30');
    await setTime(user, end, '23:59');
    await setTime(user, start, '10:00');
    expect(end).toHaveValue('11:29');
  });

  it('asks for the last day only when it is another one, and moves it with the first', async () => {
    serve();
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/calendar/events`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json(event(1), { status: 201 });
      }),
    );
    await renderApp(AGENDA);
    const { user, form } = await open();
    expect(form.queryByLabelText('End date')).not.toBeInTheDocument();
    await user.click(form.getByRole('button', { name: 'Ends on another day' }));
    await setTime(user, form.getByLabelText('End date'), '2030-03-06');
    await setTime(user, form.getByLabelText('Start date'), '2030-03-11');
    expect(form.getByLabelText('End date')).toHaveValue('2030-03-13');
    await user.type(form.getByLabelText('Title'), 'Trip');
    await user.click(form.getByRole('button', { name: 'Add event' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ startDate: '2030-03-11', endDate: '2030-03-13' });
  });

  it('keeps place and description behind their buttons', async () => {
    serve();
    await renderApp(AGENDA);
    const { user, form } = await open();
    expect(form.queryByLabelText('Location')).not.toBeInTheDocument();
    await user.click(form.getByRole('button', { name: 'Location' }));
    expect(form.getByLabelText('Location')).toHaveFocus();
    expect(form.queryByRole('button', { name: 'Location' })).not.toBeInTheDocument();
    await user.click(form.getByRole('button', { name: 'Description' }));
    expect(form.getByLabelText('Description')).toHaveFocus();
  });

  it('picks an only team by itself and forgets it for a personal event', async () => {
    as('manager');
    serve({ teams: [team(TEAM_A, 'Alpha', ME, [])] });
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/calendar/events`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json(event(1), { status: 201 });
      }),
    );
    await renderApp(AGENDA);
    const { user, form } = await open();
    await user.type(form.getByLabelText('Title'), 'Planning');
    await user.click(form.getByRole('radio', { name: 'A team' }));
    await waitFor(() => expect(form.getByLabelText('Team')).toHaveDisplayValue('Alpha'));
    await user.click(form.getByRole('radio', { name: 'Me and guests' }));
    await user.click(form.getByRole('button', { name: 'Add event' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ scope: 'personal' });
    expect(bodies[0]).not.toHaveProperty('teamId');
  });

  it('offers only "only me" to employees, more to managers and HR', async () => {
    const scopes = async () => {
      const { form } = await open();
      return form.queryAllByRole('radio').map((o) => o.closest('label')?.textContent);
    };
    serve();
    const first = await renderApp(AGENDA);
    expect(await scopes()).toEqual([]); // nothing to choose
    first.unmount();
    as('manager');
    serve();
    const second = await renderApp(AGENDA);
    expect(await scopes()).toEqual(['Me and guests', 'A team']);
    second.unmount();
    as('hr');
    serve();
    await renderApp(AGENDA);
    expect(await scopes()).toEqual(['Me and guests', 'A team', 'Everybody']);
  });

  it('lets a manager pick only their own teams, and HR all of them', async () => {
    const teams = [team(TEAM_A, 'Alpha', ME, []), team(TEAM_B, 'Beta', uuid(99), [uuid(98)])];
    const options = async () => {
      const { user, form } = await open();
      await user.click(form.getByRole('radio', { name: 'A team' }));
      return within(form.getByLabelText('Team'))
        .getAllByRole('option')
        .map((o) => o.textContent);
    };
    as('manager');
    serve({ teams });
    const first = await renderApp(AGENDA);
    expect(await options()).toEqual(['—', 'Alpha']);
    first.unmount();
    as('hr');
    serve({ teams });
    await renderApp(AGENDA);
    expect(await options()).toEqual(['—', 'Alpha', 'Beta']);
  });

  it('requires a team for a team event and sends it', async () => {
    as('hr');
    serve({ teams: [team(TEAM_A, 'Alpha', null, []), team(TEAM_B, 'Beta', null, [])] });
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/calendar/events`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json(event(1, { scope: 'team' }), { status: 201 });
      }),
    );
    await renderApp(AGENDA);
    const { user, form } = await open();
    await user.click(form.getByRole('radio', { name: 'A team' }));
    await user.type(form.getByLabelText('Title'), 'Planning');
    await user.click(form.getByLabelText('All day'));
    await user.click(form.getByRole('button', { name: 'Add event' }));
    expect(await screen.findByText('This field is required.')).toBeInTheDocument();
    await user.selectOptions(form.getByLabelText('Team'), 'Alpha');
    await user.click(form.getByRole('button', { name: 'Add event' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ scope: 'team', teamId: TEAM_A });
  });

  it.each([
    ['FORBIDDEN', 403, {}, 'You are not allowed to do this.'],
    [
      'VALIDATION_FAILED',
      400,
      { details: [{ path: 'startTime', code: 'nonexistent_time', message: 'x' }] },
      'That time does not exist on that day (clocks change).',
    ],
  ] as const)('shows the server answer %s', async (code, status, extra, text) => {
    serve();
    server.use(http.post(`${API}/calendar/events`, () => errorResponse(code, status, extra)));
    await renderApp(AGENDA);
    const { user, form } = await open();
    await user.type(form.getByLabelText('Title'), 'Dentist');
    await setTime(user, form.getByLabelText('Start time'), '03:30');
    await setTime(user, form.getByLabelText('End time'), '05:00');
    await user.click(form.getByRole('button', { name: 'Add event' }));
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('closes the form with cancel without sending anything', async () => {
    serve();
    const bodies: unknown[] = [];
    server.use(
      http.post(
        `${API}/calendar/events`,
        async ({ request: r }) => (bodies.push(await r.json()), HttpResponse.json(event(1))),
      ),
    );
    await renderApp(AGENDA);
    const { user, form } = await open();
    await user.click(form.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('form', { name: 'New event' })).not.toBeInTheDocument();
    expect(bodies).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------
/** Pretends the screen is wide (the month shows titles, the week a time grid). */
function wideScreen() {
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

describe('opening an item from the views', () => {
  const day = { startDate: '2030-03-04', endDate: '2030-03-04' };

  it('opens from a title in the month grid without changing the selected day', async () => {
    const restore = wideScreen();
    try {
      serve({
        events: [
          event(1, { title: 'Dentist', ...day }),
          event(3, { title: 'Review', startDate: '2030-03-20', endDate: '2030-03-20' }),
        ],
      });
      const { router } = await renderApp(MARCH);
      const grid = await screen.findByRole('grid');
      const user = userEvent.setup();
      await user.click(await within(grid).findByRole('button', { name: /Review/ }));
      const dialog = await screen.findByRole('dialog', { name: 'Review' });
      expect(dialog).toBeInTheDocument();
      // the day stays as it was (10 March, the default), and the dialog shows the item's own day
      expect(router.state.location.search).not.toContain('2030-03-20');
      expect(within(dialog).getByText(/20 March 2030/)).toBeInTheDocument();
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    } finally {
      restore();
    }
  });

  it('selects a day from the keyboard on its cell', async () => {
    const restore = wideScreen();
    try {
      serve({ events: [event(1, { title: 'Dentist', ...day })] });
      const { router } = await renderApp(MARCH);
      const cell = await screen.findByRole('gridcell', { name: /20 March 2030/ });
      cell.focus();
      await userEvent.setup().keyboard('{Enter}');
      // the day is picked; the month stays where it was
      expect(router.state.location.search).toContain('day=2030-03-20');
      expect(router.state.location.search).toContain('date=2030-03-10');
    } finally {
      restore();
    }
  });

  it('opens from a block in the week grid', async () => {
    const restore = wideScreen();
    try {
      serve({ events: [event(1, { title: 'Dentist', ...day })] });
      await renderApp('/calendar?view=week&date=2030-03-04');
      const blocks = await screen.findAllByText('Dentist');
      // the grid block is the one that is not a button (the list below has the accessible card)
      const block = blocks.find((el) => !el.closest('button'))!;
      await userEvent.setup().click(block);
      expect(await screen.findByRole('dialog', { name: 'Dentist' })).toBeInTheDocument();
    } finally {
      restore();
    }
  });

  it('lets an event of someone else be read, with their name and the answers, but not changed', async () => {
    serve({
      events: [
        event(1, {
          title: 'Their lunch',
          ...day,
          scope: 'personal',
          canEdit: false,
          isOrganizer: false,
          owner: { id: uuid(61), firstName: 'Dan', lastName: 'Dimitrov' },
          location: 'Canteen',
          description: 'Bring your own cup.',
        }),
      ],
    });
    await renderApp(AGENDA);
    const dialog = await openCard(userEvent.setup());
    expect(dialog.getByText('Canteen')).toBeInTheDocument();
    expect(dialog.getByText('Bring your own cup.')).toBeInTheDocument();
    expect(dialog.getByText('Organizer: Dan Dimitrov')).toBeInTheDocument();
    expect(dialog.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(dialog.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('shows a changed event in the reading view after saving, and closes after deleting', async () => {
    serve({ events: [event(1, { title: 'Dentist', ...day })] });
    server.use(
      http.patch(`${API}/calendar/events/${uuid(101)}`, () => HttpResponse.json(event(1))),
      http.delete(
        `${API}/calendar/events/${uuid(101)}`,
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
    await renderApp(AGENDA);
    const user = userEvent.setup();
    const dialog = await openCard(user);
    await user.click(dialog.getByRole('button', { name: 'Edit' }));
    await user.click(
      within(screen.getByRole('form', { name: 'Change event' })).getByRole('button', {
        name: 'Save',
      }),
    );
    // back to the details, the dialog is still open
    expect(await screen.findByRole('button', { name: 'Delete' })).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Change event' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('changing and deleting events', () => {
  const day = { startDate: '2030-03-04', endDate: '2030-03-04' };

  it('edits an event and sends the changed fields; scope and team are not offered', async () => {
    serve({ events: [event(1, { title: 'Dentist', ...day, location: 'Clinic' })] });
    const bodies: unknown[] = [];
    server.use(
      http.patch(`${API}/calendar/events/${uuid(101)}`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json(event(1));
      }),
    );
    await renderApp(AGENDA);
    const user = userEvent.setup();
    await openCard(user);
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const form = within(screen.getByRole('form', { name: 'Change event' }));
    expect(form.queryByRole('radio')).not.toBeInTheDocument();
    const title = form.getByLabelText('Title');
    await user.clear(title);
    await user.type(title, 'Dentist (moved)');
    await user.clear(form.getByLabelText('Location'));
    await user.click(form.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(bodies).toEqual([
        {
          title: 'Dentist (moved)',
          description: null,
          location: null,
          allDay: false,
          ...day,
          startTime: '09:00',
          endTime: '10:00',
        },
      ]),
    );
  });

  it('offers no actions on events the server says cannot be changed', async () => {
    serve({ events: [event(1, { title: 'Party', scope: 'company', canEdit: false, ...day })] });
    await renderApp(AGENDA);
    expect(await screen.findByText('Party')).toBeInTheDocument();
    const dialog = await openCard(userEvent.setup());
    expect(dialog.getByRole('heading', { name: 'Party' })).toBeInTheDocument();
    expect(dialog.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(dialog.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(dialog.getByText('You can see this event but not change it.')).toBeInTheDocument();
  });

  it('asks before deleting, and does nothing when kept', async () => {
    serve({ events: [event(1, { title: 'Dentist', ...day })] });
    const deleted: string[] = [];
    server.use(
      http.delete(`${API}/calendar/events/${uuid(101)}`, ({ request: r }) => {
        deleted.push(new URL(r.url).pathname);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await renderApp(AGENDA);
    const user = userEvent.setup();
    await openCard(user);
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.getByText('Delete this event?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Keep it' }));
    expect(deleted).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }));
    await waitFor(() => expect(deleted).toHaveLength(1));
  });

  it('keeps the dialog open while an event is being saved or deleted', async () => {
    serve({ events: [event(1, { title: 'Dentist', ...day })] });
    const saving = holdRequest();
    const deleting = holdRequest();
    server.use(
      http.patch(`${API}/calendar/events/${uuid(101)}`, async () => {
        await saving.held;
        return HttpResponse.json(event(1));
      }),
      http.delete(`${API}/calendar/events/${uuid(101)}`, async () => {
        await deleting.held;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await renderApp(AGENDA);
    const user = userEvent.setup();
    const dialog = await openCard(user);
    await user.click(dialog.getByRole('button', { name: 'Edit' }));
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await expectDialogLocked(user, 'Cancel');
    saving.release();
    await user.click(await dialog.findByRole('button', { name: 'Delete' }));
    await user.click(dialog.getByRole('button', { name: 'Yes, delete' }));
    await expectDialogLocked(user, 'Keep it');
    deleting.release();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows the error when deleting fails', async () => {
    serve({ events: [event(1, { title: 'Dentist', ...day })] });
    server.use(
      http.delete(`${API}/calendar/events/${uuid(101)}`, () => errorResponse('FORBIDDEN', 403)),
    );
    await renderApp(AGENDA);
    const user = userEvent.setup();
    await openCard(user);
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }));
    expect(await screen.findByText('You are not allowed to do this.')).toBeInTheDocument();
  });
});

describe('repeating events, guests and answers', () => {
  const DAN = uuid(61);
  const day = { startDate: '2030-03-04', endDate: '2030-03-04' };
  const weekly: NonNullable<CalendarEvent['recurrence']> = {
    freq: 'weekly',
    interval: 1,
    weekdays: [],
    until: null,
    count: null,
  };
  const dan = { id: DAN, firstName: 'Dan', lastName: 'Dimitrov' };
  const serveWithPeople = (o: Served = {}) => {
    serve(o);
    server.use(
      http.get(`${API}/org/chart`, () =>
        HttpResponse.json({
          nodes: [
            {
              id: ME,
              firstName: 'Maria',
              lastName: 'Ivanova',
              jobTitle: null,
              managerId: null,
              departmentId: null,
            },
            {
              id: DAN,
              firstName: 'Dan',
              lastName: 'Dimitrov',
              jobTitle: null,
              managerId: null,
              departmentId: null,
            },
            {
              id: uuid(62),
              firstName: 'Eve',
              lastName: 'Evans',
              jobTitle: null,
              managerId: null,
              departmentId: null,
            },
          ],
        }),
      ),
    );
  };
  const openNew = async () => {
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'New event' }));
    return { user, form: within(await screen.findByRole('form', { name: 'New event' })) };
  };

  it('creates a repeating event with a guest', async () => {
    serveWithPeople();
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/calendar/events`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json(event(1), { status: 201 });
      }),
    );
    await renderApp(AGENDA);
    const { user, form } = await openNew();
    await user.type(form.getByLabelText('Title'), 'Sync');
    await setTime(user, form.getByLabelText('Start time'), '09:00');
    await setTime(user, form.getByLabelText('End time'), '09:30');
    await user.click(form.getByRole('button', { name: 'Repeat' }));
    await user.selectOptions(form.getByLabelText('Repeats'), 'weekly');
    await user.clear(form.getByLabelText('Interval in weeks'));
    await user.type(form.getByLabelText('Interval in weeks'), '2');
    await user.click(form.getByRole('checkbox', { name: /Wed/ }));
    await user.selectOptions(form.getByLabelText('Ends'), 'count');
    await user.type(form.getByLabelText('Number of times'), '4');
    await user.type(form.getByLabelText('Invite colleagues (type a name)'), 'dan');
    await user.click(await form.findByRole('button', { name: 'Invite Dan Dimitrov' }));
    expect(form.getByRole('button', { name: 'Remove Dan Dimitrov' })).toBeInTheDocument();
    await user.click(form.getByRole('button', { name: 'Add event' }));
    await waitFor(() =>
      expect(bodies).toEqual([
        {
          scope: 'personal',
          title: 'Sync',
          allDay: false,
          startDate: '2030-03-04',
          endDate: '2030-03-04',
          startTime: '09:00',
          endTime: '09:30',
          recurrence: { freq: 'weekly', interval: 2, weekdays: [2], until: null, count: 4 },
          attendeeIds: [DAN],
        },
      ]),
    );
  });

  it('removes a guest again and checks the repeat fields before sending', async () => {
    serveWithPeople();
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/calendar/events`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json(event(1), { status: 201 });
      }),
    );
    await renderApp(AGENDA);
    const { user, form } = await openNew();
    await user.type(form.getByLabelText('Title'), 'Sync');
    await setTime(user, form.getByLabelText('Start time'), '09:00');
    await setTime(user, form.getByLabelText('End time'), '09:30');
    await user.type(form.getByLabelText('Invite colleagues (type a name)'), 'dan');
    await user.click(await form.findByRole('button', { name: 'Invite Dan Dimitrov' }));
    await user.click(form.getByRole('button', { name: 'Remove Dan Dimitrov' }));
    expect(form.queryByRole('list', { name: 'Guests' })).not.toBeInTheDocument();
    await user.type(form.getByLabelText('Invite colleagues (type a name)'), 'zzz');
    expect(await form.findByText('Nobody found.')).toBeInTheDocument();
    await user.click(form.getByRole('button', { name: 'Repeat' }));
    await user.selectOptions(form.getByLabelText('Repeats'), 'daily');
    await user.clear(form.getByLabelText('Interval in days'));
    await user.type(form.getByLabelText('Interval in days'), '0');
    await user.click(form.getByRole('button', { name: 'Add event' }));
    expect(await form.findByText('Enter a whole number from 1 to 30.')).toBeInTheDocument();
    expect(bodies).toEqual([]);
  });

  it('offers guests only on personal events', async () => {
    serveWithPeople({ teams: [team(TEAM_A, 'Alpha', ME, [ME])] });
    as('manager');
    await renderApp(AGENDA);
    const { user, form } = await openNew();
    expect(form.getByLabelText('Invite colleagues (type a name)')).toBeInTheDocument();
    await user.click(form.getByRole('radio', { name: 'A team' }));
    expect(form.queryByLabelText('Invite colleagues (type a name)')).not.toBeInTheDocument();
    expect(form.queryByRole('button', { name: 'Find a time' })).not.toBeInTheDocument();
  });

  it('shows every occurrence of a series, the repeat, the guests and their answers', async () => {
    const series = {
      recurrence: { ...weekly, interval: 2 },
      attendees: [
        { employee: dan, response: 'accepted' as const },
        {
          employee: { id: uuid(62), firstName: 'Eve', lastName: 'Evans' },
          response: 'needs_action' as const,
        },
      ],
    };
    serveWithPeople({
      events: [
        event(1, { title: 'Sync', ...day, occurrenceDate: '2030-03-04', ...series }),
        event(1, {
          title: 'Sync',
          startDate: '2030-03-18',
          endDate: '2030-03-18',
          occurrenceDate: '2030-03-18',
          ...series,
        }),
      ],
    });
    await renderApp('/calendar?view=agenda&date=2030-03-04');
    expect(await screen.findAllByText('Sync')).toHaveLength(2);
    expect(screen.getAllByText('Repeats every 2 weeks')).toHaveLength(2);
    const dialog = await openCard(userEvent.setup());
    expect(dialog.getByText('Repeats every 2 weeks')).toBeInTheDocument();
    expect(dialog.getByText('Dan Dimitrov · Accepted')).toBeInTheDocument();
    expect(dialog.getByText('Eve Evans · No answer yet')).toBeInTheDocument();
  });

  it('lets a guest answer, and offers no editing', async () => {
    serveWithPeople({
      events: [
        event(1, {
          title: 'Lunch',
          ...day,
          scope: 'personal',
          canEdit: false,
          isOrganizer: false,
          owner: dan,
          myResponse: 'needs_action',
          attendees: [
            {
              employee: { id: ME, firstName: 'Maria', lastName: 'Ivanova' },
              response: 'needs_action',
            },
          ],
        }),
      ],
    });
    const answers: unknown[] = [];
    server.use(
      http.put(`${API}/calendar/events/${uuid(101)}/response`, async ({ request: r }) => {
        answers.push(await r.json());
        return HttpResponse.json(event(1));
      }),
    );
    await renderApp(AGENDA);
    const user = userEvent.setup();
    const dialog = await openCard(user);
    expect(dialog.getByText('Organizer: Dan Dimitrov')).toBeInTheDocument();
    expect(dialog.getByText('Your answer: No answer yet')).toBeInTheDocument();
    expect(dialog.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Decline' }));
    await waitFor(() => expect(answers).toEqual([{ response: 'declined' }]));
  });

  it('marks the current answer and shows the error when answering fails', async () => {
    serveWithPeople({
      events: [
        event(1, {
          title: 'Lunch',
          ...day,
          canEdit: false,
          isOrganizer: false,
          owner: dan,
          myResponse: 'accepted',
        }),
      ],
    });
    server.use(
      http.put(`${API}/calendar/events/${uuid(101)}/response`, () =>
        errorResponse('NOT_FOUND', 404),
      ),
    );
    await renderApp(AGENDA);
    const user = userEvent.setup();
    await openCard(user);
    const accept = await screen.findByRole('button', { name: 'Accept' });
    expect(accept).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Maybe' })).toHaveAttribute('aria-pressed', 'false');
    await user.click(screen.getByRole('button', { name: 'Maybe' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('does not show answer buttons to the organizer', async () => {
    serveWithPeople({ events: [event(1, { title: 'Mine', ...day })] });
    await renderApp(AGENDA);
    await screen.findByText('Mine');
    const dialog = await openCard(userEvent.setup());
    expect(dialog.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
  });

  describe('reminders', () => {
    it('sends the chosen reminder with a new event', async () => {
      serveWithPeople();
      const bodies: unknown[] = [];
      server.use(
        http.post(`${API}/calendar/events`, async ({ request: r }) => {
          bodies.push(await r.json());
          return HttpResponse.json(event(1), { status: 201 });
        }),
      );
      await renderApp(AGENDA);
      const { user, form } = await openNew();
      await user.type(form.getByLabelText('Title'), 'Sync');
      await setTime(user, form.getByLabelText('Start time'), '09:00');
      await setTime(user, form.getByLabelText('End time'), '09:30');
      await user.click(form.getByRole('button', { name: 'Reminder' }));
      expect(form.getByLabelText('Reminder')).toHaveFocus();
      expect(form.getByLabelText('Reminder')).toHaveValue('');
      await user.selectOptions(form.getByLabelText('Reminder'), '1 day before');
      await user.click(form.getByRole('button', { name: 'Add event' }));
      await waitFor(() => expect(bodies).toHaveLength(1));
      expect(bodies[0]).toMatchObject({ reminderMinutes: 1440 });
    });

    it('leaves the focus on the scope when the reminder comes back with it', async () => {
      serveWithPeople({ teams: [] });
      as('hr');
      await renderApp(AGENDA);
      const { user, form } = await openNew();
      await user.click(form.getByRole('button', { name: 'Reminder' }));
      expect(form.getByLabelText('Reminder')).toHaveFocus();
      const scopes = form.getAllByRole('radio');
      await user.click(form.getByRole('radio', { name: 'Everybody' }));
      expect(form.queryByLabelText('Reminder')).not.toBeInTheDocument();
      await user.click(scopes[0]!);
      expect(form.getByLabelText('Reminder')).toBeInTheDocument();
      expect(scopes[0]).toHaveFocus();
    });

    it('sends no reminder by default, and offers none for company events', async () => {
      serveWithPeople({ teams: [] });
      as('hr');
      const bodies: unknown[] = [];
      server.use(
        http.post(`${API}/calendar/events`, async ({ request: r }) => {
          bodies.push(await r.json());
          return HttpResponse.json(event(1), { status: 201 });
        }),
      );
      await renderApp(AGENDA);
      const { user, form } = await openNew();
      await user.type(form.getByLabelText('Title'), 'Plain');
      await setTime(user, form.getByLabelText('Start time'), '09:00');
      await setTime(user, form.getByLabelText('End time'), '09:30');
      await user.click(form.getByRole('button', { name: 'Add event' }));
      await waitFor(() => expect(bodies).toHaveLength(1));
      expect(bodies[0]).not.toHaveProperty('reminderMinutes');
      await user.click(await screen.findByRole('button', { name: 'New event' }));
      const again = within(await screen.findByRole('form', { name: 'New event' }));
      await user.click(again.getByRole('radio', { name: 'Everybody' }));
      expect(again.queryByRole('button', { name: 'Reminder' })).not.toBeInTheDocument();
      expect(again.queryByLabelText('Reminder')).not.toBeInTheDocument();
    });

    it('shows the reminder on the event, changes it and removes it', async () => {
      serveWithPeople({ events: [event(1, { title: 'Dentist', ...day, reminderMinutes: 60 })] });
      const bodies: unknown[] = [];
      server.use(
        http.patch(`${API}/calendar/events/${uuid(101)}`, async ({ request: r }) => {
          bodies.push(await r.json());
          return HttpResponse.json(event(1));
        }),
      );
      await renderApp(AGENDA);
      expect(await screen.findByText('Reminder: 1 hour before')).toBeInTheDocument();
      const user = userEvent.setup();
      await openCard(user);
      await user.click(screen.getByRole('button', { name: 'Edit' }));
      const form = within(screen.getByRole('form', { name: 'Change event' }));
      expect(form.getByLabelText('Reminder')).toHaveValue('60');
      await user.click(form.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(bodies).toHaveLength(1));
      expect(bodies[0]).not.toHaveProperty('reminderMinutes');
      await user.click(await screen.findByRole('button', { name: 'Edit' }));
      const again = within(await screen.findByRole('form', { name: 'Change event' }));
      await user.selectOptions(again.getByLabelText('Reminder'), 'No reminder');
      await user.click(again.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(bodies).toHaveLength(2));
      expect(bodies[1]).toMatchObject({ reminderMinutes: null });
    });

    it('is shown in German and Bulgarian', async () => {
      serveWithPeople({ events: [event(1, { title: 'X', ...day, reminderMinutes: 1440 })] });
      await initTestI18n('de');
      const { unmount } = await renderApp(AGENDA);
      expect(await screen.findByText('Erinnerung: 1 Tag vorher')).toBeInTheDocument();
      unmount();
      await initTestI18n('bg');
      await renderApp(AGENDA);
      expect(await screen.findByText('Напомняне: 1 ден преди')).toBeInTheDocument();
    });
  });

  describe('editing and deleting a series', () => {
    const occurrence = event(1, {
      title: 'Sync',
      ...day,
      occurrenceDate: '2030-03-04',
      recurrence: weekly,
    });
    const capture = () => {
      const calls: { url: URL; body?: unknown }[] = [];
      server.use(
        http.patch(`${API}/calendar/events/${uuid(101)}`, async ({ request: r }) => {
          calls.push({ url: new URL(r.url), body: await r.json() });
          return HttpResponse.json(event(1));
        }),
        http.delete(`${API}/calendar/events/${uuid(101)}`, ({ request: r }) => {
          calls.push({ url: new URL(r.url) });
          return new HttpResponse(null, { status: 204 });
        }),
      );
      return calls;
    };

    it('changes only this occurrence, without sending the rule', async () => {
      serveWithPeople({ events: [occurrence] });
      const calls = capture();
      await renderApp(AGENDA);
      const user = userEvent.setup();
      await openCard(user);
      await user.click(screen.getByRole('button', { name: 'Edit' }));
      const form = within(screen.getByRole('form', { name: 'Change event' }));
      expect(form.getByRole('radio', { name: 'All events' })).toBeChecked();
      await user.click(form.getByRole('radio', { name: 'This event only' }));
      expect(form.queryByLabelText('Repeats')).not.toBeInTheDocument();
      await user.clear(form.getByLabelText('Title'));
      await user.type(form.getByLabelText('Title'), 'Sync (moved)');
      await user.click(form.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(calls).toHaveLength(1));
      expect(calls[0]!.url.search).toBe('?mode=this&occurrence=2030-03-04');
      expect(calls[0]!.body).toMatchObject({ title: 'Sync (moved)' });
      expect(calls[0]!.body).not.toHaveProperty('recurrence');
    });

    it('sends no scope for the whole series and keeps an unchanged rule out of the request', async () => {
      serveWithPeople({ events: [occurrence] });
      const calls = capture();
      await renderApp(AGENDA);
      const user = userEvent.setup();
      await openCard(user);
      await user.click(screen.getByRole('button', { name: 'Edit' }));
      const form = within(screen.getByRole('form', { name: 'Change event' }));
      expect(form.getByLabelText('Repeats')).toHaveValue('weekly');
      await user.click(form.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(calls).toHaveLength(1));
      expect(calls[0]!.url.search).toBe('');
      expect(calls[0]!.body).not.toHaveProperty('recurrence');
      expect(calls[0]!.body).not.toHaveProperty('attendeeIds');
    });

    it('stops a series from repeating by sending null', async () => {
      serveWithPeople({ events: [occurrence] });
      const calls = capture();
      await renderApp(AGENDA);
      const user = userEvent.setup();
      await openCard(user);
      await user.click(screen.getByRole('button', { name: 'Edit' }));
      const form = within(screen.getByRole('form', { name: 'Change event' }));
      await user.selectOptions(form.getByLabelText('Repeats'), 'none');
      await user.click(form.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(calls).toHaveLength(1));
      expect(calls[0]!.body).toMatchObject({ recurrence: null });
    });

    it('asks which events to delete and sends the chosen scope', async () => {
      serveWithPeople({ events: [occurrence] });
      const calls = capture();
      await renderApp(AGENDA);
      const user = userEvent.setup();
      await openCard(user);
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      await user.click(screen.getByRole('radio', { name: 'This and the following events' }));
      await user.click(screen.getByRole('button', { name: 'Yes, delete' }));
      await waitFor(() => expect(calls).toHaveLength(1));
      expect(calls[0]!.url.search).toBe('?mode=following&occurrence=2030-03-04');
    });

    it('does not ask for a scope when the event does not repeat', async () => {
      serveWithPeople({ events: [event(1, { title: 'Once', ...day })] });
      const calls = capture();
      await renderApp(AGENDA);
      const user = userEvent.setup();
      await openCard(user);
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      expect(screen.queryByRole('radio')).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Yes, delete' }));
      await waitFor(() => expect(calls).toHaveLength(1));
      expect(calls[0]!.url.search).toBe('');
    });

    it('does not let a guest change the guest list of an event they do not organize', async () => {
      serveWithPeople({
        events: [
          event(1, { title: 'Theirs', ...day, canEdit: true, isOrganizer: false, owner: dan }),
        ],
      });
      await renderApp(AGENDA);
      const user = userEvent.setup();
      await openCard(user);
      await user.click(screen.getByRole('button', { name: 'Edit' }));
      const form = within(screen.getByRole('form', { name: 'Change event' }));
      expect(form.queryByLabelText('Invite colleagues (type a name)')).not.toBeInTheDocument();
    });
  });

  describe('finding a time', () => {
    it('suggests times for you and the guests and fills the form from the chosen one', async () => {
      serveWithPeople();
      const asked: unknown[] = [];
      server.use(
        http.post(`${API}/calendar/find-time`, async ({ request: r }) => {
          asked.push(await r.json());
          return HttpResponse.json({
            slots: [
              { date: '2030-03-05', startTime: '10:00', endTime: '11:00' },
              { date: '2030-03-06', startTime: '14:30', endTime: '15:30' },
            ],
          });
        }),
      );
      await renderApp(AGENDA);
      const { user, form } = await openNew();
      await user.type(form.getByLabelText('Invite colleagues (type a name)'), 'dan');
      await user.click(await form.findByRole('button', { name: 'Invite Dan Dimitrov' }));
      await user.click(form.getByRole('button', { name: 'Find a time' }));
      await user.selectOptions(form.getByLabelText('Length'), '90');
      await user.click(form.getByRole('button', { name: 'Search' }));
      await waitFor(() =>
        expect(asked).toEqual([
          { employeeIds: [ME, DAN], from: '2030-03-04', to: '2030-03-10', durationMinutes: 90 },
        ]),
      );
      const list = await form.findByRole('list', { name: 'Suggested times' });
      expect(within(list).getAllByRole('button')).toHaveLength(2);
      await user.click(within(list).getByRole('button', { name: /14:30–15:30/ }));
      expect(form.getByLabelText('Start date')).toHaveValue('2030-03-06');
      expect(form.queryByRole('list', { name: 'Suggested times' })).not.toBeInTheDocument();
      expect(form.getByLabelText('Start time')).toHaveValue('14:30');
      expect(form.getByLabelText('End time')).toHaveValue('15:30');
    });

    it('says when nobody is free, and shows an error when the search fails', async () => {
      serveWithPeople();
      server.use(http.post(`${API}/calendar/find-time`, () => HttpResponse.json({ slots: [] })));
      await renderApp(AGENDA);
      const { user, form } = await openNew();
      await user.click(form.getByRole('button', { name: 'Find a time' }));
      await user.click(form.getByRole('button', { name: 'Search' }));
      expect(await form.findByText(/Nobody is free in this period/)).toBeInTheDocument();
      server.use(http.post(`${API}/calendar/find-time`, () => errorResponse('FORBIDDEN', 403)));
      await user.click(form.getByRole('button', { name: 'Search' }));
      expect(await form.findByText('You are not allowed to do this.')).toBeInTheDocument();
    });
  });

  it('is available in German and Bulgarian', async () => {
    serveWithPeople({
      events: [
        event(1, {
          title: 'Sync',
          ...day,
          recurrence: { ...weekly, interval: 2 },
          canEdit: false,
          isOrganizer: false,
          owner: dan,
          myResponse: 'needs_action',
        }),
      ],
    });
    await initTestI18n('de');
    const { unmount } = await renderApp(AGENDA);
    expect(await screen.findByText('Wiederholt sich alle 2 Wochen')).toBeInTheDocument();
    const de = await openCard(userEvent.setup());
    expect(de.getByRole('button', { name: 'Zusagen' })).toBeInTheDocument();
    expect(de.getByText('Sie können diesen Termin sehen, aber nicht ändern.')).toBeInTheDocument();
    unmount();
    await initTestI18n('bg');
    await renderApp(AGENDA);
    expect(await screen.findByText('Повтаря се на всеки 2 седмици')).toBeInTheDocument();
    const bg = await openCard(userEvent.setup());
    expect(bg.getByRole('button', { name: 'Приемам' })).toBeInTheDocument();
  });
});

describe('loading problems', () => {
  it('shows the API error when events cannot be loaded', async () => {
    serve();
    server.use(http.get(`${API}/calendar/events`, () => errorResponse('INTERNAL_ERROR', 500)));
    await renderApp(AGENDA);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
