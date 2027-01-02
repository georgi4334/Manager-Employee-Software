import type { CalendarLink, CalendarLinkList } from '@intime/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { AGENDA, serve } from '@/testing/calendar-fixtures';
import { initTestI18n } from '@/testing/i18n';
import { uuid } from '@/testing/person-fixtures';
import {
  API,
  errorResponse,
  server,
  signedInHandlers,
  userWithPermissions,
} from '@/testing/server';
import { expectDialogLocked, holdRequest, renderApp } from '@/testing/utils';

const ADDRESS = `https://intime.test/api/v1/calendar/feed/${'s'.repeat(43)}.ics`;

const link = (n: number, o: Partial<CalendarLink> = {}): CalendarLink => ({
  id: uuid(300 + n),
  kind: 'google',
  parts: ['events', 'leave', 'meetings', 'days_off'],
  createdAt: '2030-01-02T08:00:00.000Z',
  lastReadAt: null,
  ...o,
});

/** Answers like the API: a list that changes, and the address in the answer to a new one only. */
function serveLinks(items: CalendarLink[] = [], enabled = true) {
  serve();
  let state: CalendarLinkList = { enabled, items };
  const sent: unknown[] = [];
  server.use(
    http.get(`${API}/calendar/links`, () => HttpResponse.json(state)),
    http.post(`${API}/calendar/links`, async ({ request }) => {
      const body = (await request.json()) as Pick<CalendarLink, 'kind' | 'parts'>;
      sent.push(body);
      const created = link(50, body);
      state = { ...state, items: [...state.items, created] };
      return HttpResponse.json({ link: created, address: ADDRESS }, { status: 201 });
    }),
    http.patch(`${API}/calendar/links/:id`, async ({ request, params }) => {
      const body = (await request.json()) as Pick<CalendarLink, 'parts'>;
      sent.push({ id: params.id, ...body });
      const changed = { ...state.items.find((item) => item.id === params.id)!, ...body };
      state = { ...state, items: state.items.map((i) => (i.id === changed.id ? changed : i)) };
      return HttpResponse.json(changed);
    }),
    http.delete(`${API}/calendar/links/:id`, ({ params }) => {
      sent.push({ ended: params.id });
      state = { ...state, items: state.items.filter((item) => item.id !== params.id) };
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return sent;
}

const dialog = (name: string) => screen.findByRole('dialog', { name });
const open = async (page = AGENDA) => {
  const user = userEvent.setup();
  const { client } = await renderApp(page);
  await user.click(await screen.findByRole('button', { name: 'Connect your calendar' }));
  return { user, client, list: within(await dialog('Your calendar elsewhere')) };
};

describe('connecting a calendar', () => {
  it('asks what should be there, shows the address once and forgets it', async () => {
    const sent = serveLinks();
    const { user, client, list } = await open();
    await user.click(await list.findByRole('button', { name: 'Google Calendar' }));
    const form = within(await dialog('Connect Google Calendar'));
    for (const part of ['Events', 'My leave', '1:1 meetings', 'Company days off'])
      expect(form.getByRole('switch', { name: part })).toBeChecked();
    expect(form.getByText('Titles, times and places are copied to Google.')).toBeInTheDocument();
    await user.click(form.getByRole('switch', { name: '1:1 meetings' }));
    await user.click(form.getByRole('button', { name: 'Create address' }));

    const shown = within(await dialog('Google Calendar'));
    expect(shown.getByLabelText('Your private address')).toHaveValue(ADDRESS);
    expect(shown.getByText('Anyone with this address can read your calendar.')).toBeInTheDocument();
    expect(shown.getAllByRole('listitem')).toHaveLength(3);
    expect(sent).toEqual([{ kind: 'google', parts: ['events', 'leave', 'days_off'] }]);

    await user.click(shown.getByRole('button', { name: 'Copy' }));
    expect(await shown.findByText('Copied.')).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe(ADDRESS);
    await user.click(shown.getByRole('button', { name: 'Done' }));

    const after = within(await dialog('Your calendar elsewhere'));
    expect(await after.findByText('Not read yet')).toBeInTheDocument();
    expect(screen.queryByDisplayValue(ADDRESS)).not.toBeInTheDocument();
    const kept = [
      { ...localStorage, ...sessionStorage },
      client
        .getQueryCache()
        .getAll()
        .map((query) => query.state.data),
      client
        .getMutationCache()
        .getAll()
        .map((mutation) => mutation.state.data),
    ];
    expect(JSON.stringify(kept)).not.toContain('/calendar/feed/');
  });

  it('forgets the address when the dialog is closed, also for the next opening', async () => {
    serveLinks();
    const { user, list } = await open();
    await user.click(await list.findByRole('button', { name: 'Outlook' }));
    await user.click(await screen.findByRole('button', { name: 'Create address' }));
    expect(await screen.findByDisplayValue(ADDRESS)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Close' })).toBeEnabled());
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const button = screen.getByRole('button', { name: 'Connect your calendar' });
    expect(button).toHaveFocus();
    await user.click(button);
    expect(await dialog('Your calendar elsewhere')).toBeInTheDocument();
    expect(screen.queryByDisplayValue(ADDRESS)).not.toBeInTheDocument();
  });

  it('selects the address when copying is not allowed', async () => {
    serveLinks();
    const { user, list } = await open();
    await user.click(await list.findByRole('button', { name: 'Another calendar' }));
    await user.click(await screen.findByRole('button', { name: 'Create address' }));
    const box = await screen.findByDisplayValue<HTMLInputElement>(ADDRESS);
    const refused = vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('no'));
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByText(/please copy it yourself/)).toBeInTheDocument();
    expect(box.selectionEnd).toBe(ADDRESS.length);
    refused.mockRestore();
  });

  it('needs at least one part', async () => {
    const sent = serveLinks();
    const { user, list } = await open();
    await user.click(await list.findByRole('button', { name: 'iPhone or Mac' }));
    const form = within(await dialog('Connect iPhone or Mac'));
    for (const part of form.getAllByRole('switch')) await user.click(part);
    await user.click(form.getByRole('button', { name: 'Create address' }));
    expect(form.getByRole('alert')).toHaveTextContent('Pick at least one.');
    await user.click(form.getByRole('switch', { name: 'My leave' }));
    expect(form.queryByRole('alert')).not.toBeInTheDocument();
    await user.click(form.getByRole('button', { name: 'Create address' }));
    await screen.findByDisplayValue(ADDRESS);
    expect(sent).toEqual([{ kind: 'apple', parts: ['leave'] }]);
  });

  it('offers only parts the person has', async () => {
    serveLinks();
    server.use(...signedInHandlers(userWithPermissions({ 'calendar.manage_own': 'own' })));
    const { user, list } = await open();
    await user.click(await list.findByRole('button', { name: 'Google Calendar' }));
    const form = within(await dialog('Connect Google Calendar'));
    expect(form.getAllByRole('switch')).toHaveLength(2);
    expect(form.getByRole('switch', { name: 'Events' })).toBeInTheDocument();
    expect(form.getByRole('switch', { name: 'Company days off' })).toBeInTheDocument();
  });

  it('stays open while the address is made, and says when it was refused', async () => {
    serveLinks();
    const { held, release } = holdRequest();
    server.use(
      http.post(`${API}/calendar/links`, async () => {
        await held;
        return errorResponse('CONFLICT', 409, { params: { field: 'limit' } });
      }),
    );
    const { user, list } = await open();
    await user.click(await list.findByRole('button', { name: 'Google Calendar' }));
    await user.click(await screen.findByRole('button', { name: 'Create address' }));
    await expectDialogLocked(user, 'Cancel');
    release();
    expect(await screen.findByRole('alert')).toHaveTextContent(/You have 5 calendars connected/);
  });
});

describe('connected calendars', () => {
  it('says when each one was read, and tells two of a kind apart', async () => {
    serveLinks([
      link(1, { lastReadAt: new Date().toISOString() }),
      link(2, { lastReadAt: '2030-02-03T10:12:00.000Z', createdAt: '2030-01-20T08:00:00.000Z' }),
      link(3, { kind: 'apple' }),
    ]);
    const { list } = await open();
    const rows = within(await list.findByRole('list', { name: 'Connected calendars' }));
    const [first, second, third] = rows.getAllByRole('listitem');
    expect(first).toHaveTextContent(/Read today, \d/);
    expect(second).toHaveTextContent('Last read on 3 Feb 2030');
    expect(second).toHaveTextContent('Connected on 20 Jan 2030');
    expect(third).toHaveTextContent('Not read yet');
    expect(third).not.toHaveTextContent('Connected on');
  });

  it('changes what one shows without a new address', async () => {
    const sent = serveLinks([link(1, { parts: ['events', 'leave'] })]);
    const { user, list } = await open();
    await user.click(await list.findByRole('button', { name: 'Change Google Calendar' }));
    const form = within(await dialog('Google Calendar'));
    expect(form.getByRole('switch', { name: 'My leave' })).toBeChecked();
    expect(form.getByRole('switch', { name: '1:1 meetings' })).not.toBeChecked();
    await user.click(form.getByRole('switch', { name: 'My leave' }));
    await user.click(form.getByRole('button', { name: 'Save' }));
    expect(await dialog('Your calendar elsewhere')).toBeInTheDocument();
    expect(sent).toEqual([{ id: uuid(301), parts: ['events'] }]);
  });

  it('asks before one is disconnected', async () => {
    const sent = serveLinks([link(1)]);
    const { user, list } = await open();
    await user.click(await list.findByRole('button', { name: 'Disconnect Google Calendar' }));
    const question = within(await dialog('Disconnect Google Calendar?'));
    await user.click(question.getByRole('button', { name: 'Keep' }));
    expect(sent).toEqual([]);
    await user.click(await screen.findByRole('button', { name: 'Disconnect Google Calendar' }));
    await user.click(await screen.findByRole('button', { name: 'Disconnect' }));
    const after = within(await dialog('Your calendar elsewhere'));
    await waitFor(() => expect(after.queryByRole('listitem')).not.toBeInTheDocument());
    expect(sent).toEqual([{ ended: uuid(301) }]);
  });

  it('goes back to the list when it was disconnected somewhere else, and stays for any other refusal', async () => {
    serveLinks([link(1)]);
    const { user, list } = await open();
    await user.click(await list.findByRole('button', { name: 'Disconnect Google Calendar' }));
    server.use(
      http.delete(`${API}/calendar/links/:id`, () => errorResponse('INTERNAL', 500), {
        once: true,
      }),
    );
    await user.click(await screen.findByRole('button', { name: 'Disconnect' }));
    const question = within(await dialog('Disconnect Google Calendar?'));
    expect(await question.findByRole('alert')).toBeInTheDocument();

    server.use(
      http.get(`${API}/calendar/links`, () => HttpResponse.json({ enabled: true, items: [] })),
      http.delete(`${API}/calendar/links/:id`, () => errorResponse('NOT_FOUND', 404)),
    );
    await user.click(question.getByRole('button', { name: 'Disconnect' }));
    const after = within(await dialog('Your calendar elsewhere'));
    await waitFor(() => expect(after.queryByRole('listitem')).not.toBeInTheDocument());
    expect(after.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('offers no sixth one', async () => {
    serveLinks([1, 2, 3, 4, 5].map((n) => link(n)));
    const { list } = await open();
    expect(await list.findByText(/You have 5 calendars connected/)).toBeInTheDocument();
    expect(list.queryByRole('button', { name: 'Outlook' })).not.toBeInTheDocument();
  });

  it('can still be ended when the company has switched links off, but not added', async () => {
    serveLinks([link(1)], false);
    const { list } = await open();
    expect(await list.findByText('Your company has switched calendar links off.')).toBeVisible();
    expect(list.queryByText('Add a calendar')).not.toBeInTheDocument();
    expect(list.getByRole('button', { name: 'Disconnect Google Calendar' })).toBeEnabled();
  });

  it('says when the list could not be read', async () => {
    serveLinks();
    server.use(http.get(`${API}/calendar/links`, () => errorResponse('INTERNAL', 500)));
    const { list } = await open();
    expect(await list.findByRole('alert')).toBeInTheDocument();
  });
});

describe('the way there', () => {
  it('opens from its own address and leaves the rest of it alone', async () => {
    serveLinks();
    const { router } = await renderApp(`${AGENDA}&connect=1`);
    const user = userEvent.setup();
    expect(await dialog('Your calendar elsewhere')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(router.state.location.search).toBe('?view=agenda&date=2030-03-04');
    expect(screen.getByRole('tab', { name: 'Agenda', selected: true })).toBeInTheDocument();
  });

  it.each([
    ['de', 'Kalender verbinden', 'Ihr Kalender anderswo', 'Google Kalender'],
    ['bg', 'Свързване на календара', 'Вашият календар и другаде', 'Google Календар'],
  ])('speaks %s', async (language, button, title, google) => {
    serveLinks();
    await initTestI18n(language);
    await renderApp(AGENDA);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: button }));
    expect(
      await within(await dialog(title)).findByRole('button', { name: google }),
    ).toBeInTheDocument();
  });
});
