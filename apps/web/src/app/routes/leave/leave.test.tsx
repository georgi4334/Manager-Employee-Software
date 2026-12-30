import {
  BUILT_IN_HOLIDAY_KEYS,
  addDays,
  type Employee,
  type Holiday,
  type LeaveBalances,
  type LeaveRequest,
  type LeaveType,
} from '@intime/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import bgLeave from '@/i18n/locales/bg/leave.json';
import deLeave from '@/i18n/locales/de/leave.json';
import enLeave from '@/i18n/locales/en/leave.json';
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
const ANNUAL = uuid(1);
const SICK = uuid(2);
const UNPAID = uuid(3);
const CUSTOM = uuid(4);
const ME = uuid(50);

const type = (id: string, o: Partial<LeaveType>): LeaveType => ({
  id,
  key: null,
  name: null,
  tracksBalance: false,
  requiresApproval: true,
  isSick: false,
  color: 'primary',
  isActive: true,
  allowanceDays: null,
  carryOverMaxDays: null,
  ...o,
});

const TYPES: LeaveType[] = [
  type(ANNUAL, {
    key: 'annual',
    tracksBalance: true,
    color: 'success',
    allowanceDays: 20,
    carryOverMaxDays: 5,
  }),
  type(SICK, { key: 'sick', isSick: true, requiresApproval: false, color: 'warning' }),
  type(UNPAID, { key: 'unpaid', color: 'info' }),
  type(CUSTOM, { name: 'Study leave', color: 'accent' }),
];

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

const request = (n: number, o: Partial<LeaveRequest> = {}): LeaveRequest => ({
  id: uuid(100 + n),
  employee: { id: ME, firstName: 'Maria', lastName: 'Ivanova' },
  leaveType: { id: ANNUAL, key: 'annual', name: null, color: 'success', isSick: false },
  masked: false,
  startDate: '2026-11-02',
  endDate: '2026-11-06',
  halfDayStart: false,
  halfDayEnd: false,
  days: 5,
  status: 'pending',
  reason: null,
  decisionComment: null,
  decidedAt: null,
  createdAt: '2026-10-20T08:00:00.000Z',
  canApprove: false,
  canCancel: false,
  ...o,
});

const balances = (o: Partial<LeaveBalances['balances'][number]> = {}): LeaveBalances => ({
  employeeId: ME,
  year: 2026,
  balances: [
    {
      leaveTypeId: ANNUAL,
      year: 2026,
      entitled: 20,
      carriedOver: 2.5,
      adjustment: 0,
      used: 5,
      pending: 3,
      remaining: 14.5,
      ...o,
    },
  ],
});

interface Served {
  requests?: LeaveRequest[];
  balances?: LeaveBalances;
  types?: LeaveType[];
  employee?: Employee | 'none';
}

function serve(o: Served = {}) {
  const calls = { requests: [] as URL[], balances: [] as URL[] };
  server.use(
    http.get(`${API}/employees/me`, () =>
      o.employee === 'none'
        ? errorResponse('NOT_FOUND', 404)
        : HttpResponse.json(o.employee ?? own()),
    ),
    http.get(`${API}/leave/types`, () => HttpResponse.json(o.types ?? TYPES)),
    http.get(`${API}/leave/balances`, ({ request: r }) => {
      calls.balances.push(new URL(r.url));
      return HttpResponse.json(o.balances ?? balances());
    }),
    http.get(`${API}/leave/requests`, ({ request: r }) => {
      calls.requests.push(new URL(r.url));
      const items = o.requests ?? [];
      return HttpResponse.json({ items, total: items.length, page: 1, pageSize: 100 });
    }),
  );
  return calls;
}
const as = (role: 'employee' | 'manager' | 'hr') =>
  server.use(...signedInHandlers(userWithRole(role)));
const FUTURE = '2030-03-04';
const FUTURE_END = '2030-03-08';

// ---------------------------------------------------------------------------------------------------
describe('access and structure', () => {
  it('is not for people without any leave permission', async () => {
    server.use(
      ...signedInHandlers(userWithPermissions({ 'notification.manage_own_prefs': 'own' })),
    );
    await renderApp('/leave');
    expect(await screen.findByText('No access')).toBeInTheDocument();
  });

  it('shows an employee only their own leave, without tabs', async () => {
    serve();
    await renderApp('/leave');
    expect(await screen.findByRole('heading', { name: 'Leave' })).toBeInTheDocument();
    expect(await screen.findByText('Leave balance')).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
  });

  it('shows tabs by permission: managers get approvals and team, HR also settings', async () => {
    as('manager');
    serve();
    const { unmount } = await renderApp('/leave');
    expect((await screen.findAllByRole('tab')).map((tab) => tab.textContent)).toEqual([
      'My leave',
      'Approvals',
      'Team',
    ]);
    unmount();
    as('hr');
    serve();
    await renderApp('/leave');
    expect((await screen.findAllByRole('tab')).map((tab) => tab.textContent)).toEqual([
      'My leave',
      'Approvals',
      'Team',
      'Settings',
    ]);
  });

  it('explains a missing employee record', async () => {
    serve({ employee: 'none' });
    await renderApp('/leave');
    expect(await screen.findByText(/no employee record for your account/)).toBeInTheDocument();
  });

  it('is in German and Bulgarian, with localized numbers', async () => {
    serve();
    await initTestI18n('de');
    const { unmount } = await renderApp('/leave');
    expect(await screen.findByRole('heading', { name: 'Urlaub' })).toBeInTheDocument();
    expect(await screen.findByText('14,5')).toBeInTheDocument(); // decimal comma
    unmount();
    await initTestI18n('bg');
    await renderApp('/leave');
    expect(await screen.findByRole('heading', { name: 'Отпуски' })).toBeInTheDocument();
    expect(await screen.findByText('14,5')).toBeInTheDocument();
  });
});

