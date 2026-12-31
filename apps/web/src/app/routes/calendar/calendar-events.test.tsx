import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  AGENDA,
  event,
  MARCH,
  openCard,
  serve,
  setTime,
  signInAs,
  team,
  TEAM_A,
  TEAM_B,
  wideScreen,
} from '@/testing/calendar-fixtures';
import { ME, uuid } from '@/testing/person-fixtures';
import { API, errorResponse, server } from '@/testing/server';
import { expectDialogLocked, holdRequest, renderApp } from '@/testing/utils';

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
    signInAs('manager');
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
    signInAs('manager');
    serve();
    const second = await renderApp(AGENDA);
    expect(await scopes()).toEqual(['Me and guests', 'A team']);
    second.unmount();
    signInAs('hr');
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
    signInAs('manager');
    serve({ teams });
    const first = await renderApp(AGENDA);
    expect(await options()).toEqual(['—', 'Alpha']);
    first.unmount();
    signInAs('hr');
    serve({ teams });
    await renderApp(AGENDA);
    expect(await options()).toEqual(['—', 'Alpha', 'Beta']);
  });

  it('requires a team for a team event and sends it', async () => {
    signInAs('hr');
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
