import { BUILT_IN_HOLIDAY_KEYS } from '@intime/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import bgLeave from '@/i18n/locales/bg/leave.json';
import deLeave from '@/i18n/locales/de/leave.json';
import enLeave from '@/i18n/locales/en/leave.json';
import { initTestI18n } from '@/testing/i18n';
import {
  ANNUAL,
  balances,
  FUTURE,
  FUTURE_END,
  request,
  serve,
  SICK,
  signInAs,
} from '@/testing/leave-fixtures';
import { ME, uuid } from '@/testing/person-fixtures';
import {
  API,
  errorResponse,
  server,
  signedInHandlers,
  userWithPermissions,
} from '@/testing/server';
import { expectDialogLocked, holdRequest, renderApp } from '@/testing/utils';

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
    signInAs('manager');
    serve();
    const { unmount } = await renderApp('/leave');
    expect((await screen.findAllByRole('tab')).map((tab) => tab.textContent)).toEqual([
      'My leave',
      'Approvals',
      'Team',
    ]);
    unmount();
    signInAs('hr');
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
        return HttpResponse.json({
          days: 4.5,
          dates: [],
          remainingAfter: 10,
          enough: true,
          team: { size: 6, away: 2 },
        });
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
    expect(screen.getByText('Teammates away then: 2 of 6')).toBeInTheDocument();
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

  it('says nothing about teammates without a team, and says so when nobody is away', async () => {
    serve();
    let team: { size: number; away: number } | null = null;
    server.use(
      http.post(`${API}/leave/requests/preview`, () =>
        HttpResponse.json({ days: 5, dates: [], remainingAfter: 10, enough: true, team }),
      ),
    );
    await renderApp('/leave');
    const user = userEvent.setup();
    await fill(user, 'Annual leave');
    expect(await screen.findByText('5 working days will be counted.')).toBeInTheDocument();
    expect(screen.queryByText(/Teammates away/)).not.toBeInTheDocument();
    team = { size: 1, away: 0 };
    await user.click(screen.getByLabelText(/Ends at noon/));
    expect(await screen.findByText('Teammates away then: 0 of 1')).toBeInTheDocument();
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
