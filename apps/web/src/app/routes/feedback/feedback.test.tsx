import type { FeedbackItem } from '@intime/contracts';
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
const ME = { id: uuid(10), firstName: 'Maria', lastName: 'Mine' };
const DAN = { id: uuid(70), firstName: 'Dan', lastName: 'Dev' };
const EVE = { id: uuid(71), firstName: 'Eve', lastName: 'Eng' };

const item = (n: number, o: Partial<FeedbackItem> = {}): FeedbackItem => ({
  id: uuid(500 + n),
  from: DAN,
  to: ME,
  kind: 'praise',
  visibility: 'recipient',
  body: `Words ${n}`,
  createdAt: '2026-10-20T10:00:00Z',
  report: 'none',
  canReport: true,
  canRemove: false,
  canKeep: false,
  ...o,
});

const node = (p: typeof DAN) => ({
  ...p,
  managerId: null,
  departmentId: null,
  departmentName: null,
  position: null,
  email: null,
});

function serve(items: FeedbackItem[] = []) {
  const calls = {
    list: [] as URL[],
    post: [] as unknown[],
    del: [] as string[],
    report: [] as string[],
    keep: [] as string[],
  };
  server.use(
    http.get(`${API}/feedback`, ({ request }) => {
      calls.list.push(new URL(request.url));
      return HttpResponse.json({ items, total: items.length, page: 1, pageSize: 25 });
    }),
    http.get(`${API}/org/chart`, () =>
      HttpResponse.json({ nodes: [node(DAN), node(EVE), node({ ...ME })] }),
    ),
    http.get(`${API}/employees/me`, () =>
      HttpResponse.json({ id: ME.id, firstName: ME.firstName, lastName: ME.lastName }),
    ),
    http.post(`${API}/feedback`, async ({ request }) => {
      calls.post.push(await request.json());
      return HttpResponse.json(item(9), { status: 201 });
    }),
    http.delete(`${API}/feedback/:id`, ({ params }) => {
      calls.del.push(String(params.id));
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${API}/feedback/:id/report`, ({ params }) => {
      calls.report.push(String(params.id));
      return HttpResponse.json(item(1, { report: 'open', canReport: false }));
    }),
    http.post(`${API}/feedback/:id/keep`, ({ params }) => {
      calls.keep.push(String(params.id));
      return HttpResponse.json(item(1, { report: 'kept' }));
    }),
  );
  return calls;
}
const as = (role: 'employee' | 'manager' | 'hr' | 'admin') =>
  server.use(...signedInHandlers(userWithRole(role)));

describe('access and structure', () => {
  it('is not for people without a feedback permission', async () => {
    server.use(
      ...signedInHandlers(userWithPermissions({ 'notification.manage_own_prefs': 'own' })),
    );
    await renderApp('/feedback');
    expect(await screen.findByText('No access')).toBeInTheDocument();
  });

  it('offers received and given feedback to every employee, and reported only to moderators', async () => {
    for (const [role, tabs] of [
      ['employee', ['Received', 'Given']],
      ['manager', ['Received', 'Given']],
      ['hr', ['Received', 'Given', 'Reported']],
      ['admin', ['Given', 'Reported']],
    ] as const) {
      as(role);
      serve([]);
      const { unmount } = await renderApp('/feedback');
      await screen.findByRole('heading', { name: 'Feedback' });
      const group = screen.queryByRole('group', { name: 'Show feedback' });
      const names = group
        ? within(group)
            .getAllByRole('button')
            .map((b) => b.textContent)
        : [];
      expect(names, role).toEqual(tabs.length > 1 ? [...tabs] : []);
      unmount();
    }
  });

  it('is in German and Bulgarian', async () => {
    as('employee');
    serve([item(1)]);
    await initTestI18n('de');
    const { unmount } = await renderApp('/feedback');
    expect(await screen.findByRole('heading', { name: 'Feedback' })).toBeInTheDocument();
    expect(await screen.findByText(/Lob/)).toBeInTheDocument();
    unmount();
    await initTestI18n('bg');
    await renderApp('/feedback');
    expect(await screen.findByRole('heading', { name: 'Обратна връзка' })).toBeInTheDocument();
    expect(await screen.findByText(/Похвала/)).toBeInTheDocument();
  });
});

describe('reading feedback', () => {
  it('shows who wrote it, the kind, who may read it and the text', async () => {
    as('employee');
    serve([
      item(1),
      item(2, { kind: 'constructive', visibility: 'recipient_and_manager', from: EVE }),
    ]);
    await renderApp('/feedback');
    const rows = within(await screen.findByRole('list', { name: 'Received' })).getAllByRole(
      'listitem',
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Dan Dev to Maria Mine');
    expect(rows[0]).toHaveTextContent('Praise');
    expect(rows[0]).toHaveTextContent('Only the recipient');
    expect(rows[0]).toHaveTextContent('Words 1');
    expect(rows[1]).toHaveTextContent('Eve Eng to Maria Mine');
    expect(rows[1]).toHaveTextContent('Constructive');
    expect(rows[1]).toHaveTextContent('Recipient, their manager and HR');
  });

  it('says so when there is nothing, and when loading fails', async () => {
    as('employee');
    serve([]);
    await renderApp('/feedback');
    expect(await screen.findByText('You have not received any feedback yet.')).toBeInTheDocument();
    server.use(http.get(`${API}/feedback`, () => errorResponse('INTERNAL_ERROR', 500)));
    await userEvent.setup().click(screen.getByRole('button', { name: 'Given' }));
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('asks for the box that was chosen', async () => {
    as('hr');
    const calls = serve([item(1)]);
    await renderApp('/feedback');
    await screen.findByText('Words 1');
    // The menu also asks for the reported box (to count open reports), so look for each box, not the last call.
    const asked = (box: string) => calls.list.some((url) => url.searchParams.get('box') === box);
    expect(asked('received')).toBe(true);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Given' }));
    await waitFor(() => expect(asked('given')).toBe(true));
    await user.click(screen.getByRole('button', { name: 'Reported' }));
    await waitFor(() => expect(asked('reported')).toBe(true));
    expect(screen.getByRole('button', { name: 'Reported' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('shows the initials of the other person, whoever wrote it', async () => {
    as('employee');
    serve([item(1, { from: ME, to: DAN })]);
    await renderApp('/feedback?box=given');
    const given = await screen.findByRole('list', { name: 'Given' });
    expect(within(given).getByText('DD')).toBeInTheDocument();
    expect(within(given).queryByText('MM')).not.toBeInTheDocument();
  });

  it('starts a box chosen in the side menu on its first page', async () => {
    as('employee');
    const calls = serve([]);
    server.use(
      http.get(`${API}/feedback`, ({ request }) => {
        calls.list.push(new URL(request.url));
        return HttpResponse.json({ items: [item(1)], total: 60, page: 1, pageSize: 25 });
      }),
    );
    await renderApp('/feedback');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await waitFor(() => expect(calls.list.at(-1)?.searchParams.get('page')).toBe('2'));
    const menu = screen.getByRole('list', { name: 'Sections of Feedback' });
    await user.click(within(menu).getByRole('link', { name: 'Given' }));
    await waitFor(() => expect(calls.list.at(-1)?.searchParams.get('box')).toBe('given'));
    expect(calls.list.at(-1)?.searchParams.get('page')).toBe('1');
  });

  it('forgets the page of a box when it is left', async () => {
    as('employee');
    const calls = serve([]);
    server.use(
      http.get(`${API}/feedback`, ({ request }) => {
        calls.list.push(new URL(request.url));
        return HttpResponse.json({ items: [item(1)], total: 60, page: 1, pageSize: 25 });
      }),
    );
    await renderApp('/feedback');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Page 2 of 3')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Given' }));
    expect(await screen.findByText('Page 1 of 3')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Received' }));
    expect(await screen.findByText('Page 1 of 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
  });

  it('never shows the cards of one box under another while loading, but keeps a page until the next', async () => {
    as('employee');
    serve([]);
    const second = holdRequest();
    const given = holdRequest();
    server.use(
      http.get(`${API}/feedback`, async ({ request }) => {
        const query = new URL(request.url).searchParams;
        if (query.get('box') === 'given') {
          await given.held;
          return HttpResponse.json({
            items: [item(3, { from: ME, to: DAN })],
            total: 1,
            page: 1,
            pageSize: 25,
          });
        }
        if (query.get('page') === '2') await second.held;
        const items = [item(Number(query.get('page')))];
        return HttpResponse.json({ items, total: 60, page: 1, pageSize: 25 });
      }),
    );
    await renderApp('/feedback');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    expect(screen.getByText('Words 1')).toBeInTheDocument(); // stays until page 2 is there
    second.release();
    expect(await screen.findByText('Words 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Given' }));
    expect(screen.queryByText('Words 2')).not.toBeInTheDocument();
    expect(screen.getByText('Loading…')).toBeInTheDocument();
    given.release();
    const list = await screen.findByRole('list', { name: 'Given' });
    expect(within(list).getByText('DD')).toBeInTheDocument();
  });

  it('lets a manager and HR read what was shared with a person’s manager, and employees not', async () => {
    as('manager');
    const calls = serve([item(1)]);
    await renderApp('/feedback');
    const select = await screen.findByLabelText('Whose feedback');
    await userEvent.setup().selectOptions(select, DAN.id);
    await waitFor(() => expect(calls.list.at(-1)?.searchParams.get('employeeId')).toBe(DAN.id));
  });

  it('shows employees no way to read other people’s feedback', async () => {
    as('employee');
    serve([item(1)]);
    await renderApp('/feedback');
    await screen.findByText('Words 1');
    expect(screen.queryByLabelText('Whose feedback')).not.toBeInTheDocument();
  });
});

describe('giving feedback', () => {
  it('sends feedback to a colleague, never offering yourself', async () => {
    as('employee');
    const calls = serve([]);
    await renderApp('/feedback');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Give feedback' }));
    const form = screen.getByRole('form', { name: 'Give feedback' });
    await waitFor(() =>
      expect(within(within(form).getByLabelText('To')).getAllByRole('option')).toHaveLength(3),
    );
    expect(
      within(within(form).getByLabelText('To'))
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Choose a colleague', 'Dan Dev', 'Eve Eng']);
    await user.selectOptions(within(form).getByLabelText('To'), EVE.id);
    expect(within(form).getByRole('radio', { name: /Praise/ })).toBeChecked();
    expect(within(form).getByRole('radio', { name: 'Only the recipient' })).toBeChecked();
    await user.click(within(form).getByRole('radio', { name: /Constructive/ }));
    expect(within(form).getByLabelText('Your feedback')).toHaveAttribute(
      'placeholder',
      'What happened, and what would help next time?',
    );
    await user.click(within(form).getByRole('radio', { name: 'Recipient, their manager and HR' }));
    await user.type(within(form).getByLabelText('Your feedback'), ' Please plan earlier ');
    await user.click(within(form).getByRole('button', { name: 'Send' }));
    await waitFor(() =>
      expect(calls.post).toEqual([
        {
          toEmployeeId: EVE.id,
          kind: 'constructive',
          visibility: 'recipient_and_manager',
          body: 'Please plan earlier',
        },
      ]),
    );
    expect(await screen.findByText('Feedback sent.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('is private praise unless chosen otherwise', async () => {
    as('employee');
    const calls = serve([]);
    await renderApp('/feedback');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Give feedback' }));
    const form = screen.getByRole('form', { name: 'Give feedback' });
    await waitFor(() =>
      expect(
        within(within(form).getByLabelText('To')).getAllByRole('option').length,
      ).toBeGreaterThan(1),
    );
    await user.selectOptions(within(form).getByLabelText('To'), DAN.id);
    await user.type(within(form).getByLabelText('Your feedback'), 'Thanks');
    await user.click(within(form).getByRole('button', { name: 'Send' }));
    await waitFor(() =>
      expect(calls.post).toEqual([
        { toEmployeeId: DAN.id, kind: 'praise', visibility: 'recipient', body: 'Thanks' },
      ]),
    );
  });

  it('cannot be closed while it is being sent', async () => {
    as('employee');
    const calls = serve([]);
    const request = holdRequest();
    server.use(
      http.post(`${API}/feedback`, async ({ request: r }) => {
        calls.post.push(await r.json());
        await request.held;
        return HttpResponse.json(item(9), { status: 201 });
      }),
    );
    await renderApp('/feedback');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Give feedback' }));
    const form = screen.getByRole('form', { name: 'Give feedback' });
    await user.selectOptions(await within(form).findByLabelText('To'), EVE.id);
    await user.type(within(form).getByLabelText('Your feedback'), 'Thanks');
    await user.click(within(form).getByRole('button', { name: 'Send' }));
    await expectDialogLocked(user);
    request.release();
    expect(await screen.findByText('Feedback sent.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.post).toHaveLength(1);
  });

  it('keeps each hidden radio inside its tile, so the dialog scrolls to the focused choice', async () => {
    as('employee');
    serve([]);
    await renderApp('/feedback');
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Give feedback' }));
    const radios = within(screen.getByRole('dialog')).getAllByRole('radio');
    expect(radios).toHaveLength(4);
    for (const radio of radios) expect(radio.closest('label')).toHaveClass('relative');
  });

  it('does not send an incomplete form', async () => {
    as('employee');
    const calls = serve([]);
    await renderApp('/feedback');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Give feedback' }));
    const form = screen.getByRole('form', { name: 'Give feedback' });
    await user.click(within(form).getByRole('button', { name: 'Send' }));
    expect(await within(form).findAllByText('This field is required.')).toHaveLength(2);
    expect(calls.post).toEqual([]);
    await user.type(within(form).getByLabelText('Your feedback'), 'Half a thought');
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.post).toEqual([]);
    // a new one starts empty
    await user.click(screen.getByRole('button', { name: 'Give feedback' }));
    expect(screen.getByLabelText('Your feedback')).toHaveValue('');
  });

  it('says exactly what the server refused', async () => {
    as('employee');
    serve([]);
    server.use(
      http.post(`${API}/feedback`, () =>
        errorResponse('VALIDATION_FAILED', 400, {
          details: [{ path: 'toEmployeeId', code: 'unknown_employee', message: 'x' }],
        }),
      ),
    );
    await renderApp('/feedback');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Give feedback' }));
    const form = screen.getByRole('form', { name: 'Give feedback' });
    await waitFor(() =>
      expect(
        within(within(form).getByLabelText('To')).getAllByRole('option').length,
      ).toBeGreaterThan(1),
    );
    await user.selectOptions(within(form).getByLabelText('To'), DAN.id);
    await user.type(within(form).getByLabelText('Your feedback'), 'Hi');
    await user.click(within(form).getByRole('button', { name: 'Send' }));
    expect(
      await screen.findByText('This person does not exist or is no longer active.'),
    ).toBeInTheDocument();
  });
});

describe('reporting and moderating', () => {
  it('lets the recipient report an item, and says when it was already reported', async () => {
    as('employee');
    const calls = serve([item(1)]);
    await renderApp('/feedback');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Report to a moderator' }));
    await waitFor(() => expect(calls.report).toEqual([uuid(501)]));
    server.use(
      http.post(`${API}/feedback/:id/report`, () =>
        errorResponse('CONFLICT', 409, { params: { field: 'report' } }),
      ),
    );
    await user.click(await screen.findByRole('button', { name: 'Report to a moderator' }));
    expect(await screen.findByText('This feedback was already reported.')).toBeInTheDocument();
  });

  it('offers no report on an item that cannot be reported', async () => {
    as('employee');
    serve([
      item(1, { canReport: false, report: 'open' }),
      item(2, { canReport: false, report: 'kept' }),
    ]);
    await renderApp('/feedback');
    expect(await screen.findByText('Reported to a moderator')).toBeInTheDocument();
    expect(screen.getByText('Reviewed by a moderator and kept')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Report to a moderator' })).not.toBeInTheDocument();
  });

  it('asks twice before the giver removes feedback', async () => {
    as('employee');
    const calls = serve([item(1, { from: ME, to: DAN, canReport: false, canRemove: true })]);
    await renderApp('/feedback?box=given');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Remove' }));
    const question = screen.getByRole('dialog', { name: 'Remove this feedback?' });
    await user.click(within(question).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.del).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    await user.click(screen.getByRole('button', { name: 'Yes, remove it' }));
    await waitFor(() => expect(calls.del).toEqual([uuid(501)]));
    expect(await screen.findByText('Feedback removed.')).toBeInTheDocument();
  });

  it('keeps the question open and says why when removing fails', async () => {
    as('employee');
    serve([item(1, { from: ME, to: DAN, canReport: false, canRemove: true })]);
    server.use(http.delete(`${API}/feedback/:id`, () => errorResponse('NOT_FOUND', 404)));
    await renderApp('/feedback?box=given');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Remove' }));
    const question = screen.getByRole('dialog', { name: 'Remove this feedback?' });
    await user.click(within(question).getByRole('button', { name: 'Yes, remove it' }));
    expect(await within(question).findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('Feedback removed.')).not.toBeInTheDocument();
  });

  it('cannot be cancelled once the removal is on its way, and says how it ended', async () => {
    as('employee');
    serve([item(1, { from: ME, to: DAN, canReport: false, canRemove: true })]);
    const request = holdRequest();
    server.use(
      http.delete(`${API}/feedback/:id`, async () => {
        await request.held;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await renderApp('/feedback?box=given');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Remove' }));
    await user.click(screen.getByRole('button', { name: 'Yes, remove it' }));
    await expectDialogLocked(user, 'Cancel');
    request.release();
    expect(await screen.findByText('Feedback removed.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('can be closed again after removing failed', async () => {
    as('employee');
    serve([item(1, { from: ME, to: DAN, canReport: false, canRemove: true })]);
    server.use(http.delete(`${API}/feedback/:id`, () => errorResponse('NOT_FOUND', 404)));
    await renderApp('/feedback?box=given');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Remove' }));
    await user.click(screen.getByRole('button', { name: 'Yes, remove it' }));
    await screen.findByRole('alert');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    // the question starts afresh
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(within(screen.getByRole('dialog')).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('lets a moderator keep or remove a reported item', async () => {
    as('hr');
    const calls = serve([
      item(1, { report: 'open', canReport: false, canKeep: true, canRemove: true }),
    ]);
    await renderApp('/feedback?box=reported');
    const user = userEvent.setup();
    expect(await screen.findByText('Words 1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Keep it' }));
    await waitFor(() => expect(calls.keep).toEqual([uuid(501)]));
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    await user.click(screen.getByRole('button', { name: 'Yes, remove it' }));
    await waitFor(() => expect(calls.del).toEqual([uuid(501)]));
  });

  it('shows no actions on feedback that is only to be read', async () => {
    as('manager');
    serve([item(1, { canReport: false })]);
    await renderApp('/feedback');
    await screen.findByText('Words 1');
    for (const name of ['Report to a moderator', 'Keep it', 'Remove']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });
});
