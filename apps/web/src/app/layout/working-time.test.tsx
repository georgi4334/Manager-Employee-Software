import type { AttendanceStatus, TimeEntry } from '@intime/contracts';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { useReminderStore } from '@/features/attendance/stores/reminder-store';
import { openRecord, record, status } from '@/testing/attendance-fixtures';
import { initTestI18n } from '@/testing/i18n';
import { uuid } from '@/testing/person-fixtures';
import {
  API,
  errorResponse,
  server,
  signedInHandlers,
  userWithPermissions,
} from '@/testing/server';
import { entry, P1, serve, week } from '@/testing/time-fixtures';
import { holdRequest, renderApp, settled } from '@/testing/utils';

/** Checking in and the timer in the header of every page (docs/adr/0051-fewer-clicks.md). */
const TODAY = '2026-10-20';
const CHECKED_IN = {
  date: TODAY,
  startTime: '08:52',
  checkInAt: '2026-10-20T05:52:00.000Z',
};
const working = (o: Parameters<typeof openRecord>[0] = {}) => {
  const open = openRecord({ ...CHECKED_IN, ...o });
  return status({ today: TODAY, open, records: [open] });
};
const running = (o: Partial<TimeEntry> = {}) =>
  entry(9, {
    workDate: TODAY,
    minutes: null,
    running: true,
    source: 'timer',
    startedAt: '2026-10-20T08:40:00.000Z',
    ...o,
  });

