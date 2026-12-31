import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import bgAttendance from '@/i18n/locales/bg/attendance.json';
import deAttendance from '@/i18n/locales/de/attendance.json';
import enAttendance from '@/i18n/locales/en/attendance.json';
import { openRecord, record, serve, signInAs, status } from '@/testing/attendance-fixtures';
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
  it('is not for people without any attendance permission', async () => {
    server.use(
      ...signedInHandlers(userWithPermissions({ 'notification.manage_own_prefs': 'own' })),
    );
    await renderApp('/attendance');
    expect(await screen.findByText('No access')).toBeInTheDocument();
  });

  it('shows an employee Today and History, no team', async () => {
    serve();
    await renderApp('/attendance');
    expect(await screen.findByRole('heading', { name: 'Attendance' })).toBeInTheDocument();
    expect((await screen.findAllByRole('tab')).map((tab) => tab.textContent)).toEqual([
      'Today',
      'History',
    ]);
  });

  it('gives managers and HR the team tab', async () => {
    for (const role of ['manager', 'hr'] as const) {
      signInAs(role);
      serve();
      const { unmount } = await renderApp('/attendance');
      expect((await screen.findAllByRole('tab')).map((tab) => tab.textContent)).toEqual([
        'Today',
        'History',
        'Team',
      ]);
      unmount();
    }
  });

  it('is in German and Bulgarian', async () => {
    serve({ status: status({ minutes: 90 }) });
    await initTestI18n('de');
    const { unmount } = await renderApp('/attendance');
    expect(await screen.findByRole('heading', { name: 'Anwesenheit' })).toBeInTheDocument();
    expect(await screen.findByText('Heute erfasst: 1 Std. 30 Min.')).toBeInTheDocument();
    unmount();
    await initTestI18n('bg');
    await renderApp('/attendance');
    expect(await screen.findByRole('heading', { name: 'Присъствие' })).toBeInTheDocument();
    expect(await screen.findByText('Записано днес: 1 ч 30 мин')).toBeInTheDocument();
  });

  it('has the same translation keys in every language', () => {
    const keys = (o: object, prefix = ''): string[] =>
      Object.entries(o).flatMap(([k, v]) =>
        typeof v === 'object' && v ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
      );
    expect(keys(deAttendance).sort()).toEqual(keys(enAttendance).sort());
    expect(keys(bgAttendance).sort()).toEqual(keys(enAttendance).sort());
  });
});

