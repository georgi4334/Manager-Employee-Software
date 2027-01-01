import type { OneOnOneCalendarItem } from '@intime/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  AGENDA,
  MARCH,
  event,
  openCard,
  openFilter,
  serve,
  signInAs,
  wideScreen,
} from '@/testing/calendar-fixtures';
import { initTestI18n } from '@/testing/i18n';
import { EVE, MIA, detail, people } from '@/testing/meeting-fixtures';
import { uuid } from '@/testing/person-fixtures';
import {
  API,
  errorResponse,
  server,
  signedInHandlers,
  userWithPermissions,
} from '@/testing/server';
import { renderApp } from '@/testing/utils';

const meeting = (n: number, o: Partial<OneOnOneCalendarItem> = {}): OneOnOneCalendarItem => ({
  id: uuid(500 + n),
  other: EVE,
  startDate: '2030-03-04',
  startTime: '11:00',
  endDate: '2030-03-04',
  endTime: '11:30',
  status: 'scheduled',
  repeatWeeks: null,
  ...o,
});

function serveMeetings(items: OneOnOneCalendarItem[], who = people([])) {
  const calls = { calendar: [] as URL[], post: [] as unknown[] };
  server.use(
    http.get(`${API}/one-on-ones/calendar`, ({ request }) => {
      calls.calendar.push(new URL(request.url));
      return HttpResponse.json({ items });
    }),
    http.get(`${API}/one-on-ones/people`, () => HttpResponse.json(who)),
    http.post(`${API}/one-on-ones`, async ({ request }) => {
      calls.post.push(await request.json());
      return HttpResponse.json(detail(9), { status: 201 });
    }),
  );
  return calls;
}

describe('1:1s in the calendar', () => {
  it('stand among the events by time, and open with a link to the meeting', async () => {
    serve({
      events: [
        event(1, { title: 'Stand-up', startDate: '2030-03-04', endDate: '2030-03-04' }),
        event(2, {
          title: 'Lunch talk',
          startDate: '2030-03-04',
          endDate: '2030-03-04',
          startTime: '12:00',
          endTime: '13:00',
        }),
      ],
    });
    const calls = serveMeetings([meeting(1, { repeatWeeks: 2 })]);
    await renderApp(AGENDA);
    const row = await screen.findByText('1:1 with Eve Eng');
    const rows = within(row.closest('ul')!).getAllByRole('button');
    expect(rows.map((r) => r.textContent)).toEqual(['Stand-up', '1:1 with Eve Eng', 'Lunch talk']);
    expect(Object.fromEntries(calls.calendar[0]!.searchParams)).toEqual({
      from: '2030-03-04',
      to: expect.stringMatching(/^2030-\d{2}-\d{2}$/),
    });
    const user = userEvent.setup();
    const dialog = await openCard(user, '1:1 with Eve Eng');
    expect(dialog.getAllByText('1:1 meetings')).toHaveLength(2); // the kind, and the link
    expect(dialog.getByText('11:00 – 11:30')).toBeInTheDocument();
    expect(dialog.getByText('Repeats every 2 weeks')).toBeInTheDocument();
    expect(dialog.getByText('Only the two of you see this.')).toBeInTheDocument();
    expect(dialog.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(dialog.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(dialog.getByRole('link', { name: 'Open 1:1 meetings › Eve Eng' })).toHaveAttribute(
      'href',
      `/one-on-ones/${uuid(501)}`,
    );
  });

  it('are in the month and in the day beside it', async () => {
    const restore = wideScreen();
    try {
      serve();
      serveMeetings([meeting(1, { startDate: '2030-03-10', endDate: '2030-03-10' })]);
      await renderApp(MARCH);
      const day = await screen.findByRole('gridcell', { name: /10 March 2030, 1 entry/ });
      expect(within(day).getByRole('button', { name: '1:1 with Eve Eng' })).toBeInTheDocument();
      const panel = within(screen.getByRole('region', { name: 'Sunday, 10 March 2030' }));
      expect(panel.getByText('1:1 meetings')).toBeInTheDocument();
      expect(panel.queryByText(/Repeats/)).not.toBeInTheDocument();
    } finally {
      restore();
    }
  });

  it('have their own switch in the filter, and are not asked for while it is off', async () => {
    serve();
    const calls = serveMeetings([meeting(1)]);
    await renderApp(AGENDA);
    await screen.findByText('1:1 with Eve Eng');
    const user = userEvent.setup();
    await openFilter(user);
    await user.click(screen.getByRole('checkbox', { name: '1:1 meetings' }));
    expect(screen.queryByText('1:1 with Eve Eng')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Filter/ })).toHaveTextContent('1 hidden');
    const before = calls.calendar.length;
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await new Promise((done) => setTimeout(done, 50));
    expect(calls.calendar).toHaveLength(before);
  });

  it('are left out without the permission: no switch, no request, no choice', async () => {
    server.use(...signedInHandlers(userWithPermissions({ 'calendar.manage_own': 'own' })));
    serve();
    const calls = serveMeetings([meeting(1)], people([{ relation: 'manager', p: MIA }]));
    await renderApp(AGENDA);
    const user = userEvent.setup();
    await openFilter(user);
    expect(screen.getByRole('checkbox', { name: 'My events' })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: '1:1 meetings' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'New event' }));
    expect(screen.queryByRole('radio', { name: '1:1' })).not.toBeInTheDocument();
    expect(calls.calendar).toEqual([]);
  });

  it('say so when they cannot be read, and the events stay', async () => {
    serve({
      events: [event(1, { title: 'Stand-up', startDate: '2030-03-04', endDate: '2030-03-04' })],
    });
    server.use(http.get(`${API}/one-on-ones/calendar`, () => errorResponse('INTERNAL_ERROR', 500)));
    await renderApp(AGENDA);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Stand-up')).toBeInTheDocument();
  });
});