/** A server that remembers what it was told, so the header shows what a real one would. */
function serveDay(
  first: { status?: AttendanceStatus; timer?: TimeEntry; weeks?: TimeEntry[][] } = {},
) {
  let today = first.status ?? status({ today: TODAY });
  let timer = first.timer ?? null;
  const calls = { in: [] as unknown[], out: 0, started: [] as unknown[], weeks: 0 };
  server.use(
    http.get(`${API}/attendance/status`, () => HttpResponse.json(today)),
    http.post(`${API}/attendance/check-in`, async ({ request }) => {
      const body = (await request.json()) as { mode: 'office' };
      calls.in.push(body);
      today = working(body);
      return HttpResponse.json(today.open, { status: 201 });
    }),
    http.post(`${API}/attendance/check-out`, () => {
      calls.out += 1;
      const done = record(1, { date: TODAY, minutes: 252 });
      today = status({ today: TODAY, records: [done], minutes: 252 });
      return HttpResponse.json(done);
    }),
    http.get(`${API}/time/timer`, () => HttpResponse.json({ timer })),
    http.post(`${API}/time/timer/start`, async ({ request }) => {
      calls.started.push(await request.json());
      timer = running();
      return HttpResponse.json(timer, { status: 201 });
    }),
    http.post(`${API}/time/timer/stop`, () => {
      timer = null;
      return HttpResponse.json(entry(9));
    }),
    http.get(`${API}/time/week`, () => {
      const entries = first.weeks?.[calls.weeks] ?? [];
      calls.weeks += 1;
      return HttpResponse.json(week({ entries }));
    }),
  );
  return calls;
}
const at = (time: string) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T${time}Z`));
};
afterEach(() => vi.useRealTimers());

const pill = (name: string | RegExp = /^Working time/) => screen.getByRole('button', { name });
const findPill = (name: string) => screen.findByRole('button', { name });
/** Opens the panel on the dashboard; what is in it is asked for through the result. */
async function openPanel() {
  const app = await renderApp('/');
  const user = userEvent.setup();
  await user.click(pill());
  const panel = within(await screen.findByRole('dialog', { name: 'Working time' }));
  return { ...app, user, panel };
}

describe('checking in and out in the header', () => {
  it.each([
    ['Office', 'office'],
    ['Remote', 'remote'],
    ['Field work', 'field'],
  ])('checks in with the place %s', async (label, mode) => {
    at('10:04:00');
    const calls = serveDay();
    const { user, panel } = await openPanel();
    expect(pill('Working time, Check in')).toHaveAttribute('aria-expanded', 'true');
    await user.click(panel.getByRole('button', { name: label }));
    // the panel stays and says what is true now, and the focus is still in it
    const part = await panel.findByRole('region', { name: `Working since 08:52 (${label})` });
    expect(part).toHaveFocus();
    expect(part).toHaveTextContent('Today4:12');
    expect(calls.in).toEqual([{ mode }]);
    expect(pill('Working time, 4:12')).toBeInTheDocument();
  });

  it('checks out, says what was recorded and drops the reminder of that record', async () => {
    at('10:04:00');
    const calls = serveDay({ status: working() });
    useReminderStore.setState({
      reminder: {
        recordId: openRecord().id,
        at: '2026-10-20T13:52:00.000Z',
        time: '16:52',
        lead: 0,
      },
    });
    const { user, panel } = await openPanel();
    expect(useReminderStore.getState().reminder).not.toBeNull();
    await user.click(panel.getByRole('button', { name: 'Check out' }));
    expect(await panel.findByText('Recorded today: 4 h 12 min')).toBeInTheDocument();
    expect(panel.getByRole('region', { name: 'Check in' })).toHaveFocus();
    expect(calls.out).toBe(1);
    expect(pill('Working time, Check in')).toBeInTheDocument();
    await waitFor(() => expect(useReminderStore.getState().reminder).toBeNull());
  });

  it('keeps a reminder of a check-in this tab has not heard of yet', async () => {
    at('05:50:00');
    serveDay();
    await renderApp('/notifications');
    expect(await screen.findByRole('button', { name: 'Working time, Check in' })).toBeVisible();
    // checked in and set a reminder in another tab, which shares it with this one
    at('05:54:00');
    server.use(http.get(`${API}/attendance/status`, () => HttpResponse.json(working())));
    const reminder = {
      recordId: openRecord().id,
      at: '2026-10-20T13:52:00.000Z',
      time: '16:52',
      lead: 0,
    };
    act(() => useReminderStore.setState({ reminder }));
    expect(await screen.findByRole('button', { name: 'Working time, 0:02' })).toBeVisible();
    expect(useReminderStore.getState().reminder).toEqual(reminder);
  });

  it('takes no second tap for a moment: a double tap must not check out again', async () => {
    at('10:04:00');
    const calls = serveDay();
    const { user, panel } = await openPanel();
    await user.click(panel.getByRole('button', { name: 'Office' }));
    const checkOut = await panel.findByRole('button', { name: 'Check out' });
    expect(checkOut).toBeDisabled();
    await user.click(checkOut);
    expect(calls.out).toBe(0);
    await waitFor(() => expect(checkOut).toBeEnabled());
  });

  it("moves today's hours on with every full minute", async () => {
    at('10:04:59.900');
    serveDay({ status: working() });
    await renderApp('/');
    expect(pill('Working time, 4:12')).toBeInTheDocument();
    at('10:05:00');
    expect(await findPill('Working time, 4:13')).toBeInTheDocument();
  });

  it('shows the same hours as the Attendance page', async () => {
    at('10:04:59.900');
    serveDay({ status: working() });
    await renderApp('/attendance');
    expect(screen.getByText('Recorded today: 4 h 12 min')).toBeInTheDocument();
    at('10:05:00');
    expect(await findPill('Working time, 4:13')).toBeInTheDocument();
    expect(await screen.findByText('Recorded today: 4 h 13 min')).toBeInTheDocument();
  });

  it('says on which day a check-out is missing, and why it is refused now', async () => {
    at('10:04:00');
    serveDay({
      status: working({
        date: '2026-10-19',
        startTime: '17:05',
        checkInAt: '2026-10-19T14:05:00.000Z',
      }),
    });
    server.use(
      http.post(`${API}/attendance/check-out`, () =>
        errorResponse('VALIDATION_FAILED', 400, {
          details: [{ path: 'at', code: 'too_long', message: 'x' }],
        }),
      ),
    );
    const { user, panel } = await openPanel();
    expect(pill('Working time, Mon, Check-out missing')).toBeInTheDocument();
    expect(
      panel.getByRole('heading', { name: 'Checked in since Monday 19 Oct, 17:05 (Office)' }),
    ).toBeInTheDocument();
    await user.click(panel.getByRole('button', { name: 'Check out' }));
    expect(await panel.findByText('A record can be at most 16 hours long.')).toBeInTheDocument();
  });

  it('shows what is true when somebody checked in on another device in the meantime', async () => {
    at('10:04:00');
    serveDay();
    const { user, panel } = await openPanel();
    server.use(
      http.get(`${API}/attendance/status`, () => HttpResponse.json(working())),
      http.post(`${API}/attendance/check-in`, () =>
        errorResponse('CONFLICT', 409, { params: { field: 'open' } }),
      ),
    );
    await user.click(panel.getByRole('button', { name: 'Remote' }));
    expect(
      await panel.findByRole('heading', { name: 'Working since 08:52 (Office)' }),
    ).toBeInTheDocument();
    expect(panel.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('does not bring an old refusal back after a change that worked', async () => {
    at('10:04:00');
    serveDay({ status: working() });
    const { user, panel } = await openPanel();
    server.use(
      http.get(`${API}/attendance/status`, () => HttpResponse.json(status({ today: TODAY })), {
        once: true,
      }),
      http.post(`${API}/attendance/check-out`, () =>
        errorResponse('CONFLICT', 409, { params: { field: 'not_open' } }),
      ),
    );
    await user.click(panel.getByRole('button', { name: 'Check out' }));
    const office = await panel.findByRole('button', { name: 'Office' });
    await waitFor(() => expect(office).toBeEnabled());
    await user.click(office);
    expect(await panel.findByRole('button', { name: 'Check out' })).toBeInTheDocument();
    expect(panel.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says in the panel when a check-in did not work, and keeps the places', async () => {
    serveDay();
    server.use(http.post(`${API}/attendance/check-in`, () => HttpResponse.error()));
    const { user, panel } = await openPanel();
    await user.click(panel.getByRole('button', { name: 'Office' }));
    expect(await panel.findByRole('alert')).toHaveTextContent("Can't reach the server.");
    await waitFor(() => expect(panel.getByRole('button', { name: 'Office' })).toBeEnabled());
  });

  it('offers to try again when the status cannot be read', async () => {
    serveDay();
    let asked = 0;
    let broken = true;
    server.use(
      http.get(`${API}/attendance/status`, () => {
        asked += 1;
        return broken
          ? errorResponse('INTERNAL_ERROR', 500)
          : HttpResponse.json(status({ today: TODAY }));
      }),
    );
    const { client, user, panel } = await openPanel();
    await settled(client);
    expect(pill('Working time')).toHaveAttribute('aria-expanded', 'true');
    expect(panel.getByRole('alert')).toHaveTextContent('Something went wrong on our side.');
    // on opening the app and on opening the panel, not over and over
    expect(asked).toBe(2);
    broken = false;
    await user.click(panel.getByRole('button', { name: 'Try again' }));
    expect(await panel.findByRole('button', { name: 'Office' })).toBeInTheDocument();
  });
});

describe('the timer in the header', () => {
  const OPS = { id: uuid(2), code: 'OPS', name: 'Operations' };
  const APP = { id: uuid(3), code: 'APP', name: 'Mobile app' };
  const WEB3 = { id: uuid(9), key: 'WEB-3' };

  it('starts on something worked on lately, shows it running and stops it', async () => {
    at('10:04:00');
    const calls = serveDay({
      weeks: [[entry(1, { project: APP }), entry(2, { project: OPS }), entry(3, { task: WEB3 })]],
    });
    const { user, panel } = await openPanel();
    const part = within(panel.getByRole('region', { name: 'Start the timer' }));
    await part.findByRole('button', { name: 'WEB · Website · WEB-3' });
    expect(part.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'WEB · Website · WEB-3',
      'OPS · Operations',
      'APP · Mobile app',
    ]);
    expect(part.getByRole('link', { name: 'Other project' })).toHaveAttribute('href', '/time');
    expect(calls.weeks).toBe(1);

    await user.click(part.getByRole('button', { name: 'WEB · Website · WEB-3' }));
    const on = await panel.findByRole('region', { name: 'Running on WEB · Website' });
    expect(on).toHaveFocus();
    expect(on).toHaveTextContent('1:24:00');
    expect(calls.started).toEqual([{ projectId: P1, taskId: WEB3.id }]);
    expect(pill('Working time, Check in, Timer running')).toBeInTheDocument();

    const stop = within(on).getByRole('button', { name: 'Stop' });
    expect(stop).toBeDisabled(); // a double tap must not stop it again
    await waitFor(() => expect(stop).toBeEnabled());
    await user.click(stop);
    expect(await panel.findByRole('region', { name: 'Start the timer' })).toHaveFocus();
    expect(pill('Working time, Check in')).toBeInTheDocument();
  });

  it('looks into the week before only when this one has too little to offer', async () => {
    const calls = serveDay({ weeks: [[entry(1)], [entry(2, { project: OPS }), entry(3)]] });
    const { panel } = await openPanel();
    expect(await panel.findByRole('button', { name: 'OPS · Operations' })).toBeInTheDocument();
    expect(panel.getAllByRole('button', { name: 'WEB · Website' })).toHaveLength(1);
    expect(calls.weeks).toBe(2);
  });

  it('leads to My time when there is nothing to start again, and closes', async () => {
    serve(); // what the page itself asks for
    serveDay();
    const { user, panel, router } = await openPanel();
    await user.click(await panel.findByRole('link', { name: 'Choose a project' }));
    expect(router.state.location.pathname).toBe('/time');
    expect(screen.queryByRole('dialog', { name: 'Working time' })).not.toBeInTheDocument();
  });

  it('closes also when My time is the page already', async () => {
    serve();
    serveDay();
    await renderApp('/time');
    const user = userEvent.setup();
    await user.click(pill());
    await user.click(await screen.findByRole('link', { name: 'Choose a project' }));
    expect(screen.queryByRole('dialog', { name: 'Working time' })).not.toBeInTheDocument();
  });

  it('says so when a project is finished by now', async () => {
    serveDay({ weeks: [[entry(1)]] });
    server.use(
      http.post(`${API}/time/timer/start`, () =>
        errorResponse('VALIDATION_FAILED', 400, {
          details: [{ path: 'projectId', code: 'project_closed', message: 'x' }],
        }),
      ),
    );
    const { user, panel } = await openPanel();
    await user.click(await panel.findByRole('button', { name: 'WEB · Website' }));
    expect(await panel.findByText('This project is finished.')).toBeInTheDocument();
  });

  it('does not bring an old refusal back once the other timer is stopped', async () => {
    serveDay({ weeks: [[entry(1)], [entry(1)], [entry(1)], [entry(1)]] });
    const { user, panel } = await openPanel();
    const target = await panel.findByRole('button', { name: 'WEB · Website' });
    server.use(
      http.get(`${API}/time/timer`, () => HttpResponse.json({ timer: running() }), { once: true }),
      http.post(`${API}/time/timer/start`, () =>
        errorResponse('CONFLICT', 409, { params: { field: 'running' } }),
      ),
    );
    await user.click(target);
    const stop = await panel.findByRole('button', { name: 'Stop' });
    await waitFor(() => expect(stop).toBeEnabled());
    await user.click(stop);
    expect(await panel.findByRole('heading', { name: 'Start the timer' })).toBeInTheDocument();
    expect(panel.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('has nothing to stop any more when it was stopped on another device', async () => {
    serveDay({ timer: running() });
    const { user, panel } = await openPanel();
    server.use(
      http.get(`${API}/time/timer`, () => HttpResponse.json({ timer: null })),
      http.post(`${API}/time/timer/stop`, () => errorResponse('NOT_FOUND', 404)),
    );
    await user.click(panel.getByRole('button', { name: 'Stop' }));
    expect(await panel.findByRole('heading', { name: 'Start the timer' })).toBeInTheDocument();
    expect(panel.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('who sees what', () => {
  const noRecord = () =>
    server.use(
      http.get(`${API}/attendance/status`, () => errorResponse('NOT_FOUND', 404)),
      http.get(`${API}/time/timer`, () => errorResponse('FORBIDDEN', 403)),
    );

  it('shows nothing to an account without an employee record, also while it asks again', async () => {
    noRecord();
    const { client } = await renderApp('/');
    const isShown = () => screen.queryByRole('button', { name: /^Working time/ }) !== null;
    expect(isShown()).toBe(false);
    const { held, release } = holdRequest();
    server.use(
      http.get(`${API}/attendance/status`, async () => {
        await held;
        return errorResponse('NOT_FOUND', 404);
      }),
    );
    void client.invalidateQueries();
    await waitFor(() => expect(client.isFetching()).toBe(1));
    expect(isShown()).toBe(false);
    release();
    await settled(client);
    expect(isShown()).toBe(false);
  });

  it('shows and asks nothing without the right to check in or to log time', async () => {
    const asked = vi.fn();
    server.use(
      ...signedInHandlers(userWithPermissions({ 'leave.view': 'own' })),
      http.get(`${API}/attendance/status`, () => {
        asked();
        return HttpResponse.json(status());
      }),
      http.get(`${API}/time/timer`, () => {
        asked();
        return HttpResponse.json({ timer: null });
      }),
    );
    await renderApp('/');
    expect(screen.queryByRole('button', { name: /^Working time/ })).not.toBeInTheDocument();
    expect(asked).not.toHaveBeenCalled();
  });

  it('shows only the clock to somebody who may not log time', async () => {
    serveDay({ timer: running() });
    server.use(...signedInHandlers(userWithPermissions({ 'attendance.record': 'own' })));
    const { panel } = await openPanel();
    expect(pill('Working time, Check in')).toBeInTheDocument();
    expect(panel.getByRole('button', { name: 'Office' })).toBeInTheDocument();
    expect(panel.queryByRole('button', { name: 'Stop' })).not.toBeInTheDocument();
  });

  it('shows only the timer to somebody who may not check in', async () => {
    serveDay({ status: working(), timer: running() });
    server.use(...signedInHandlers(userWithPermissions({ 'time.log': 'own' })));
    const { panel } = await openPanel();
    expect(pill('Working time, Timer, Timer running')).toBeInTheDocument();
    expect(panel.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
    expect(panel.queryByRole('button', { name: 'Check out' })).not.toBeInTheDocument();
  });

  it.each([
    ['de', 'Arbeitszeit, Einstempeln', 'Homeoffice'],
    ['bg', 'Работно време, Начало на работа', 'Отдалечено'],
  ] as const)('speaks %s', async (language, name, place) => {
    await initTestI18n(language);
    serveDay();
    await renderApp('/');
    await userEvent.setup().click(pill(name));
    expect(await screen.findByRole('button', { name: place })).toBeInTheDocument();
  });
});

describe('the panel', () => {
  const panelOf = () => screen.queryByRole('dialog', { name: 'Working time' });

  it('closes with Escape and gives the focus back to the pill', async () => {
    serveDay();
    const { user } = await openPanel();
    await user.tab();
    await user.keyboard('{Escape}');
    expect(panelOf()).not.toBeInTheDocument();
    expect(pill()).toHaveFocus();
    expect(pill()).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes with a tap outside, with the pill itself and when the page changes', async () => {
    serveDay();
    const { user, router } = await openPanel();
    await user.click(screen.getByRole('main'));
    expect(panelOf()).not.toBeInTheDocument();
    await user.click(pill());
    expect(panelOf()).toBeInTheDocument();
    await user.click(pill());
    expect(panelOf()).not.toBeInTheDocument();
    await user.click(pill());
    await router.navigate('/profile');
    await waitFor(() => expect(panelOf()).not.toBeInTheDocument());
  });

  it('makes way when the focus moves on to the bell', async () => {
    serveDay();
    const { user } = await openPanel();
    const bell = screen.getByRole('button', { name: /^Notifications/ });
    bell.focus();
    await waitFor(() => expect(panelOf()).not.toBeInTheDocument());
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('dialog', { name: 'Notifications' })).toBeInTheDocument();
  });

  it('lifts the header above the phone bar while it is open', async () => {
    serveDay();
    const { user } = await openPanel();
    const header = screen.getByRole('banner');
    expect(header).toHaveClass('has-[[data-clock-panel]]:z-40');
    expect(header.matches(':has([data-clock-panel])')).toBe(true);
    await user.keyboard('{Escape}');
    expect(header.matches(':has([data-clock-panel])')).toBe(false);
  });
});