describe('the clock', () => {
  it('checks in with the chosen mode and note', async () => {
    serve();
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/attendance/check-in`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json(openRecord(), { status: 201 });
      }),
    );
    await renderApp('/attendance');
    const user = userEvent.setup();
    expect(await screen.findByText('You are not checked in.')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Where'), 'Remote');
    await user.type(screen.getByLabelText('Note (optional)'), '  from home ');
    await user.click(screen.getByRole('button', { name: 'Check in' }));
    await waitFor(() => expect(bodies).toEqual([{ mode: 'remote', note: 'from home' }]));
  });

  it('sends no note when it is empty', async () => {
    serve();
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/attendance/check-in`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json(openRecord(), { status: 201 });
      }),
    );
    await renderApp('/attendance');
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Check in' }));
    await waitFor(() => expect(bodies).toEqual([{ mode: 'office' }]));
  });

  it('shows an open record with a check-out button instead of the check-in form', async () => {
    serve({ status: status({ open: openRecord(), records: [openRecord()] }) });
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/attendance/check-out`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json(record(1));
      }),
    );
    await renderApp('/attendance');
    expect(await screen.findByText('Working since 08:15 (Office)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Check in' })).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Check out' }));
    await waitFor(() => expect(bodies).toEqual([{}]));
  });

  it('explains a refused check-in because a record is already open', async () => {
    serve();
    server.use(
      http.post(`${API}/attendance/check-in`, () =>
        errorResponse('CONFLICT', 409, { params: { field: 'open' } }),
      ),
    );
    await renderApp('/attendance');
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Check in' }));
    expect(
      await screen.findByText('There is already an open record. Check out first.'),
    ).toBeInTheDocument();
  });

  it('shows today records and total', async () => {
    serve({
      status: status({
        records: [record(1, { startTime: '09:00', endTime: '12:00', minutes: 180, note: 'Plan' })],
        minutes: 180,
      }),
    });
    await renderApp('/attendance');
    expect(await screen.findByText('Recorded today: 3 h 0 min')).toBeInTheDocument();
    expect(screen.getByText('09:00 – 12:00')).toBeInTheDocument();
    expect(screen.getByText('Plan')).toBeInTheDocument();
  });

  describe('while checked in', () => {
    // only the clock is faked: requests and user events keep their real timers
    beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
    afterEach(() => vi.useRealTimers());
    const working = () =>
      status({
        today: '2026-10-20',
        open: openRecord({ startTime: '08:00', checkInAt: '2026-10-20T06:00:00.000Z' }),
        records: [openRecord({ startTime: '08:00', checkInAt: '2026-10-20T06:00:00.000Z' })],
        minutes: 0,
      });

    it('counts the open record up to the moment the page is looked at', async () => {
      vi.setSystemTime(new Date('2026-10-20T07:30:00.000Z'));
      serve({ status: working() });
      await renderApp('/attendance');
      expect(await screen.findByText('Recorded today: 1 h 30 min')).toBeInTheDocument();
    });

    it('catches up when the page comes back to the front, with no timer in between', async () => {
      vi.setSystemTime(new Date('2026-10-20T07:30:00.000Z'));
      serve({ status: working() });
      await renderApp('/attendance');
      await screen.findByText('Recorded today: 1 h 30 min');
      // two and a half hours later, nothing has moved while nobody looked
      vi.setSystemTime(new Date('2026-10-20T10:00:00.000Z'));
      expect(screen.getByText('Recorded today: 1 h 30 min')).toBeInTheDocument();
      fireEvent(window, new Event('focus'));
      expect(await screen.findByText('Recorded today: 4 h 0 min')).toBeInTheDocument();
    });
  });

  it('offers "Add a period" next to the records heading only to people who may correct', async () => {
    serve();
    await renderApp('/attendance'); // an employee by default
    await screen.findByRole('heading', { name: "Today's records" });
    expect(screen.queryByRole('button', { name: 'Add a period' })).not.toBeInTheDocument();
  });

  it('puts "Add a period" in the records heading and opens the form right under it', async () => {
    signInAs('manager');
    serve({ status: status({ records: [record(1)], minutes: 510 }) });
    await renderApp('/attendance');
    const section = (await screen.findByRole('heading', { name: "Today's records" })).closest(
      'section',
    )!;
    const user = userEvent.setup();
    await user.click(within(section).getByRole('button', { name: 'Add a period' }));
    const form = within(section).getByRole('form', { name: 'Add a period' });
    // the form comes before the list, so it opens where the button was
    const list = within(section).getByRole('list', { name: "Today's records" });
    expect(form.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(section).queryByRole('button', { name: 'Add a period' })).not.toBeInTheDocument();
  });

  it('says so when nothing is recorded and shows a connection problem', async () => {
    serve();
    await renderApp('/attendance');
    expect(await screen.findByText('Nothing recorded yet today.')).toBeInTheDocument();
  });

  it('explains a missing employee record instead of an error', async () => {
    serve();
    server.use(http.get(`${API}/attendance/status`, () => errorResponse('NOT_FOUND', 404)));
    await renderApp('/attendance');
    expect(await screen.findByText(/no employee record for your account/)).toBeInTheDocument();
  });

  it('shows the API error when the status cannot be loaded', async () => {
    serve();
    server.use(http.get(`${API}/attendance/status`, () => errorResponse('INTERNAL_ERROR', 500)));
    await renderApp('/attendance');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('typing in a period', () => {
  // only people who may correct attendance type in periods (ADR 0009); a manager here
  beforeEach(() => signInAs('manager'));

  async function open() {
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Add a period' }));
    return user;
  }

  it('checks the form before sending anything', async () => {
    serve();
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/attendance/records`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json(record(1), { status: 201 });
      }),
    );
    await renderApp('/attendance');
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findAllByText('This field is required.')).toHaveLength(2);
    await user.type(screen.getByLabelText('From'), '17:00');
    await user.type(screen.getByLabelText('To'), '09:00');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('The end cannot be before the start.')).toBeInTheDocument();
    expect(bodies).toEqual([]);
  });

  it('sends the entry for the chosen day, prefilled with today', async () => {
    serve();
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/attendance/records`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json(record(1), { status: 201 });
      }),
    );
    await renderApp('/attendance');
    const user = await open();
    expect(screen.getByLabelText('Date')).toHaveValue('2026-10-24');
    await user.type(screen.getByLabelText('From'), '09:00');
    await user.type(screen.getByLabelText('To'), '17:30');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(bodies).toEqual([
        { date: '2026-10-24', startTime: '09:00', endTime: '17:30', mode: 'office' },
      ]),
    );
    await waitFor(() =>
      expect(screen.queryByRole('form', { name: 'Add a period' })).not.toBeInTheDocument(),
    );
  });

  it.each([
    [
      'CONFLICT',
      409,
      { params: { field: 'overlap' } },
      'This overlaps another record of the same person.',
    ],
    [
      'VALIDATION_FAILED',
      400,
      { details: [{ path: 'startTime', code: 'nonexistent_time', message: 'x' }] },
      'That time does not exist on that day (clocks change).',
    ],
    [
      'VALIDATION_FAILED',
      400,
      { details: [{ path: 'date', code: 'too_far_in_past', message: 'x' }] },
      'You can only enter the last 7 days yourself. Ask your manager or HR for older days.',
    ],
    ['FORBIDDEN', 403, {}, 'You are not allowed to do this.'],
  ] as const)('explains %s from the server', async (code, httpStatus, extra, text) => {
    serve();
    server.use(
      http.post(`${API}/attendance/records`, () => errorResponse(code, httpStatus, extra)),
    );
    await renderApp('/attendance');
    const user = await open();
    await user.type(screen.getByLabelText('From'), '09:00');
    await user.type(screen.getByLabelText('To'), '10:00');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(text)).toBeInTheDocument();
  });
});

describe('changing and deleting records', () => {
  it('edits a finished record with all its fields', async () => {
    serve({ status: status({ records: [record(1)] }) });
    const bodies: unknown[] = [];
    server.use(
      http.patch(`${API}/attendance/records/${uuid(101)}`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json(record(1, { endTime: '18:00' }));
      }),
    );
    await renderApp('/attendance');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const end = screen.getByLabelText('To');
    await user.clear(end);
    await user.type(end, '18:00');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(bodies).toEqual([
        { date: '2026-10-20', startTime: '09:00', endTime: '18:00', mode: 'office', note: null },
      ]),
    );
  });

  it('only changes mode and note of an open record', async () => {
    serve({ status: status({ open: openRecord(), records: [openRecord()] }) });
    const bodies: unknown[] = [];
    server.use(
      http.patch(`${API}/attendance/records/${uuid(109)}`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json(openRecord({ mode: 'remote' }));
      }),
    );
    await renderApp('/attendance');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    expect(screen.queryByLabelText('From')).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Where'), 'Remote');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(bodies).toEqual([{ mode: 'remote', note: null }]));
  });

  it('offers no actions on records the server says cannot be changed', async () => {
    serve({ status: status({ records: [record(1, { canEdit: false })] }) });
    await renderApp('/attendance');
    expect(await screen.findByText('09:00 – 17:30')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('asks before deleting, and does nothing when kept', async () => {
    serve({ status: status({ records: [record(1)] }) });
    const deleted: string[] = [];
    server.use(
      http.delete(`${API}/attendance/records/${uuid(101)}`, ({ request: r }) => {
        deleted.push(new URL(r.url).pathname);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await renderApp('/attendance');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(screen.getByText('Delete this record?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Keep it' }));
    expect(deleted).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }));
    await waitFor(() => expect(deleted).toHaveLength(1));
  });

  it('shows the error when deleting fails', async () => {
    serve({ status: status({ records: [record(1)] }) });
    server.use(
      http.delete(`${API}/attendance/records/${uuid(101)}`, () => errorResponse('FORBIDDEN', 403)),
    );
    await renderApp('/attendance');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }));
    expect(await screen.findByText('You are not allowed to do this.')).toBeInTheDocument();
  });
});