describe('scheduling a 1:1 from the calendar', () => {
  const both = people([
    { relation: 'manager', p: MIA },
    { relation: 'report', p: EVE },
  ]);

  it('is a choice under "New event", starts on the picked day and stays in the calendar', async () => {
    signInAs('manager');
    serve();
    const calls = serveMeetings([], both);
    await renderApp('/calendar?view=month&date=2030-03-10&day=2030-03-12');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'New event' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'New event' }));
    expect(await dialog.findByRole('radio', { name: 'Event' })).toBeChecked();
    expect(dialog.getByLabelText('Title')).toHaveFocus();
    await user.click(dialog.getByText('1:1'));
    expect(screen.getByRole('dialog', { name: 'Schedule a 1:1' })).toBeInTheDocument();
    expect(dialog.queryByLabelText('Title')).not.toBeInTheDocument();
    expect(dialog.getByLabelText('Date')).toHaveValue('2030-03-12');
    await user.selectOptions(dialog.getByLabelText('With'), EVE.id);
    await user.clear(dialog.getByLabelText('Time'));
    await user.type(dialog.getByLabelText('Time'), '14:00');
    await user.click(dialog.getByText('Every 2 weeks'));
    const reads = calls.calendar.length;
    await user.click(dialog.getByRole('button', { name: 'Schedule' }));
    await waitFor(() =>
      expect(calls.post).toEqual([
        {
          employeeId: EVE.id,
          date: '2030-03-12',
          time: '14:00',
          durationMinutes: 30,
          repeatWeeks: 2,
        },
      ]),
    );
    expect(await screen.findByText('1:1 scheduled.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Calendar' })).toBeInTheDocument();
    await waitFor(() => expect(calls.calendar.length).toBeGreaterThan(reads)); // shown at once
  });

  it('is offered only when there is somebody to meet', async () => {
    serve();
    serveMeetings([]);
    await renderApp(AGENDA);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'New event' }));
    expect(await screen.findByLabelText('Title')).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: '1:1' })).not.toBeInTheDocument();
  });

  it('starts with an event every time it is opened', async () => {
    serve();
    serveMeetings([], both);
    await renderApp(AGENDA);
    const user = userEvent.setup();
    const button = await screen.findByRole('button', { name: 'New event' });
    await user.click(button);
    await user.click(await screen.findByText('1:1'));
    expect(screen.getByRole('dialog', { name: 'Schedule a 1:1' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(button);
    expect(screen.getByRole('dialog', { name: 'New event' })).toBeInTheDocument();
  });

  it('speaks German and Bulgarian', async () => {
    serve();
    serveMeetings([meeting(1)], both);
    await initTestI18n('de');
    const { unmount } = await renderApp(AGENDA);
    expect(
      (await openCard(userEvent.setup(), '1:1 mit Eve Eng')).getByText('Nur Sie beide sehen das.'),
    ).toBeInTheDocument();
    unmount();
    await initTestI18n('bg');
    await renderApp(AGENDA);
    expect(
      (await openCard(userEvent.setup(), '1:1 с Eve Eng')).getByText(
        'Само вие двамата виждате това.',
      ),
    ).toBeInTheDocument();
  });
});
