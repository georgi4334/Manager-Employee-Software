import type { CalendarEvent } from '@intime/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  AGENDA,
  event,
  feedDay,
  leaveRequest,
  MARCH,
  openFilter,
  serve,
  setTime,
  signInAs,
  wideScreen,
} from '@/testing/calendar-fixtures';
import { initTestI18n } from '@/testing/i18n';
import { uuid } from '@/testing/person-fixtures';
import {
  API,
  errorResponse,
  server,
  signedInHandlers,
  userWithPermissions,
} from '@/testing/server';
import { renderApp } from '@/testing/utils';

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
    signInAs('hr');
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

describe('loading problems', () => {
  it('shows the API error when events cannot be loaded', async () => {
    serve();
    server.use(http.get(`${API}/calendar/events`, () => errorResponse('INTERNAL_ERROR', 500)));
    await renderApp(AGENDA);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
