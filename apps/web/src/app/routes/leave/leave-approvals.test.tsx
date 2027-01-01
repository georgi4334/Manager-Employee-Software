import { addDays, type LeaveRequest } from '@intime/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { initTestI18n } from '@/testing/i18n';
import { request, serve, signInAs } from '@/testing/leave-fixtures';
import { uuid } from '@/testing/person-fixtures';
import { API, errorResponse, server } from '@/testing/server';
import { renderApp } from '@/testing/utils';

describe('approvals', () => {
  const pending = (n: number, name: string, o: Partial<LeaveRequest> = {}) =>
    request(n, {
      employee: { id: uuid(60 + n), firstName: name, lastName: 'Test' },
      canApprove: true,
      canCancel: true,
      reason: 'Trip',
      ...o,
    });

  it('asks the server for what this person may decide and lists it with the note', async () => {
    signInAs('manager');
    const calls = serve({ requests: [pending(1, 'Dan'), pending(2, 'Eve')] });
    await renderApp('/leave?tab=approvals');
    const list = await screen.findByRole('list', { name: 'Waiting for your decision' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).getByText('Dan Test')).toBeInTheDocument();
    expect(within(list).getAllByText('Note')).toHaveLength(2);
    expect(within(list).getAllByText('Trip')).toHaveLength(2);
    expect(calls.requests.at(-1)?.searchParams.get('approvable')).toBe('true');
  });

  it('shows on demand what the request collides with, never before', async () => {
    signInAs('manager');
    serve({ requests: [pending(1, 'Dan')] });
    let asked = 0;
    server.use(
      http.get(`${API}/leave/requests/${uuid(101)}/conflicts`, () => {
        asked += 1;
        return HttpResponse.json({
          away: [],
          assignments: [
            {
              projectId: uuid(7),
              code: 'WEB-1',
              name: 'Website',
              allocationPct: 40,
              fromDate: '2026-01-01',
              toDate: null,
            },
          ],
          milestones: [
            {
              id: uuid(8),
              projectId: uuid(7),
              code: 'WEB-1',
              title: 'Beta',
              dueDate: '2030-03-05',
            },
          ],
          tasks: [{ id: uuid(9), projectId: uuid(7), key: 'WEB-1-3', dueDate: '2030-03-06' }],
        });
      }),
    );
    await renderApp('/leave?tab=approvals');
    const user = userEvent.setup();
    const button = await screen.findByRole('button', {
      name: 'Check impact of the request of Dan Test',
    });
    expect(asked).toBe(0);
    await user.click(button);
    const projects = await screen.findByRole('region', { name: 'On projects during this time' });
    expect(projects).toHaveTextContent('WEB-1 · Website');
    expect(projects).toHaveTextContent('40% of their time');
    expect(screen.getByText(/WEB-1 · Beta/)).toBeInTheDocument();
    expect(screen.getByText(/WEB-1-3/)).toBeInTheDocument();
    expect(asked).toBe(1);
    expect(screen.queryByRole('region', { name: 'Also away then' })).not.toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Hide impact of the request of Dan Test' }),
    );
    expect(screen.queryByText('WEB-1 · Website')).not.toBeInTheDocument();
  });

  it('names teammates who are away on the same days, and who still waits for a decision', async () => {
    signInAs('manager');
    serve({ requests: [pending(1, 'Dan')] });
    const eva = { employeeId: uuid(21), firstName: 'Eva', lastName: 'Novak' };
    server.use(
      http.get(`${API}/leave/requests/${uuid(101)}/conflicts`, () =>
        HttpResponse.json({
          away: [
            { ...eva, startDate: '2030-03-04', endDate: '2030-03-04', status: 'approved' },
            {
              employeeId: uuid(22),
              firstName: 'Finn',
              lastName: 'Fischer',
              startDate: '2030-03-05',
              endDate: '2030-03-08',
              status: 'pending',
            },
            { ...eva, startDate: '2030-03-07', endDate: '2030-03-08', status: 'approved' },
          ],
          assignments: [],
          milestones: [],
          tasks: [],
        }),
      ),
    );
    await renderApp('/leave?tab=approvals');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Check impact of the request of Dan Test' }),
    );
    const away = await screen.findByRole('region', { name: 'Also away then' });
    const rows = within(away).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent?.replace(/\s/g, ' '))).toEqual([
      'Eva Novak4 Mar 2030',
      'Finn Fischer5 – 8 Mar 2030 · Pending',
      'Eva Novak7 – 8 Mar 2030',
    ]);
    // two people, although one of them is away twice
    expect(within(away).getByText('2')).toBeInTheDocument();
    expect(screen.queryByText(/Nobody else is away/)).not.toBeInTheDocument();
  });

  it('says so when nothing is affected, and shows an error when the check fails', async () => {
    signInAs('manager');
    serve({ requests: [pending(1, 'Dan')] });
    server.use(
      http.get(`${API}/leave/requests/${uuid(101)}/conflicts`, () =>
        HttpResponse.json({ away: [], assignments: [], milestones: [], tasks: [] }),
      ),
    );
    const { unmount } = await renderApp('/leave?tab=approvals');
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Check impact of the request of Dan Test' }),
    );
    expect(
      await screen.findByText(
        'Nobody else is away, and no projects, milestones or tasks are affected.',
      ),
    ).toBeInTheDocument();
    unmount();

    server.use(
      http.get(`${API}/leave/requests/${uuid(101)}/conflicts`, () =>
        errorResponse('INTERNAL', 500),
      ),
    );
    await renderApp('/leave?tab=approvals');
    await user.click(
      await screen.findByRole('button', { name: 'Check impact of the request of Dan Test' }),
    );
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('offers no impact check on requests the person cannot decide', async () => {
    signInAs('manager');
    serve({ requests: [pending(1, 'Dan', { canApprove: false })] });
    await renderApp('/leave?tab=approvals');
    await screen.findByText('Dan Test');
    expect(screen.queryByRole('button', { name: /impact/ })).not.toBeInTheDocument();
  });

  it('approves with an optional comment, after a confirmation step', async () => {
    signInAs('manager');
    serve({ requests: [pending(1, 'Dan')] });
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/leave/requests/${uuid(101)}/approve`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json(request(1, { status: 'approved' }));
      }),
    );
    await renderApp('/leave?tab=approvals');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Approve' }));
    expect(bodies).toEqual([]); // nothing is sent before the confirmation
    await user.type(screen.getByLabelText('Comment (optional)'), '  Enjoy!  ');
    await user.click(screen.getByRole('button', { name: 'Confirm approval' }));
    await waitFor(() => expect(bodies).toEqual([{ comment: 'Enjoy!' }]));
  });

  it('rejects without a comment by sending an empty decision', async () => {
    signInAs('manager');
    serve({ requests: [pending(1, 'Dan')] });
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/leave/requests/${uuid(101)}/reject`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json(request(1, { status: 'rejected' }));
      }),
    );
    await renderApp('/leave?tab=approvals');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Reject' }));
    await user.click(screen.getByRole('button', { name: 'Confirm rejection' }));
    await waitFor(() => expect(bodies).toEqual([{}]));
  });

  it('shows a refusal, for example when somebody else decided first', async () => {
    signInAs('manager');
    serve({ requests: [pending(1, 'Dan')] });
    server.use(
      http.post(`${API}/leave/requests/${uuid(101)}/approve`, () =>
        errorResponse('CONFLICT', 409, { params: { field: 'status' } }),
      ),
    );
    await renderApp('/leave?tab=approvals');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Approve' }));
    await user.click(screen.getByRole('button', { name: 'Confirm approval' }));
    expect(
      await screen.findByText('This request was already decided or closed.'),
    ).toBeInTheDocument();
  });

  it('offers no decision buttons on requests the server does not allow the person to decide', async () => {
    signInAs('manager');
    serve({ requests: [pending(1, 'Dan', { canApprove: false })] });
    await renderApp('/leave?tab=approvals');
    await screen.findByText('Dan Test');
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel request' })).toBeInTheDocument();
  });

  it('says so when nothing is waiting', async () => {
    signInAs('manager');
    serve({ requests: [] });
    await renderApp('/leave?tab=approvals');
    expect(await screen.findByText('No requests are waiting for you.')).toBeInTheDocument();
  });

  it('is not reachable through the address for people who cannot approve', async () => {
    serve();
    await renderApp('/leave?tab=approvals');
    expect(await screen.findByText('Leave balance')).toBeInTheDocument(); // falls back to their own leave
    expect(screen.queryByText('Waiting for your decision')).not.toBeInTheDocument();
  });
});

