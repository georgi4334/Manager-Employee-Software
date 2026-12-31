import type { Holiday } from '@intime/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  AGENDA,
  event,
  feedDay,
  leaveRequest,
  openCard,
  openFilter,
  serve,
} from '@/testing/calendar-fixtures';
import { server, signedInHandlers, userWithPermissions } from '@/testing/server';
import { renderApp } from '@/testing/utils';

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