describe('balances', () => {
  it('shows the figures of the annual balance', async () => {
    serve();
    await renderApp('/leave');
    expect((await screen.findAllByText('Annual leave')).length).toBeGreaterThan(0);
    const figures = screen.getByText('Entitled').closest('dl')!;
    expect(figures).toHaveTextContent('Entitled20');
    expect(figures).toHaveTextContent('Carried over2.5');
    expect(figures).toHaveTextContent('Used5');
    expect(figures).toHaveTextContent('Pending3');
    expect(screen.getByText('14.5').closest('p')).toHaveTextContent('14.5 days left');
    expect(screen.getByText('5 of 22.5 days used')).toBeInTheDocument();
  });

  it('writes a one-day allowance in the singular', async () => {
    serve({ balances: balances({ entitled: 1, carriedOver: 0, adjustment: 0, used: 0 }) });
    await renderApp('/leave');
    expect(await screen.findByText('0 of 1 day used')).toBeInTheDocument();
  });

  it('switches the year', async () => {
    const calls = serve();
    await renderApp('/leave');
    await screen.findByText('Entitled');
    const year = Number(calls.balances[0]!.searchParams.get('year'));
    await userEvent.setup().click(screen.getByRole('button', { name: 'Next year' }));
    await waitFor(() =>
      expect(calls.balances.at(-1)?.searchParams.get('year')).toBe(String(year + 1)),
    );
    expect(await screen.findByText(String(year + 1))).toBeInTheDocument();
  });

  it('says so when no type has a yearly allowance', async () => {
    serve({ balances: { employeeId: ME, year: 2026, balances: [] } });
    await renderApp('/leave');
    expect(await screen.findByText('No leave type with a yearly allowance.')).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------------------------------
describe('requesting leave', () => {
  async function fill(
    user: ReturnType<typeof userEvent.setup>,
    typeName: string,
    from = FUTURE,
    to = FUTURE_END,
  ) {
    await screen.findByText('Leave balance');
    await user.click(await screen.findByRole('button', { name: 'Request leave' }));
    await user.selectOptions(await screen.findByLabelText('Type'), typeName);
    await user.type(screen.getByLabelText('From'), from);
    await user.type(screen.getByLabelText('To'), to);
  }

  it('checks the form before sending anything', async () => {
    serve();
    const bodies: unknown[] = [];
    server.use(
      http.post(
        `${API}/leave/requests`,
        async ({ request: r }) => (
          bodies.push(await r.json()),
          HttpResponse.json(request(1), { status: 201 })
        ),
      ),
    );
    await renderApp('/leave');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Request leave' }));
    await user.click(await screen.findByRole('button', { name: 'Send request' }));
    expect(await screen.findAllByText('This field is required.')).toHaveLength(3);
    await user.selectOptions(screen.getByLabelText('Type'), 'Annual leave');
    await user.type(screen.getByLabelText('From'), '2030-03-08');
    await user.type(screen.getByLabelText('To'), '2030-03-04');
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText('The end cannot be before the start.')).toBeInTheDocument();
    expect(bodies).toEqual([]);
  });

  it('opens the form in a dialog and closes it without sending anything', async () => {
    serve();
    await renderApp('/leave');
    const user = userEvent.setup();
    const opener = await screen.findByRole('button', { name: 'Request leave' });
    expect(screen.queryByLabelText('Type')).not.toBeInTheDocument();
    await user.click(opener);
    const dialog = await screen.findByRole('dialog', { name: 'Request leave' });
    expect(within(dialog).getByLabelText('Type')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(opener).toHaveFocus();
    expect(screen.queryByText('Request sent. It waits for approval.')).not.toBeInTheDocument();
  });

  it('cannot be closed while the request is being sent', async () => {
    serve();
    const pending = holdRequest();
    server.use(
      http.post(`${API}/leave/requests/preview`, () =>
        HttpResponse.json({ days: 5, dates: [], remainingAfter: 10, enough: true }),
      ),
      http.post(`${API}/leave/requests`, async () => {
        await pending.held;
        return HttpResponse.json(request(1), { status: 201 });
      }),
    );
    await renderApp('/leave');
    const user = userEvent.setup();
    await fill(user, 'Annual leave');
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    await expectDialogLocked(user);
    pending.release();
    expect(await screen.findByText('Request sent. It waits for approval.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows the counted days and what is left while typing, then sends the request', async () => {
    serve();
    const previews: unknown[] = [];
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/leave/requests/preview`, async ({ request: r }) => {
        previews.push(await r.json());
        return HttpResponse.json({ days: 4.5, dates: [], remainingAfter: 10, enough: true });
      }),
      http.post(`${API}/leave/requests`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json(request(1), { status: 201 });
      }),
    );
    await renderApp('/leave');
    const user = userEvent.setup();
    await fill(user, 'Annual leave');
    await user.click(screen.getByLabelText(/Ends at noon/));
    expect(await screen.findByText('4.5 working days will be counted.')).toBeInTheDocument();
    expect(screen.getByText('Remaining after this request: 10')).toBeInTheDocument();
    expect(previews.at(-1)).toEqual({
      leaveTypeId: ANNUAL,
      startDate: FUTURE,
      endDate: FUTURE_END,
      halfDayStart: false,
      halfDayEnd: true,
    });

    await user.type(screen.getByLabelText('Note (optional)'), '  Family trip ');
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText('Request sent. It waits for approval.')).toBeInTheDocument();
    expect(bodies).toEqual([
      {
        leaveTypeId: ANNUAL,
        startDate: FUTURE,
        endDate: FUTURE_END,
        halfDayStart: false,
        halfDayEnd: true,
        reason: 'Family trip',
      },
    ]);
    // the dialog closes and the confirmation sits in the bottom toast, which can be dismissed
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    // outside the tab panel, whose animation would pin it to the panel instead of the screen
    const sent = screen.getByText('Request sent. It waits for approval.');
    expect(sent.closest('main')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    await waitFor(() =>
      expect(screen.queryByText('Request sent. It waits for approval.')).not.toBeInTheDocument(),
    );
  });

  it('warns when there are too few days left, and when the dates contain no working day', async () => {
    serve();
    let days = 0;
    server.use(
      http.post(`${API}/leave/requests/preview`, () =>
        HttpResponse.json(
          days === 0
            ? { days: 0, dates: [], remainingAfter: null, enough: true }
            : { days: 5, dates: [], remainingAfter: -2, enough: false },
        ),
      ),
    );
    await renderApp('/leave');
    const user = userEvent.setup();
    await fill(user, 'Annual leave');
    expect(await screen.findByText('These dates contain no working day.')).toBeInTheDocument();
    days = 5;
    await user.click(screen.getByLabelText(/Starts at noon/));
    expect(
      await screen.findByText('This is more than the days you have left.'),
    ).toBeInTheDocument();
  });

  it('does not ask for a reason for sick leave, never sends one, and says it is recorded at once', async () => {
    serve();
    const bodies: Record<string, unknown>[] = [];
    server.use(
      http.post(`${API}/leave/requests/preview`, () =>
        HttpResponse.json({ days: 5, dates: [], remainingAfter: null, enough: true }),
      ),
      http.post(`${API}/leave/requests`, async ({ request: r }) => {
        bodies.push((await r.json()) as Record<string, unknown>);
        return HttpResponse.json(request(2, { status: 'approved' }), { status: 201 });
      }),
    );
    await renderApp('/leave');
    const user = userEvent.setup();
    await screen.findByText('Leave balance');
    expect(screen.queryByLabelText('Note (optional)')).not.toBeInTheDocument();
    await fill(user, 'Sick leave');
    expect(screen.queryByLabelText('Note (optional)')).not.toBeInTheDocument();
    expect(screen.getByText(/no reason is stored/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(
      await screen.findByText('Recorded. No approval is needed for this type.'),
    ).toBeInTheDocument();
    expect(bodies[0]).not.toHaveProperty('reason');
    // no balance line for a type without balance
    expect(screen.queryByText(/Remaining after this request/)).not.toBeInTheDocument();
  });

  it.each([
    [
      'not enough days',
      () =>
        errorResponse('INSUFFICIENT_BALANCE', 409, {
          params: { available: 2.5, requested: 5, year: 2030 },
        }),
      'You have 2.5 days left for 2030, but this request needs 5.',
    ],
    [
      'overlapping dates',
      () => errorResponse('CONFLICT', 409, { params: { field: 'dates' } }),
      'These dates overlap another request of yours.',
    ],
    [
      'no working days',
      () => errorResponse('NO_WORKING_DAYS', 400),
      'The chosen dates contain no working day.',
    ],
    [
      'a start in the past',
      () =>
        errorResponse('VALIDATION_FAILED', 400, {
          details: [{ path: 'startDate', code: 'too_far_in_past', message: 'x' }],
        }),
      'The start is too far in the past.',
    ],
  ])('explains %s', async (_label, response, text) => {
    serve();
    server.use(
      http.post(`${API}/leave/requests/preview`, () =>
        HttpResponse.json({ days: 5, dates: [], remainingAfter: 3, enough: true }),
      ),
      http.post(`${API}/leave/requests`, () => response()),
    );
    await renderApp('/leave');
    const user = userEvent.setup();
    await fill(user, 'Annual leave');
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByLabelText('From')).toHaveValue(FUTURE); // nothing is lost
  });
});

// ---------------------------------------------------------------------------------------------------
describe('my requests', () => {
  it('lists requests with status, note and comment, newest first', async () => {
    serve({
      requests: [
        request(1, {
          startDate: '2026-11-02',
          endDate: '2026-11-06',
          reason: 'Family trip',
          status: 'rejected',
          decisionComment: 'Busy period',
        }),
        request(2, {
          startDate: '2026-12-21',
          endDate: '2026-12-21',
          days: 0.5,
          status: 'approved',
          leaveType: { id: SICK, key: 'sick', name: null, color: 'warning', isSick: true },
        }),
      ],
    });
    await renderApp('/leave');
    const list = await screen.findByRole('list', { name: 'Leave requests' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('21 Dec 2026');
    expect(rows[0]).toHaveTextContent('Sick leave');
    expect(rows[0]).toHaveTextContent('0.5 days');
    expect(rows[0]).toHaveTextContent('Approved');
    expect(rows[1]).toHaveTextContent('2 Nov 2026 – 6 Nov 2026');
    expect(rows[1]).toHaveTextContent('Note: Family trip');
    expect(rows[1]).toHaveTextContent('Comment: Busy period');
    expect(rows[1]).toHaveTextContent('Rejected');
  });

  it('says so when there are none', async () => {
    serve({ requests: [] });
    await renderApp('/leave');
    expect(await screen.findByText('You have not requested any leave yet.')).toBeInTheDocument();
  });

  it('offers cancel only where the server allows it and sends it', async () => {
    serve({
      requests: [
        request(1, { canCancel: true }),
        request(2, { canCancel: false, status: 'approved' }),
      ],
    });
    let cancelled = '';
    server.use(
      http.post(`${API}/leave/requests/${uuid(101)}/cancel`, () => {
        cancelled = uuid(101);
        return HttpResponse.json(request(1, { status: 'cancelled' }));
      }),
    );
    await renderApp('/leave');
    const buttons = await screen.findAllByRole('button', { name: 'Cancel request' });
    expect(buttons).toHaveLength(1);
    await userEvent.setup().click(buttons[0]!);
    await waitFor(() => expect(cancelled).toBe(uuid(101)));
  });

  it('shows why a cancel failed', async () => {
    serve({ requests: [request(1, { canCancel: true })] });
    server.use(
      http.post(`${API}/leave/requests/${uuid(101)}/cancel`, () =>
        errorResponse('CONFLICT', 409, { params: { field: 'status' } }),
      ),
    );
    await renderApp('/leave');
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Cancel request' }));
    expect(
      await screen.findByText('This request was already decided or closed.'),
    ).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------------------------------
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
    as('manager');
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
    as('manager');
    serve({ requests: [pending(1, 'Dan')] });
    let asked = 0;
    server.use(
      http.get(`${API}/leave/requests/${uuid(101)}/conflicts`, () => {
        asked += 1;
        return HttpResponse.json({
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
      name: 'Check the project impact of the request of Dan Test',
    });
    expect(asked).toBe(0);
    await user.click(button);
    const projects = await screen.findByRole('region', { name: 'On projects during this time' });
    expect(projects).toHaveTextContent('WEB-1 · Website');
    expect(projects).toHaveTextContent('40% of their time');
    expect(screen.getByText(/WEB-1 · Beta/)).toBeInTheDocument();
    expect(screen.getByText(/WEB-1-3/)).toBeInTheDocument();
    expect(asked).toBe(1);
    await user.click(
      screen.getByRole('button', { name: 'Hide the project impact of the request of Dan Test' }),
    );
    expect(screen.queryByText('WEB-1 · Website')).not.toBeInTheDocument();
  });

  it('says so when nothing is affected, and shows an error when the check fails', async () => {
    as('manager');
    serve({ requests: [pending(1, 'Dan')] });
    server.use(
      http.get(`${API}/leave/requests/${uuid(101)}/conflicts`, () =>
        HttpResponse.json({ assignments: [], milestones: [], tasks: [] }),
      ),
    );
    const { unmount } = await renderApp('/leave?tab=approvals');
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', {
        name: 'Check the project impact of the request of Dan Test',
      }),
    );
    expect(
      await screen.findByText('No projects, milestones or tasks are affected.'),
    ).toBeInTheDocument();
    unmount();

    server.use(
      http.get(`${API}/leave/requests/${uuid(101)}/conflicts`, () =>
        errorResponse('INTERNAL', 500),
      ),
    );
    await renderApp('/leave?tab=approvals');
    await user.click(
      await screen.findByRole('button', {
        name: 'Check the project impact of the request of Dan Test',
      }),
    );
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('offers no impact check on requests the person cannot decide', async () => {
    as('manager');
    serve({ requests: [pending(1, 'Dan', { canApprove: false })] });
    await renderApp('/leave?tab=approvals');
    await screen.findByText('Dan Test');
    expect(screen.queryByRole('button', { name: /project impact/ })).not.toBeInTheDocument();
  });

  it('approves with an optional comment, after a confirmation step', async () => {
    as('manager');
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
    as('manager');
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
    as('manager');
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
    as('manager');
    serve({ requests: [pending(1, 'Dan', { canApprove: false })] });
    await renderApp('/leave?tab=approvals');
    await screen.findByText('Dan Test');
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel request' })).toBeInTheDocument();
  });

  it('says so when nothing is waiting', async () => {
    as('manager');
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

// ---------------------------------------------------------------------------------------------------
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
    as('manager');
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
    as('manager');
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
    as('manager');
    const pagesAsked = servePaged(10);
    await renderApp('/leave?tab=team');
    expect(await screen.findByText('All 10 requests shown')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more requests' })).not.toBeInTheDocument();
    expect(pagesAsked).toEqual([1]);
  });

  it('keeps the loaded cards when the next page fails, and can try again', async () => {
    as('manager');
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
    as('manager');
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
    as('manager');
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

// ---------------------------------------------------------------------------------------------------
describe('settings (HR)', () => {
  function serveSettings(extra: Served = {}) {
    serve(extra);
    const holidays: Holiday[] = [
      {
        id: null,
        date: '2026-01-01',
        key: 'BG.new_year',
        name: null,
        compensates: null,
        country: 'BG',
        halfDay: false,
      },
      {
        id: null,
        date: '2026-05-25',
        key: 'BG.compensation_day',
        name: null,
        compensates: 'BG.culture_day',
        country: 'BG',
        halfDay: false,
      },
      {
        id: uuid(300),
        date: '2026-12-31',
        key: null,
        name: 'Office party',
        compensates: null,
        country: null,
        halfDay: true,
      },
    ];
    const queries: URL[] = [];
    server.use(
      http.get(`${API}/leave/settings`, () =>
        HttpResponse.json({ hideSickTypeFromTeam: false, defaultCountry: 'BG' }),
      ),
      http.get(
        `${API}/leave/holidays`,
        ({ request: r }) => (queries.push(new URL(r.url)), HttpResponse.json(holidays)),
      ),
      http.get(`${API}/org/chart`, () =>
        HttpResponse.json({
          nodes: [
            {
              id: uuid(70),
              firstName: 'Dan',
              lastName: 'Test',
              jobTitle: null,
              managerId: null,
              departmentId: null,
            },
          ],
        }),
      ),
    );
    return queries;
  }

  it('is only for people who manage leave', async () => {
    as('manager');
    serve();
    await renderApp('/leave?tab=settings');
    await screen.findByText('Leave balance');
    expect(screen.queryByText('Leave types')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Settings' })).not.toBeInTheDocument();
  });

  it('lists leave types, marking the built-in ones', async () => {
    as('hr');
    serveSettings();
    await renderApp('/leave?tab=settings');
    const list = await screen.findByRole('list', { name: 'Leave types' });
    expect(within(list).getByText('Annual leave').closest('li')).toHaveTextContent('Built in');
    const fact = (name: string, term: string) =>
      within(within(list).getByText(name).closest('li')!).getByText(term).nextElementSibling;
    expect(fact('Annual leave', 'Per year')).toHaveTextContent('20 days');
    expect(fact('Annual leave', 'Carry-over')).toHaveTextContent('5 days');
    expect(fact('Annual leave', 'Approval')).toHaveTextContent('Needed');
    expect(fact('Sick leave', 'Per year')).toHaveTextContent('No limit');
    expect(fact('Sick leave', 'Carry-over')).toHaveTextContent('None');
    expect(fact('Sick leave', 'Approval')).toHaveTextContent('Automatic');
    expect(screen.queryByRole('heading', { name: 'Inactive' })).not.toBeInTheDocument();
    expect(within(list).getByText('Study leave').closest('li')).not.toHaveTextContent('Built in');
  });

  it('adds a custom type, sending the policy only when it counts against a balance', async () => {
    as('hr');
    serveSettings();
    const bodies: unknown[] = [];
    server.use(
      http.post(
        `${API}/leave/types`,
        async ({ request: r }) => (
          bodies.push(await r.json()),
          HttpResponse.json(TYPES[3], { status: 201 })
        ),
      ),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    await screen.findByText('Leave types');
    await user.click(await screen.findByRole('button', { name: 'Add type' }));
    let form = await screen.findByRole('dialog', { name: 'Add leave type' });
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    expect(await within(form).findByText('This field is required.')).toBeInTheDocument();
    expect(bodies).toEqual([]);
    await user.type(within(form).getByLabelText('Name'), 'Sabbatical');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(await screen.findByText('Leave type saved.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(bodies[0]).toEqual({
      name: 'Sabbatical',
      tracksBalance: false,
      requiresApproval: true,
      isSick: false,
      color: 'primary',
    });

    await user.click(await screen.findByRole('button', { name: 'Add type' }));
    form = await screen.findByRole('dialog', { name: 'Add leave type' });
    await user.type(within(form).getByLabelText('Name'), 'Extra days');
    expect(within(form).getByRole('radio', { name: 'Orange' })).toBeChecked();
    await user.click(within(form).getByRole('radio', { name: 'Blue' }));
    expect(within(form).queryByLabelText('Days per year')).not.toBeInTheDocument();
    await user.click(within(form).getByLabelText('Counts against a yearly allowance'));
    await user.clear(within(form).getByLabelText('Days per year'));
    await user.type(within(form).getByLabelText('Days per year'), '1.25');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    expect(await within(form).findByText('Use whole or half days.')).toBeInTheDocument();
    await user.clear(within(form).getByLabelText('Days per year'));
    await user.type(within(form).getByLabelText('Days per year'), '3.5');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(bodies).toHaveLength(2));
    expect(bodies[1]).toMatchObject({
      name: 'Extra days',
      color: 'info',
      tracksBalance: true,
      allowanceDays: 3.5,
      carryOverMaxDays: 0,
    });
  });

  it('edits a built-in type without offering what defines it, and explains refusals', async () => {
    as('hr');
    serveSettings();
    const bodies: unknown[] = [];
    server.use(
      http.patch(`${API}/leave/types/${ANNUAL}`, async ({ request: r }) => {
        bodies.push(await r.json());
        return errorResponse('CONFLICT', 409, { params: { field: 'in_use' } });
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    const row = (await screen.findByText('Annual leave')).closest('li')!;
    await user.click(within(row).getByRole('button', { name: 'Edit Annual leave' }));
    const edit = await screen.findByRole('dialog', { name: 'Edit Annual leave' });
    expect(within(edit).queryByLabelText('Name')).not.toBeInTheDocument();
    expect(
      within(edit).queryByLabelText('Sick leave (no reason is stored)'),
    ).not.toBeInTheDocument();
    expect(
      within(edit).queryByLabelText('Counts against a yearly allowance'),
    ).not.toBeInTheDocument();
    expect(within(edit).getByLabelText('Days per year')).toHaveValue('20');
    await user.clear(within(edit).getByLabelText('Days per year'));
    await user.type(within(edit).getByLabelText('Days per year'), '25');
    await user.click(within(edit).getByRole('button', { name: 'Save' }));
    expect(await within(edit).findByText(/already has requests/)).toBeInTheDocument();
    expect(within(edit).getByLabelText('Days per year')).toHaveValue('25'); // nothing is lost
    expect(bodies[0]).toEqual({
      requiresApproval: true,
      color: 'success',
      allowanceDays: 25,
      carryOverMaxDays: 5,
      isActive: true,
    });
  });

  it('saves a type whose emptied allowance is hidden by the switch', async () => {
    as('hr');
    serveSettings();
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/leave/types`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json(TYPES[3], { status: 201 });
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Add type' }));
    const form = within(await screen.findByRole('dialog', { name: 'Add leave type' }));
    await user.type(form.getByLabelText('Name'), 'Extra days');
    const tracks = form.getByLabelText('Counts against a yearly allowance');
    await user.click(tracks);
    await user.clear(form.getByLabelText('Days per year'));
    await user.click(tracks);
    await user.click(form.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ name: 'Extra days', tracksBalance: false });
    expect(bodies[0]).not.toHaveProperty('allowanceDays');
  });

  it('keeps the dialog open while a type is being saved', async () => {
    as('hr');
    serveSettings();
    const pending = holdRequest();
    server.use(
      http.patch(`${API}/leave/types/:id`, async () => {
        await pending.held;
        return HttpResponse.json(TYPES[0]);
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Edit Study leave' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Study leave' });
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await expectDialogLocked(user, 'Cancel');
    pending.release();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('sends nothing when the dialog is cancelled or closed with Escape', async () => {
    as('hr');
    serveSettings();
    let sent = 0;
    server.use(
      http.patch(`${API}/leave/types/:id`, () => {
        sent += 1;
        return HttpResponse.json(TYPES[0]);
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    const button = await screen.findByRole('button', { name: 'Edit Study leave' });
    await user.click(button);
    let dialog = await screen.findByRole('dialog', { name: 'Edit Study leave' });
    await user.type(within(dialog).getByLabelText('Name'), ' changed');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(button);
    dialog = await screen.findByRole('dialog', { name: 'Edit Study leave' });
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Study leave'); // starts afresh
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sent).toBe(0);
  });

  it('lists inactive types apart and can switch one on again', async () => {
    as('hr');
    serveSettings();
    const old = type(uuid(5), { name: 'Old type', isActive: false });
    const bodies: unknown[] = [];
    server.use(
      http.get(`${API}/leave/types`, () => HttpResponse.json([...TYPES, old])),
      http.patch(`${API}/leave/types/${uuid(5)}`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json({ ...old, isActive: true });
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    const inactive = await screen.findByRole('list', { name: 'Inactive' });
    expect(within(inactive).getAllByRole('listitem')).toHaveLength(1);
    const active = screen.getByRole('list', { name: 'Leave types' });
    expect(within(active).queryByText('Old type')).not.toBeInTheDocument();
    await user.click(within(inactive).getByRole('button', { name: 'Edit Old type' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Old type' });
    const toggle = within(dialog).getByRole('switch', { name: 'Active' });
    expect(toggle).not.toBeChecked();
    await user.click(toggle);
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ name: 'Old type', isActive: true });
  });

  it('says so when the types cannot be loaded, and tries again', async () => {
    as('hr');
    serveSettings();
    let broken = true;
    server.use(
      http.get(`${API}/leave/types`, () =>
        broken ? errorResponse('INTERNAL', 500) : HttpResponse.json(TYPES),
      ),
    );
    await renderApp('/leave?tab=settings');
    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(screen.queryByRole('list', { name: 'Leave types' })).not.toBeInTheDocument();
    broken = false;
    await userEvent.setup().click(retry);
    expect(await screen.findByRole('list', { name: 'Leave types' })).toBeInTheDocument();
  });

  const holidayGroup = () => screen.findByRole('group', { name: 'Public holidays' });

  it('shows holidays by month with translated names, for the workspace country', async () => {
    as('hr');
    const queries = serveSettings();
    server.use(
      http.get(`${API}/leave/settings`, () =>
        HttpResponse.json({ hideSickTypeFromTeam: false, defaultCountry: 'DE' }),
      ),
    );
    await renderApp('/leave?tab=settings');
    const group = await holidayGroup();
    expect(
      within(group)
        .getAllByRole('heading')
        .map((h) => h.textContent),
    ).toEqual(['January', 'May', 'December']);
    expect(within(group).getByText("New Year's Day")).toBeInTheDocument();
    expect(
      within(group).getByText('Day off for Day of Bulgarian Education and Culture'),
    ).toBeInTheDocument();
    expect(within(group).getByText('Office party').closest('li')).toHaveTextContent(
      'Company day, Half day',
    );
    expect(within(group).getByText('2 public holidays')).toBeInTheDocument();
    expect(within(group).getByText('1 company day')).toBeInTheDocument();
    // the workspace's country from the first request on, never a hard-coded one
    expect(queries.map((q) => q.searchParams.get('country'))).toEqual(['DE']);
    expect(queries[0]?.searchParams.get('year')).toMatch(/^\d{4}$/);
    expect(screen.getByLabelText('Country')).toHaveValue('DE');
  });

  it('keeps the days of a month under its heading and counts them when there are several', async () => {
    as('hr');
    serveSettings();
    const day = (n: number, date: string, name: string): Holiday => ({
      id: uuid(n),
      date,
      key: null,
      name,
      compensates: null,
      country: null,
      halfDay: false,
    });
    server.use(
      http.get(`${API}/leave/holidays`, () =>
        HttpResponse.json([
          day(301, '2026-04-10', 'First'),
          day(302, '2026-04-13', 'Second'),
          day(303, '2026-06-01', 'Third'),
        ]),
      ),
    );
    await renderApp('/leave?tab=settings');
    const group = await holidayGroup();
    const month = (name: string) =>
      within(within(group).getByRole('heading', { name }).closest('section')!);
    expect(month('April').getAllByRole('listitem')).toHaveLength(2);
    expect(month('April').getByText('Second')).toBeInTheDocument();
    expect(month('April').getByText('2 days')).toBeInTheDocument();
    expect(month('June').getAllByRole('listitem')).toHaveLength(1);
    expect(month('June').queryByText('1 day')).not.toBeInTheDocument();
  });

  it('asks for the chosen country and year, and for other countries by their code', async () => {
    as('hr');
    const queries = serveSettings();
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    await holidayGroup();
    const year = Number(queries[0]!.searchParams.get('year'));
    const asked = () => {
      const q = queries.at(-1)!.searchParams;
      return [q.get('country'), q.get('year')];
    };
    // the first of the page: "Adjust a balance" has a year of its own
    const stepper = screen.getAllByRole('group', { name: 'Year' })[0]!;
    await user.click(within(stepper).getByRole('button', { name: 'Next year' }));
    await waitFor(() => expect(asked()).toEqual(['BG', String(year + 1)]));
    const country = screen.getByLabelText('Country');
    await user.selectOptions(country, 'Germany');
    await waitFor(() => expect(asked()).toEqual(['DE', String(year + 1)]));
    const before = queries.length;
    await user.selectOptions(country, 'Other country');
    await user.type(screen.getByLabelText('Country code'), 'F1');
    expect(await screen.findByText('Use a two-letter country code.')).toBeInTheDocument();
    expect(queries).toHaveLength(before); // nothing is asked for an unfinished code
    expect(screen.queryByRole('group', { name: 'Public holidays' })).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText('Country code'));
    await user.type(screen.getByLabelText('Country code'), 'fr');
    await waitFor(() => expect(asked()).toEqual(['FR', String(year + 1)]));
    expect(
      await screen.findByText(/no built-in holidays for this country \(France\)/),
    ).toBeInTheDocument();
  });

  it('adds a company day in a dialog and shows its year', async () => {
    as('hr');
    const queries = serveSettings();
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/leave/holidays`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    await holidayGroup();
    await user.click(screen.getByRole('button', { name: 'Add company day' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add company day' });
    const add = within(dialog).getByRole('button', { name: 'Add' });
    await user.click(add);
    expect(await within(dialog).findAllByText('This field is required.')).toHaveLength(2);
    await user.type(within(dialog).getByLabelText('Date'), '2030-12-24');
    await user.type(within(dialog).getByLabelText('Name'), 'Office closed');
    // "Other country" without a code must not quietly become "everyone"
    await user.selectOptions(within(dialog).getByLabelText('Applies to'), 'Other country');
    await user.click(add);
    expect(await within(dialog).findByText('This field is required.')).toBeInTheDocument();
    expect(bodies).toEqual([]);
    await user.selectOptions(within(dialog).getByLabelText('Applies to'), 'Everyone');
    await user.click(add);
    await waitFor(() =>
      expect(bodies).toEqual([
        { date: '2030-12-24', name: 'Office closed', country: null, halfDay: false },
      ]),
    );
    expect(await screen.findByText('Company day added.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(queries.at(-1)?.searchParams.get('year')).toBe('2030'));
    expect(queries.at(-1)?.searchParams.get('country')).toBe('BG');
  });

  it('sends a half day for one country and moves the list to that country', async () => {
    as('hr');
    const queries = serveSettings();
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/leave/holidays`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    await holidayGroup();
    await user.click(screen.getByRole('button', { name: 'Add company day' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add company day' });
    await user.type(within(dialog).getByLabelText('Date'), '2030-07-14');
    await user.type(within(dialog).getByLabelText('Name'), 'Bastille Day');
    await user.selectOptions(within(dialog).getByLabelText('Applies to'), 'Other country');
    await user.type(within(dialog).getByLabelText('Country code'), 'fr');
    await user.click(within(dialog).getByRole('switch', { name: 'Half day' }));
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(bodies).toEqual([
        { date: '2030-07-14', name: 'Bastille Day', country: 'FR', halfDay: true },
      ]),
    );
    await waitFor(() => expect(queries.at(-1)?.searchParams.get('country')).toBe('FR'));
    expect(screen.getByLabelText('Country')).toHaveDisplayValue('France');
  });

  it('keeps the dialog and what was typed when the date is taken', async () => {
    as('hr');
    serveSettings();
    server.use(
      http.post(`${API}/leave/holidays`, () =>
        errorResponse('CONFLICT', 409, { params: { field: 'date' } }),
      ),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    await holidayGroup();
    await user.click(screen.getByRole('button', { name: 'Add company day' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add company day' });
    await user.type(within(dialog).getByLabelText('Date'), '2030-12-24');
    await user.type(within(dialog).getByLabelText('Name'), 'Dup');
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(
      await within(dialog).findByText('A holiday already exists on this date.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Dup');
  });

  it('deletes a company day only after a question; built-in days cannot be deleted', async () => {
    as('hr');
    serveSettings();
    const deleted: string[] = [];
    server.use(
      http.delete(`${API}/leave/holidays/:id`, ({ params }) => {
        deleted.push(String(params.id));
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    const group = await holidayGroup();
    expect(within(group).getAllByRole('button')).toHaveLength(1); // only the company day
    const bin = within(group).getByRole('button', { name: 'Delete Office party' });
    await user.click(bin);
    let dialog = await screen.findByRole('dialog', { name: 'Delete Office party?' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(deleted).toEqual([]);
    await user.click(bin);
    dialog = await screen.findByRole('dialog', { name: 'Delete Office party?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Company day deleted.')).toBeInTheDocument();
    expect(deleted).toEqual([uuid(300)]);
  });

  it('keeps its dialogs open while a company day is being added or deleted', async () => {
    as('hr');
    serveSettings();
    const adding = holdRequest();
    const deleting = holdRequest();
    server.use(
      http.post(`${API}/leave/holidays`, async () => {
        await adding.held;
        return errorResponse('CONFLICT', 409, { params: { field: 'date' } });
      }),
      http.delete(`${API}/leave/holidays/:id`, async () => {
        await deleting.held;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    const group = await holidayGroup();
    await user.click(screen.getByRole('button', { name: 'Add company day' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add company day' });
    await user.type(within(dialog).getByLabelText('Date'), '2030-12-24');
    await user.type(within(dialog).getByLabelText('Name'), 'Dup');
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    await expectDialogLocked(user, 'Cancel');
    adding.release();
    await within(dialog).findByText('A holiday already exists on this date.');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await user.click(within(group).getByRole('button', { name: 'Delete Office party' }));
    const question = await screen.findByRole('dialog', { name: 'Delete Office party?' });
    await user.click(within(question).getByRole('button', { name: 'Delete' }));
    await expectDialogLocked(user, 'Cancel');
    deleting.release();
    expect(await screen.findByText('Company day deleted.')).toBeInTheDocument();
  });

  it('says so when the holidays cannot be loaded, and tries again', async () => {
    as('hr');
    serveSettings();
    let broken = true;
    server.use(
      http.get(`${API}/leave/holidays`, () =>
        broken ? errorResponse('INTERNAL', 500) : HttpResponse.json([]),
      ),
    );
    await renderApp('/leave?tab=settings');
    const retry = await screen.findByRole('button', { name: 'Try again' });
    broken = false;
    await userEvent.setup().click(retry);
    expect(await holidayGroup()).toBeInTheDocument();
  });

  const cardOf = async (title: string) =>
    (await screen.findByRole('heading', { name: title })).closest<HTMLElement>('.glass')!;

  it('saves the workspace settings and confirms at the bottom of the screen', async () => {
    as('hr');
    serveSettings();
    const bodies: unknown[] = [];
    server.use(
      http.put(`${API}/leave/settings`, async ({ request: r }) => {
        const body = (await r.json()) as object;
        bodies.push(body);
        return HttpResponse.json(body);
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    const card = within(await cardOf('Workspace settings'));
    const country = await card.findByLabelText('Default holiday country');
    expect(country).toHaveValue('BG');
    await user.click(card.getByRole('switch', { name: /Hide the type of sick leave/ }));
    await user.selectOptions(country, 'No default country');
    await user.click(card.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Workspace settings saved.')).toBeInTheDocument();
    expect(bodies).toEqual([{ hideSickTypeFromTeam: true, defaultCountry: null }]);

    // "Other country" without a code is unfinished, never "no default"
    await user.selectOptions(country, 'Other country');
    await user.click(card.getByRole('button', { name: 'Save' }));
    expect(await card.findByText('This field is required.')).toBeInTheDocument();
    await user.type(card.getByLabelText('Country code'), 'D1');
    await user.click(card.getByRole('button', { name: 'Save' }));
    expect(await card.findByText('Use a two-letter country code.')).toBeInTheDocument();
    expect(bodies).toHaveLength(1);
    await user.clear(card.getByLabelText('Country code'));
    await user.type(card.getByLabelText('Country code'), 'fr');
    await user.click(card.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(country).toHaveValue('FR'));
    expect(bodies[1]).toEqual({ hideSickTypeFromTeam: true, defaultCountry: 'FR' });
  });

  it('says when the workspace settings cannot be read and tries again', async () => {
    as('hr');
    serveSettings();
    let broken = true;
    server.use(
      http.get(`${API}/leave/settings`, () =>
        broken
          ? errorResponse('INTERNAL', 500)
          : HttpResponse.json({ hideSickTypeFromTeam: true, defaultCountry: null }),
      ),
    );
    await renderApp('/leave?tab=settings');
    const card = within(await cardOf('Workspace settings'));
    const retry = await card.findByRole('button', { name: 'Try again' });
    broken = false;
    await userEvent.setup().click(retry);
    expect(await card.findByRole('switch')).toBeChecked();
    expect(card.getByLabelText('Default holiday country')).toHaveDisplayValue('No default country');
  });

  it('adjusts a balance, showing the days left before and after', async () => {
    as('hr');
    serveSettings();
    const asked: URL[] = [];
    const bodies: { delta: number }[] = [];
    let remaining = 14.5;
    server.use(
      http.get(`${API}/leave/balances`, ({ request: r }) => {
        const url = new URL(r.url);
        if (url.searchParams.has('employeeId')) asked.push(url);
        return HttpResponse.json(balances({ remaining }));
      }),
      http.post(`${API}/leave/balances/adjustments`, async ({ request: r }) => {
        const body = (await r.json()) as { delta: number };
        bodies.push(body);
        remaining += body.delta;
        return HttpResponse.json(balances({ remaining }).balances[0], { status: 201 });
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    const card = within(await cardOf('Adjust a balance'));
    const submit = card.getByRole('button', { name: 'Adjust balance' });
    await user.click(submit);
    expect(await card.findAllByText('This field is required.')).toHaveLength(2);
    expect(asked).toHaveLength(0);

    await card.findByRole('option', { name: 'Dan Test' }); // the people load after the card
    await user.selectOptions(card.getByLabelText('Employee'), 'Dan Test');
    expect((await card.findByText('Left now')).nextElementSibling).toHaveTextContent('14.5 days');
    expect(card.queryByText('After the change')).not.toBeInTheDocument();
    await user.click(card.getByRole('radio', { name: 'Remove' }));
    await user.type(card.getByLabelText('Days'), '2');
    expect(card.getByText('After the change').nextElementSibling).toHaveTextContent('12.5 days');
    await user.click(submit);
    expect(await screen.findByText('Balance adjusted: 12.5 days left.')).toBeInTheDocument();
    expect(bodies[0]).toMatchObject({ employeeId: uuid(70), leaveTypeId: ANNUAL, delta: -2 });
    expect(card.getByLabelText('Days')).toHaveValue('');
    await waitFor(() =>
      expect(card.getByText('Left now').nextElementSibling).toHaveTextContent('12.5 days'),
    );
  });

  it('never reads the balance of another year, which would create it', async () => {
    as('hr');
    serveSettings();
    const years: (string | null)[] = [];
    server.use(
      http.get(`${API}/leave/balances`, ({ request: r }) => {
        const query = new URL(r.url).searchParams;
        if (query.has('employeeId')) years.push(query.get('year'));
        return HttpResponse.json(balances());
      }),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    const card = within(await cardOf('Adjust a balance'));
    await user.click(card.getByRole('button', { name: 'Next year' }));
    await card.findByRole('option', { name: 'Dan Test' }); // the people load after the card
    await user.selectOptions(card.getByLabelText('Employee'), 'Dan Test');
    expect(await card.findByText(/only shown for the current year/)).toBeInTheDocument();
    expect(card.queryByText('Left now')).not.toBeInTheDocument();
    expect(years).toEqual([]);
  });

  it('keeps the input and says why when an adjustment is refused', async () => {
    as('hr');
    serveSettings();
    server.use(
      http.post(`${API}/leave/balances/adjustments`, () =>
        errorResponse('VALIDATION_FAILED', 400, {
          details: [{ path: 'delta', code: 'below_zero', message: 'x' }],
        }),
      ),
    );
    await renderApp('/leave?tab=settings');
    const user = userEvent.setup();
    const card = within(await cardOf('Adjust a balance'));
    await card.findByRole('option', { name: 'Dan Test' }); // the people load after the card
    await user.selectOptions(card.getByLabelText('Employee'), 'Dan Test');
    await user.click(card.getByRole('radio', { name: 'Remove' }));
    await user.type(card.getByLabelText('Days'), '60');
    await user.click(card.getByRole('button', { name: 'Adjust balance' }));
    expect(await card.findByText(/cannot go below zero/)).toBeInTheDocument();
    expect(card.getByLabelText('Days')).toHaveValue('60');
    await user.type(card.getByLabelText('Days'), '{Backspace}');
    expect(card.queryByText(/cannot go below zero/)).not.toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------------------------------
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

describe('translations', () => {
  const keys = (obj: object, prefix = ''): string[] =>
    Object.entries(obj).flatMap(([k, v]) =>
      typeof v === 'object' && v ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
    );

  it.each([
    ['en', enLeave],
    ['de', deLeave],
    ['bg', bgLeave],
  ])('has a name for every built-in holiday in %s', (_lang, dict) => {
    const available = new Set(keys(dict));
    for (const key of BUILT_IN_HOLIDAY_KEYS) expect(available, key).toContain(`holiday.${key}`);
  });
});