describe('team', () => {
  /** A server with `count` absences that really pages. */
  function servePaged(count: number, fail: () => boolean = () => false) {
    const all = Array.from({ length: count }, (_, i) =>
      request(i + 1, {
        status: 'approved',
        employee: { id: uuid(300 + i), firstName: `P${i + 1}`, lastName: 'Test' },
      }),
    );
    const pagesAsked: number[] = [];
    serve();
    server.use(
      http.get(`${API}/leave/requests`, ({ request: r }) => {
        const q = new URL(r.url).searchParams;
        if (!q.has('absences')) {
          return HttpResponse.json({ items: [], total: 0, page: 1, pageSize: 100 });
        }
        const page = Number(q.get('page'));
        const pageSize = Number(q.get('pageSize'));
        pagesAsked.push(page);
        if (page > 1 && fail()) return errorResponse('INTERNAL', 500);
        const items = all.slice((page - 1) * pageSize, page * pageSize);
        return HttpResponse.json({ items, total: count, page, pageSize });
      }),
    );
    return pagesAsked;
  }

  it('loads ten requests at a time and says how many are shown', async () => {
    signInAs('manager');
    const pagesAsked = servePaged(23);
    await renderApp('/leave?tab=team');
    const user = userEvent.setup();
    const list = await screen.findByRole('list', { name: 'Who is off' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(10);
    expect(screen.getByText('10 of 23 requests shown')).toBeInTheDocument();
    expect(pagesAsked).toEqual([1]);
    await user.click(screen.getByRole('button', { name: 'Load more requests' }));
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(20));
    await user.click(screen.getByRole('button', { name: 'Load more requests' }));
    expect(await screen.findByText('All 23 requests shown')).toBeInTheDocument();
    expect(within(list).getAllByRole('listitem')).toHaveLength(23);
    expect(screen.queryByRole('button', { name: 'Load more requests' })).not.toBeInTheDocument();
    expect(pagesAsked).toEqual([1, 2, 3]);
  });

  it('waits with more pages while the list refreshes, so the refresh is not dropped', async () => {
    signInAs('manager');
    servePaged(12);
    const { client } = await renderApp('/leave?tab=team');
    const more = await screen.findByRole('button', { name: 'Load more requests' });
    await waitFor(() => expect(more).toBeEnabled());
    let release!: () => void;
    const held = new Promise<void>((done) => (release = done));
    server.use(
      http.get(`${API}/leave/requests`, async () => {
        await held;
        return undefined; // the paged handler answers
      }),
    );
    void client.invalidateQueries({ queryKey: ['leave'] });
    await waitFor(() => expect(more).toBeDisabled());
    release();
    await waitFor(() => expect(more).toBeEnabled());
  });

  it('asks for no second page when there are exactly ten', async () => {
    signInAs('manager');
    const pagesAsked = servePaged(10);
    await renderApp('/leave?tab=team');
    expect(await screen.findByText('All 10 requests shown')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more requests' })).not.toBeInTheDocument();
    expect(pagesAsked).toEqual([1]);
  });

  it('keeps the loaded cards when the next page fails, and can try again', async () => {
    signInAs('manager');
    let broken = true;
    servePaged(12, () => broken);
    await renderApp('/leave?tab=team');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Load more requests' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Who is off' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(10);
    broken = false;
    await user.click(screen.getByRole('button', { name: 'Load more requests' }));
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(12));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('lists absences in a period, hiding masked types, with note and comment', async () => {
    signInAs('manager');
    const dan = { id: uuid(61), firstName: 'Dan', lastName: 'Test' };
    const calls = serve({
      requests: [
        request(1, {
          employee: dan,
          status: 'approved',
          reason: 'Trip',
          decisionComment: 'Enjoy!',
        }),
        request(2, {
          employee: { ...dan, firstName: 'Eve' },
          status: 'approved',
          leaveType: null,
          masked: true,
        }),
      ],
    });
    await renderApp('/leave?tab=team');
    const list = await screen.findByRole('list', { name: 'Who is off' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).getByText('Eve Test').closest('li')).toHaveTextContent('Absent');
    expect(within(list).getByText('Eve Test').closest('li')).not.toHaveTextContent('Annual leave');
    expect(within(list).getByText('Dan Test').closest('li')).toHaveTextContent('Annual leave');
    // The menu badge also asks for approvable requests; the team list is the request with a period.
    const q = calls.requests.filter((u) => u.searchParams.has('from')).at(-1)!.searchParams;
    // Rejected and cancelled requests are left out by the server, so that pages stay full.
    expect(q.get('absences')).toBe('true');
    expect(q.get('pageSize')).toBe('10');
    expect(within(list).getByText('Trip')).toBeInTheDocument();
    expect(within(list).getByText('Enjoy!')).toBeInTheDocument();
    expect(q.get('from')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(q.get('to')).toBe(addDays(q.get('from')!, 30));
  });

  it('sends the chosen period and does not ask for an invalid one', async () => {
    signInAs('manager');
    const calls = serve({ requests: [] });
    await renderApp('/leave?tab=team');
    const user = userEvent.setup();
    expect(await screen.findByText('Nobody is off in this period.')).toBeInTheDocument();
    const before = calls.requests.length;
    await user.clear(screen.getByLabelText('From'));
    await user.type(screen.getByLabelText('From'), '2031-05-01');
    await user.clear(screen.getByLabelText('To'));
    await user.type(screen.getByLabelText('To'), '2031-05-10');
    await waitFor(() => expect(calls.requests.at(-1)?.searchParams.get('to')).toBe('2031-05-10'));
    expect(calls.requests.at(-1)?.searchParams.get('from')).toBe('2031-05-01');
    const asked = calls.requests.length;
    expect(asked).toBeGreaterThan(before);
    await user.clear(screen.getByLabelText('To'));
    await user.type(screen.getByLabelText('To'), '2031-04-01'); // before the start
    await new Promise((r) => setTimeout(r, 50));
    expect(calls.requests.at(-1)?.searchParams.get('to')).not.toBe('2031-04-01');
  });

  it('is not offered to plain employees', async () => {
    serve();
    await renderApp('/leave?tab=team');
    await screen.findByText('Leave balance');
    expect(screen.queryByText('Who is off')).not.toBeInTheDocument();
  });
});

describe('notifications about leave', () => {
  const note = (n: number, type: string, params: Record<string, unknown>) => ({
    id: uuid(400 + n),
    type,
    params,
    link: '/leave',
    readAt: null,
    createdAt: '2026-10-21T09:30:00.000Z',
  });

  it('are written in words, in the user language, without any private details', async () => {
    server.use(
      http.get(`${API}/notifications`, () =>
        HttpResponse.json({
          unreadCount: 4,
          nextCursor: null,
          items: [
            note(1, 'leave.requested', {
              requestId: uuid(1),
              employeeName: 'Dan Test',
              startDate: '2026-11-02',
              endDate: '2026-11-06',
              days: 5,
              autoApproved: false,
            }),
            note(2, 'leave.requested', {
              requestId: uuid(2),
              employeeName: 'Eve Test',
              startDate: '2026-11-02',
              endDate: '2026-11-02',
              days: 1,
              autoApproved: true,
            }),
            note(3, 'leave.decided', {
              requestId: uuid(3),
              status: 'rejected',
              startDate: '2026-11-02',
              endDate: '2026-11-06',
            }),
            note(4, 'leave.cancelled', {
              requestId: uuid(4),
              employeeName: 'Gus Test',
              startDate: '2026-11-02',
              endDate: '2026-11-06',
              by: 'employee',
            }),
          ],
        }),
      ),
    );
    await renderApp('/notifications');
    const rows = await within(screen.getByRole('main')).findAllByRole('listitem');
    // everything a row says, up to the time it came: nothing else may slip in
    const said = rows.map((row) => {
      const time = row.querySelector('time');
      const texts = [...(time?.parentElement?.children ?? [])].filter((el) => el !== time);
      return texts.map((el) => el.textContent.replace(/\s+/g, ' '));
    });
    expect(said).toEqual([
      ['Dan Test asks for leave', '5 days · 2 – 6 Nov 2026'],
      ['Eve Test is absent', '2 Nov 2026'],
      ['Leave rejected', '2 – 6 Nov 2026'],
      ['Gus Test cancelled leave', '2 – 6 Nov 2026'],
    ]);
  });

  it('also appear in German', async () => {
    await initTestI18n('de');
    server.use(
      http.get(`${API}/notifications`, () =>
        HttpResponse.json({
          unreadCount: 1,
          nextCursor: null,
          items: [
            note(5, 'leave.requested', {
              requestId: uuid(5),
              employeeName: 'Dan Test',
              startDate: '2026-11-02',
              endDate: '2026-11-06',
              days: 4.5,
              autoApproved: false,
            }),
          ],
        }),
      ),
    );
    await renderApp('/notifications');
    expect(await screen.findByText('Dan Test beantragt Urlaub')).toBeInTheDocument();
    expect(screen.getByText(/^4,5 Tage · /)).toBeInTheDocument();
  });
});
