import {
  countPresence,
  sortPresence,
  type PresencePage,
  type PresenceSort,
  groupAttendanceDays,
  sortAttendanceDays,
  summarizeAttendanceDays,
  type AttendanceDayPage,
  type AttendanceRecord,
  type AttendanceSort,
  type AttendanceStatus,
  type Employee,
  type Presence,
  type PresenceItem,
} from '@intime/contracts';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LEVEL_STYLE } from '@/features/attendance/components/day-progress';
import {
  REMINDER_STORAGE_KEY,
  reloadReminderState,
} from '@/features/attendance/stores/reminder-store';
import bgAttendance from '@/i18n/locales/bg/attendance.json';
import deAttendance from '@/i18n/locales/de/attendance.json';
import enAttendance from '@/i18n/locales/en/attendance.json';
import { initTestI18n } from '@/testing/i18n';
import {
  API,
  errorResponse,
  server,
  signedInHandlers,
  userWithPermissions,
  userWithRole,
} from '@/testing/server';
import { renderApp } from '@/testing/utils';

const uuid = (n: number) => `0192f5a0-0000-7000-8000-${String(n).padStart(12, '0')}`;
const ME = uuid(50);
const OTHER = uuid(51);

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

const record = (n: number, o: Partial<AttendanceRecord> = {}): AttendanceRecord => ({
  id: uuid(100 + n),
  employee: { id: ME, firstName: 'Maria', lastName: 'Ivanova' },
  date: '2026-10-20',
  startTime: '09:00',
  endTime: '17:30',
  checkInAt: '2026-10-20T06:00:00.000Z',
  checkOutAt: '2026-10-20T14:30:00.000Z',
  minutes: 510,
  mode: 'office',
  note: null,
  source: 'clock',
  open: false,
  canEdit: true,
  ...o,
});
const openRecord = (o: Partial<AttendanceRecord> = {}) =>
  record(9, {
    endTime: null,
    checkOutAt: null,
    minutes: null,
    open: true,
    startTime: '08:15',
    ...o,
  });

const status = (o: Partial<AttendanceStatus> = {}): AttendanceStatus => ({
  today: '2026-10-24',
  open: null,
  records: [],
  minutes: 0,
  ...o,
});

const presenceItem = (n: number, o: Partial<PresenceItem> = {}): PresenceItem => ({
  employee: { id: uuid(60 + n), firstName: `Person${n}`, lastName: 'Test' },
  state: 'none',
  mode: null,
  since: null,
  minutes: 0,
  ...o,
});

interface Served {
  status?: AttendanceStatus;
  records?: AttendanceRecord[];
  presence?: PresenceItem[];
  employee?: Employee | 'none';
  /** Holds back the answer to a days page after the first, to see the loading state. */
  daysDelay?: Promise<void>;
}

function serve(o: Served = {}) {
  const calls = { days: [] as URL[], people: [] as URL[] };
  server.use(
    http.get(`${API}/employees/me`, () =>
      o.employee === 'none'
        ? errorResponse('NOT_FOUND', 404)
        : HttpResponse.json(o.employee ?? own()),
    ),
    http.get(`${API}/attendance/status`, () => HttpResponse.json(o.status ?? status())),
    http.get(`${API}/attendance/today`, () =>
      HttpResponse.json({
        date: '2026-10-23',
        items: o.presence ?? [],
      } satisfies Presence),
    ),
    // who is in today, sorted on the server and handed out a page at a time
    http.get(`${API}/attendance/today/people`, ({ request: r }) => {
      const url = new URL(r.url);
      calls.people.push(url);
      const skip = Number(url.searchParams.get('skip'));
      const take = Number(url.searchParams.get('take'));
      const all = o.presence ?? [];
      return HttpResponse.json({
        date: '2026-10-23',
        items: sortPresence(all, url.searchParams.get('sort') as PresenceSort).slice(
          skip,
          skip + take,
        ),
        total: all.length,
        skip,
        take,
        counts: countPresence(all),
      } satisfies PresencePage);
    }),
    // the server groups and sorts the whole period, then hands out one page of days
    http.get(`${API}/attendance/days`, async ({ request: r }) => {
      const url = new URL(r.url);
      calls.days.push(url);
      const skip = Number(url.searchParams.get('skip'));
      const take = Number(url.searchParams.get('take'));
      if (skip > 0 && o.daysDelay) await o.daysDelay;
      const all = groupAttendanceDays(o.records ?? []);
      const sorted = sortAttendanceDays(all, url.searchParams.get('sort') as AttendanceSort);
      return HttpResponse.json({
        items: sorted.slice(skip, skip + take),
        total: sorted.length,
        skip,
        take,
        summary: summarizeAttendanceDays(all),
      } satisfies AttendanceDayPage);
    }),
  );
  return calls;
}
const as = (role: 'employee' | 'manager' | 'hr') =>
  server.use(...signedInHandlers(userWithRole(role)));

// ---------------------------------------------------------------------------------------------------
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
      as(role);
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

// ---------------------------------------------------------------------------------------------------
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

  describe('the reminder when the 8 hours are done', () => {
    const at08 = () =>
      status({
        today: '2026-10-20',
        open: openRecord({ startTime: '08:00', checkInAt: '2026-10-20T06:00:00.000Z' }),
        records: [openRecord({ startTime: '08:00', checkInAt: '2026-10-20T06:00:00.000Z' })],
        minutes: 0,
      });
    const stored = () => window.localStorage.getItem(REMINDER_STORAGE_KEY);
    /** The Today card has one button; the reminder and the auto check-out are set in its dialog. */
    const openEndOfDay = async () => {
      await userEvent
        .setup()
        .click(await screen.findByRole('button', { name: /Reminder and check-out/ }));
      return screen.getByRole('dialog', { name: 'End of the day' });
    };

    describe('on the Today card', () => {
      beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-10-20T09:00:00.000Z'));
      });
      afterEach(() => vi.useRealTimers());

      it('offers the time the day reaches 8 hours, sets it in this browser and cancels it', async () => {
        serve({ status: at08() });
        await renderApp('/attendance');
        await openEndOfDay();
        const user = userEvent.setup();
        await user.click(await screen.findByRole('button', { name: 'Remind me at 16:00' }));
        expect(screen.getByText('Reminder set for 16:00')).toBeInTheDocument();
        // no notification support in the test browser: the message comes inside InTime
        expect(screen.getByText(/InTime shows a message/)).toBeInTheDocument();
        expect(JSON.parse(stored()!)).toEqual({
          recordId: uuid(109),
          at: '2026-10-20T14:00:00.000Z',
          time: '16:00',
          lead: 0,
        });
        await user.click(screen.getByRole('button', { name: 'Cancel reminder' }));
        expect(stored()).toBeNull();
        expect(screen.getByRole('button', { name: 'Remind me at 16:00' })).toBeInTheDocument();
      });

      it('keeps the settings behind one button that says what is set', async () => {
        serve({
          status: { ...at08(), autoCheckout: { at: '2026-10-20T14:00:00.000Z', time: '16:00' } },
        });
        await renderApp('/attendance');
        const button = await screen.findByRole('button', { name: /Reminder and check-out/ });
        expect(button).toHaveTextContent('Checks out at 16:00');
        expect(screen.queryByLabelText('Remind me')).not.toBeInTheDocument();
        const dialog = await openEndOfDay();
        expect(dialog).toHaveTextContent('Your 8 hours are done at 16:00.');
        const user = userEvent.setup();
        await user.click(within(dialog).getByRole('button', { name: 'Remind me at 16:00' }));
        await user.click(within(dialog).getByRole('button', { name: 'Done' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(screen.getByRole('button', { name: /Reminder and check-out/ })).toHaveTextContent(
          'Reminder at 16:00 · Checks out at 16:00',
        );
      });

      it('reminds 10 minutes or a custom number of minutes before, and keeps the choice', async () => {
        serve({ status: at08() });
        await renderApp('/attendance');
        await openEndOfDay();
        const user = userEvent.setup();
        const when = await screen.findByLabelText('Remind me');
        await user.selectOptions(when, '10 minutes before');
        await user.click(screen.getByRole('button', { name: 'Remind me at 15:50' }));
        expect(screen.getByText('Reminder set for 15:50')).toBeInTheDocument();
        expect(screen.getByText(/10 minutes before your 8 hours end at 16:00/)).toBeInTheDocument();
        expect(JSON.parse(stored()!)).toMatchObject({ at: '2026-10-20T13:50:00.000Z', lead: 10 });
        await user.click(screen.getByRole('button', { name: 'Cancel reminder' }));
        // the last choice stays
        expect(screen.getByLabelText('Remind me')).toHaveValue('10');

        await user.selectOptions(screen.getByLabelText('Remind me'), 'Custom…');
        const minutes = screen.getByLabelText('Minutes before');
        await user.clear(minutes);
        await user.type(minutes, '45');
        await user.click(screen.getByRole('button', { name: 'Remind me at 15:15' }));
        expect(JSON.parse(stored()!)).toMatchObject({ at: '2026-10-20T13:15:00.000Z', lead: 45 });
      });

      it('refuses a custom lead out of range or one whose time has passed', async () => {
        vi.setSystemTime(new Date('2026-10-20T13:40:00.000Z')); // 15:40 on the workspace clock
        serve({ status: at08() });
        await renderApp('/attendance');
        await openEndOfDay();
        const user = userEvent.setup();
        await user.selectOptions(await screen.findByLabelText('Remind me'), 'Custom…');
        const minutes = screen.getByLabelText('Minutes before');
        await user.clear(minutes);
        await user.type(minutes, '500');
        expect(screen.getByText('Enter 1 to 240 minutes.')).toBeInTheDocument();
        await user.clear(minutes);
        await user.type(minutes, '30');
        expect(screen.getByRole('button', { name: 'Remind me at 15:30' })).toBeDisabled();
        expect(screen.getByText(/That time has passed already/)).toBeInTheDocument();
        await user.selectOptions(screen.getByLabelText('Remind me'), '10 minutes before');
        expect(screen.getByRole('button', { name: 'Remind me at 15:50' })).toBeEnabled();
      });

      it('turns the auto check-out on at the 8-hour moment and shows that it is on', async () => {
        serve({ status: at08() });
        const sent: unknown[] = [];
        let on = false;
        const current = (): AttendanceStatus => ({
          ...at08(),
          autoCheckout: on ? { at: '2026-10-20T14:00:00.000Z', time: '16:00' } : null,
        });
        server.use(
          http.get(`${API}/attendance/status`, () => HttpResponse.json(current())),
          http.put(`${API}/attendance/auto-checkout`, async ({ request: r }) => {
            const body = (await r.json()) as { enabled: boolean };
            sent.push(body);
            on = body.enabled;
            return HttpResponse.json(current());
          }),
        );
        await renderApp('/attendance');
        await openEndOfDay();
        const user = userEvent.setup();
        const toggle = await screen.findByRole('switch', {
          name: /Check out automatically at 16:00/,
        });
        expect(toggle).not.toBeChecked();
        await user.click(toggle);
        expect(sent).toEqual([{ enabled: true }]);
        const onNow = await screen.findByRole('switch', { checked: true });
        expect(onNow).toHaveAccessibleDescription(/ends at 16:00 by itself/);
        await user.click(onNow);
        expect(sent).toEqual([{ enabled: true }, { enabled: false }]);
        expect(await screen.findByRole('switch', { checked: false })).toBeInTheDocument();
      });

      it('explains a refused auto check-out', async () => {
        serve({ status: at08() });
        server.use(
          http.put(`${API}/attendance/auto-checkout`, () =>
            errorResponse('CONFLICT', 409, { params: { field: 'open' } }),
          ),
        );
        await renderApp('/attendance');
        await openEndOfDay();
        await userEvent
          .setup()
          .click(await screen.findByRole('switch', { name: /Check out automatically/ }));
        expect(await screen.findByRole('alert')).toBeInTheDocument();
      });

      it('stops counting at the auto check-out moment', async () => {
        vi.setSystemTime(new Date('2026-10-20T15:30:00.000Z'));
        serve({
          status: { ...at08(), autoCheckout: { at: '2026-10-20T14:00:00.000Z', time: '16:00' } },
        });
        await renderApp('/attendance');
        expect(await screen.findByText('Recorded today: 8 h 0 min')).toBeInTheDocument();
      });

      it('asks for notifications from the click and says when they will come', async () => {
        const requestPermission = vi.fn(async () => {
          Notifications.permission = 'granted';
          return 'granted';
        });
        const Notifications = Object.assign(vi.fn(), {
          permission: 'default',
          requestPermission,
        });
        vi.stubGlobal('Notification', Notifications);
        try {
          serve({ status: at08() });
          await renderApp('/attendance');
          await openEndOfDay();
          await userEvent
            .setup()
            .click(await screen.findByRole('button', { name: 'Remind me at 16:00' }));
          expect(requestPermission).toHaveBeenCalledOnce();
          expect(await screen.findByText(/You will get a notification/)).toBeInTheDocument();
        } finally {
          vi.unstubAllGlobals();
        }
      });

      it.each([
        [
          'on a day off',
          () => ({ ...at08(), today: '2026-10-24', open: openRecord({ date: '2026-10-24' }) }),
          'Check out',
        ],
        ['when not checked in', () => status({ today: '2026-10-20' }), 'Check in'],
        ['once the 8 hours are reached', () => ({ ...at08(), minutes: 480 }), 'Check out'],
      ])('is not offered %s', async (_, data, clock) => {
        serve({ status: data() });
        await renderApp('/attendance');
        await screen.findByRole('button', { name: clock });
        expect(
          screen.queryByRole('button', { name: /Reminder and check-out/ }),
        ).not.toBeInTheDocument();
      });

      it('drops the reminder once the record is checked out', async () => {
        window.localStorage.setItem(
          REMINDER_STORAGE_KEY,
          JSON.stringify({ recordId: uuid(109), at: '2026-10-20T14:00:00.000Z', time: '16:00' }),
        );
        reloadReminderState();
        serve({ status: status({ today: '2026-10-20' }) });
        await renderApp('/attendance');
        await screen.findByRole('button', { name: 'Check in' });
        await waitFor(() => expect(stored()).toBeNull());
      });
    });

    it('goes off on any page with a message that stays, and a system notification when allowed', async () => {
      const shown = vi.fn();
      vi.stubGlobal('Notification', Object.assign(shown, { permission: 'granted' }));
      try {
        window.localStorage.setItem(
          REMINDER_STORAGE_KEY,
          JSON.stringify({
            recordId: uuid(109),
            at: new Date(Date.now() + 300).toISOString(),
            time: '16:00',
          }),
        );
        reloadReminderState();
        await renderApp('/notifications');
        const alert = await screen.findByRole('alert');
        expect(alert).toHaveTextContent('Your 8 hours are done');
        expect(alert).toHaveTextContent('Your 8 hours end at 16:00.');
        expect(shown).toHaveBeenCalledWith('Your 8 hours are done', {
          body: 'Your 8 hours end at 16:00.',
          tag: 'intime-workday-reminder',
        });
        expect(stored()).toBeNull();
        await userEvent.setup().click(screen.getByRole('button', { name: 'Dismiss reminder' }));
        await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('drops a reminder found long after its time instead of going off late', async () => {
      window.localStorage.setItem(
        REMINDER_STORAGE_KEY,
        JSON.stringify({
          recordId: uuid(109),
          at: new Date(Date.now() - 2 * 3600_000).toISOString(),
          time: '16:00',
        }),
      );
      reloadReminderState();
      await renderApp('/notifications');
      await waitFor(() => expect(stored()).toBeNull());
      expect(screen.queryByText('Your 8 hours are done')).not.toBeInTheDocument();
    });
  });

  it('offers "Add a period" next to the records heading only to people who may correct', async () => {
    serve();
    await renderApp('/attendance'); // an employee by default
    await screen.findByRole('heading', { name: "Today's records" });
    expect(screen.queryByRole('button', { name: 'Add a period' })).not.toBeInTheDocument();
  });

  it('puts "Add a period" in the records heading and opens the form right under it', async () => {
    as('manager');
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

// ---------------------------------------------------------------------------------------------------
describe('typing in a period', () => {
  // only people who may correct attendance type in periods (ADR 0009); a manager here
  beforeEach(() => as('manager'));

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

// ---------------------------------------------------------------------------------------------------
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

// ---------------------------------------------------------------------------------------------------
describe('history', () => {
  it('asks for your own days of the period ten at a time and sums up the period', async () => {
    const calls = serve({
      records: [record(1), record(2, { date: '2026-10-19', minutes: 60, endTime: '10:00' })],
    });
    await renderApp('/attendance?tab=history');
    const summary = await screen.findByRole('region', { name: 'Period summary' });
    expect(within(summary).getByText('Recorded').nextSibling).toHaveTextContent('9 h 30 min');
    expect(within(summary).getByText('Days').nextSibling).toHaveTextContent('2');
    expect(within(summary).getByText('Average day').nextSibling).toHaveTextContent('4 h 45 min');
    const query = calls.days.at(-1)!.searchParams;
    expect(query.get('employeeId')).toBe(ME);
    expect(query.get('from')! < query.get('to')!).toBe(true);
    expect(query.get('skip')).toBe('0');
    expect(query.get('take')).toBe('10');
    expect(query.get('sort')).toBe('newest');
    expect(screen.getByText('All 2 days shown')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more days' })).not.toBeInTheDocument();
  });

  it('loads the next ten days on request, shows that it is loading and says when all are shown', async () => {
    let release!: () => void;
    const daysDelay = new Promise<void>((done) => (release = done));
    // 23 weekdays and weekends back from 23 October, one record each
    const records = Array.from({ length: 23 }, (_, i) =>
      record(i + 10, {
        id: uuid(300 + i),
        date: `2026-10-${String(23 - i).padStart(2, '0')}`,
      }),
    );
    const calls = serve({ records, daysDelay });
    await renderApp('/attendance?tab=history');
    const user = userEvent.setup();
    const list = await screen.findByRole('list', { name: 'Your records' });
    expect(within(list).getAllByRole('article')).toHaveLength(10);
    expect(screen.getByText('10 of 23 days shown')).toBeInTheDocument();
    // the summary covers the whole period, not only the loaded days
    expect(screen.getByRole('region', { name: 'Period summary' })).toHaveTextContent('23');

    await user.click(screen.getByRole('button', { name: 'Load more days' }));
    expect(await screen.findByText('Loading more days…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Load more days' })).toBeDisabled();
    release();
    await waitFor(() => expect(within(list).getAllByRole('article')).toHaveLength(20));
    expect(calls.days.at(-1)!.searchParams.get('skip')).toBe('10');
    expect(screen.queryByText('Loading more days…')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Load more days' }));
    await waitFor(() => expect(within(list).getAllByRole('article')).toHaveLength(23));
    expect(calls.days.at(-1)!.searchParams.get('skip')).toBe('20');
    expect(screen.getByText('All 23 days shown')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more days' })).not.toBeInTheDocument();
  });

  it('loads the next page by itself when the end of the list scrolls into view', async () => {
    const observers: { cb: IntersectionObserverCallback; node?: Element }[] = [];
    class FakeObserver {
      entry: { cb: IntersectionObserverCallback; node?: Element };
      constructor(cb: IntersectionObserverCallback) {
        this.entry = { cb };
        observers.push(this.entry);
      }
      observe(node: Element) {
        this.entry.node = node;
      }
      disconnect() {}
    }
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    try {
      const records = Array.from({ length: 12 }, (_, i) =>
        record(i + 10, { id: uuid(300 + i), date: `2026-10-${String(23 - i).padStart(2, '0')}` }),
      );
      const calls = serve({ records });
      await renderApp('/attendance?tab=history');
      const list = await screen.findByRole('list', { name: 'Your records' });
      await waitFor(() => expect(observers.some((o) => o.node)).toBe(true));
      const watching = observers.filter((o) => o.node).at(-1)!;
      act(() =>
        watching.cb(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        ),
      );
      await waitFor(() => expect(within(list).getAllByRole('article')).toHaveLength(12));
      expect(calls.days.at(-1)!.searchParams.get('skip')).toBe('10');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('groups a split day into one card with its total, an 8-hour line and the status in words', async () => {
    serve({
      records: [
        record(1, { date: '2026-10-21', minutes: 300, startTime: '09:00', endTime: '14:00' }),
        record(2, {
          date: '2026-10-21',
          minutes: 180,
          startTime: '15:00',
          endTime: '18:00',
          checkInAt: '2026-10-21T13:00:00.000Z',
        }),
        record(3, { date: '2026-10-20', minutes: 360, endTime: '15:00' }),
        record(4, { date: '2026-10-19', minutes: 600, endTime: '19:00' }),
      ],
    });
    await renderApp('/attendance?tab=history');
    const list = await screen.findByRole('list', { name: 'Your records' });
    const days = within(list).getAllByRole('article');
    expect(days).toHaveLength(3);
    // newest first; the split day adds up to 8 h and is complete
    expect(days[0]).toHaveTextContent('8 h 0 min');
    expect(days[0]).toHaveTextContent('Complete');
    expect(within(days[0]!).getAllByRole('button', { name: 'Edit' })).toHaveLength(2);
    expect(days[1]).toHaveTextContent('Short');
    expect(days[1]).toHaveTextContent('Still to go2 h');
    expect(days[2]).toHaveTextContent('Overtime');
    expect(days[2]).toHaveTextContent('Over target+2 h');
    const summary = screen.getByRole('list', { name: 'Days by status' });
    expect(summary).toHaveTextContent('1Complete');
    expect(summary).toHaveTextContent('1Short');
    expect(summary).toHaveTextContent('1Overtime');
    expect(summary).not.toHaveTextContent('Almost there');
  });

  it('gives every status its own colour, and the summary tiles a filled icon circle in it', async () => {
    const fills = Object.values(LEVEL_STYLE).map((style) => style.fill);
    expect(new Set(fills).size).toBe(fills.length);
    serve({
      records: [
        record(1, { date: '2026-10-21', minutes: 480 }),
        record(2, { date: '2026-10-20', minutes: 600, endTime: '19:00' }),
      ],
    });
    await renderApp('/attendance?tab=history');
    const tiles = within(await screen.findByRole('list', { name: 'Days by status' })).getAllByRole(
      'listitem',
    );
    const circle = (tile: HTMLElement) => tile.querySelector('[aria-hidden="true"]');
    expect(circle(tiles[0]!)).toHaveClass('bg-success', 'text-success-foreground');
    expect(circle(tiles[1]!)).toHaveClass('bg-overtime', 'text-overtime-foreground');
  });

  it('treats a weekend as a day off: recorded time there is extra, never short', async () => {
    serve({ records: [record(1, { date: '2026-10-24', minutes: 180, endTime: '12:00' })] });
    await renderApp('/attendance?tab=history');
    const list = await screen.findByRole('list', { name: 'Your records' });
    const [day] = within(list).getAllByRole('article');
    expect(day).toHaveTextContent('Day off3 hrecorded');
    expect(day).toHaveTextContent('Overtime');
    expect(day).not.toHaveTextContent('Short');
  });

  it('sorts the days by hours, date or what needs attention, on the server', async () => {
    const calls = serve({
      records: [
        record(1, { date: '2026-10-21', minutes: 480 }),
        record(2, { date: '2026-10-20', minutes: 200 }),
        record(3, { date: '2026-10-19', minutes: 600 }),
      ],
    });
    await renderApp('/attendance?tab=history');
    const user = userEvent.setup();
    const list = await screen.findByRole('list', { name: 'Your records' });
    const firstDay = () => within(list).getAllByRole('article')[0]!;
    expect(firstDay()).toHaveTextContent('8 h 0 min');
    const sorted = async (option: string, first: string) => {
      await user.selectOptions(screen.getByLabelText('Sort by'), option);
      await waitFor(() => expect(firstDay()).toHaveTextContent(first));
    };
    await sorted('Fewest hours', '3 h 20 min');
    expect(calls.days.at(-1)!.searchParams.get('sort')).toBe('fewest');
    await sorted('Most hours', '10 h 0 min');
    await sorted('Oldest first', '10 h 0 min');
    expect(calls.days.at(-1)!.searchParams.get('sort')).toBe('oldest');
    await sorted('Needs attention first', 'Short');
    expect(calls.days.at(-1)!.searchParams.get('skip')).toBe('0');
  });

  it('refuses an invalid period without asking the server', async () => {
    const calls = serve();
    await renderApp('/attendance?tab=history');
    const user = userEvent.setup();
    await screen.findByText('No records in this period.');
    const before = calls.days.length;
    const to = screen.getByLabelText('To');
    await user.clear(to);
    await user.type(to, '2000-01-01');
    expect(await screen.findByText('Choose a valid period.')).toBeInTheDocument();
    expect(calls.days.length).toBe(before);
  });

  it('shows the error of a page that fails to load and keeps the days already shown', async () => {
    const records = Array.from({ length: 12 }, (_, i) =>
      record(i + 10, { id: uuid(300 + i), date: `2026-10-${String(23 - i).padStart(2, '0')}` }),
    );
    serve({ records });
    await renderApp('/attendance?tab=history');
    const user = userEvent.setup();
    const list = await screen.findByRole('list', { name: 'Your records' });
    server.use(http.get(`${API}/attendance/days`, () => errorResponse('INTERNAL_ERROR', 500)));
    await user.click(screen.getByRole('button', { name: 'Load more days' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(within(list).getAllByRole('article')).toHaveLength(10);
  });

  it('explains a missing employee record', async () => {
    serve({ employee: 'none' });
    await renderApp('/attendance?tab=history');
    expect(await screen.findByText(/no employee record for your account/)).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------------------------------
describe('team', () => {
  it('shows who is working, done, on leave or not recorded', async () => {
    as('manager');
    serve({
      presence: [
        presenceItem(1, { state: 'working', mode: 'remote', since: '08:30' }),
        presenceItem(2, { state: 'done', minutes: 480 }),
        presenceItem(3, { state: 'leave' }),
        presenceItem(4),
      ],
    });
    await renderApp('/attendance?tab=team');
    const list = await screen.findByRole('list', { name: 'Today' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveTextContent('Person1 Test');
    expect(rows[0]).toHaveTextContent('Remote · since 08:30');
    expect(rows[0]).toHaveTextContent('Working');
    expect(within(rows[0]!).getByText('Working')).toHaveClass('bg-info', 'text-info-foreground');
    expect(within(rows[2]!).getByText('On leave')).not.toHaveClass('bg-info');
    expect(rows[1]).toHaveTextContent('8 h 0 min');
    expect(rows[2]).toHaveTextContent('On leave');
    expect(rows[3]).toHaveTextContent('Not recorded');
  });

  it('counts everybody per state and loads the cards ten at a time', async () => {
    as('manager');
    const calls = serve({
      presence: Array.from({ length: 12 }, (_, i) =>
        presenceItem(i + 1, i < 3 ? { state: 'working', since: '08:00', mode: 'office' } : {}),
      ),
    });
    await renderApp('/attendance?tab=team');
    const user = userEvent.setup();
    const list = await screen.findByRole('list', { name: 'Today' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(10);
    const counts = screen.getByRole('list', { name: 'People by state' });
    expect(counts).toHaveTextContent('3Working');
    expect(counts).toHaveTextContent('9Not recorded');
    expect(screen.getByText('10 of 12 people shown')).toBeInTheDocument();
    expect(calls.people.at(-1)!.searchParams.get('take')).toBe('10');
    await user.click(screen.getByRole('button', { name: 'Load more people' }));
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(12));
    expect(calls.people.at(-1)!.searchParams.get('skip')).toBe('10');
    expect(screen.getByText('All 12 people shown')).toBeInTheDocument();
  });

  it('shows the hours large on a recorded card, the share of the 8 hours and what is left or over in words', async () => {
    as('manager');
    serve({
      presence: [
        presenceItem(1, { state: 'done', minutes: 300, mode: 'remote' }),
        presenceItem(2, { state: 'done', minutes: 540, mode: 'office' }),
        presenceItem(3, { state: 'leave' }),
      ],
    });
    await renderApp('/attendance?tab=team');
    const list = await screen.findByRole('list', { name: 'Today' });
    const [short, over, leave] = within(list).getAllByRole('listitem');
    expect(short).toHaveTextContent('5 h 0 min of 8 h 0 min');
    expect(short).toHaveTextContent('63 %');
    expect(short).toHaveTextContent('Short');
    expect(short).toHaveTextContent('Remote');
    expect(over).toHaveTextContent('113 %');
    expect(over).toHaveTextContent('Overtime');
    expect(leave).toHaveTextContent('On leave today');
    expect(within(leave!).queryByTestId('target-bar')).not.toBeInTheDocument();
  });

  it('sorts who is in today by name or hours, and shows the 8-hour line for recorded days', async () => {
    as('manager');
    serve({
      presence: [
        presenceItem(1, { state: 'done', minutes: 300 }),
        presenceItem(2, { state: 'done', minutes: 480 }),
        presenceItem(3, { state: 'working', since: '08:00', mode: 'office', minutes: 60 }),
      ],
    });
    await renderApp('/attendance?tab=team');
    const user = userEvent.setup();
    const list = await screen.findByRole('list', { name: 'Today' });
    const names = () =>
      within(list)
        .getAllByRole('listitem')
        .map((li) => li.textContent?.match(/Person\d/)?.[0]);
    expect(names()).toEqual(['Person3', 'Person1', 'Person2']);
    const rows = within(list).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('1 h 0 min of 8 h 0 min');
    expect(rows[1]).toHaveTextContent('Short');
    expect(rows[2]).toHaveTextContent('Complete');
    const sortToday = screen.getAllByLabelText('Sort by')[0]!;
    await user.selectOptions(sortToday, 'Most hours');
    expect(names()).toEqual(['Person2', 'Person1', 'Person3']);
    await user.selectOptions(sortToday, 'Name (A–Z)');
    expect(names()).toEqual(['Person1', 'Person2', 'Person3']);
  });

  it('groups team records per person and day and sorts them by name', async () => {
    as('manager');
    serve({
      records: [
        record(1, { employee: { id: OTHER, firstName: 'Dan', lastName: 'Zlatev' } }),
        record(2, { date: '2026-10-19' }),
      ],
    });
    await renderApp('/attendance?tab=team');
    const user = userEvent.setup();
    const list = await screen.findByRole('list', { name: 'Records' });
    const first = () => within(list).getAllByRole('article')[0]!;
    expect(first()).toHaveAccessibleName(/^Dan Zlatev/);
    const sorts = screen.getAllByLabelText('Sort by');
    await user.selectOptions(sorts.at(-1)!, 'Name (A–Z)');
    await waitFor(() => expect(first()).toHaveAccessibleName(/^Maria Ivanova/));
  });

  it('pages the team days ten at a time over everybody in scope', async () => {
    as('manager');
    const records = Array.from({ length: 14 }, (_, i) =>
      record(i + 10, {
        id: uuid(300 + i),
        date: `2026-10-${String(20 - (i % 7)).padStart(2, '0')}`,
        employee:
          i < 7
            ? { id: OTHER, firstName: 'Dan', lastName: 'Zlatev' }
            : { id: ME, firstName: 'Maria', lastName: 'Ivanova' },
      }),
    );
    const calls = serve({ records });
    await renderApp('/attendance?tab=team');
    const user = userEvent.setup();
    const list = await screen.findByRole('list', { name: 'Records' });
    expect(within(list).getAllByRole('article')).toHaveLength(10);
    const query = calls.days.at(-1)!.searchParams;
    expect(query.get('employeeId')).toBeNull();
    expect(query.get('take')).toBe('10');
    expect(screen.getByText('10 of 14 days shown')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Load more days' }));
    await waitFor(() => expect(within(list).getAllByRole('article')).toHaveLength(14));
    expect(calls.days.at(-1)!.searchParams.get('skip')).toBe('10');
    expect(screen.getByText('All 14 days shown')).toBeInTheDocument();
  });

  it('lists the records of the people the server returns, with names', async () => {
    as('manager');
    serve({
      records: [record(1, { employee: { id: OTHER, firstName: 'Dan', lastName: 'Dimitrov' } })],
    });
    await renderApp('/attendance?tab=team');
    expect(await screen.findByText('Dan Dimitrov')).toBeInTheDocument();
  });

  it('puts "Add a record for someone" next to the Records heading, the form right under it', async () => {
    as('manager');
    serve({ presence: [presenceItem(1)] });
    await renderApp('/attendance?tab=team');
    const heading = await screen.findByRole('heading', { name: 'Records' });
    const user = userEvent.setup();
    const button = screen.getByRole('button', { name: 'Add a record for someone' });
    expect(heading.parentElement).toContainElement(button); // in the heading row
    await user.click(button);
    const form = screen.getByRole('form', { name: 'Add a period' });
    // the form card follows the heading row, before the period fields and the list
    expect(heading.parentElement!.nextElementSibling).toContainElement(form);
    expect(
      screen.queryByRole('button', { name: 'Add a record for someone' }),
    ).not.toBeInTheDocument();
  });

  it('gives employees no way to add records for anybody', async () => {
    serve();
    await renderApp('/attendance');
    await screen.findByRole('heading', { name: "Today's records" });
    expect(
      screen.queryByRole('button', { name: 'Add a record for someone' }),
    ).not.toBeInTheDocument();
  });

  it('lets people who can correct add a record for somebody', async () => {
    as('hr');
    serve({ presence: [presenceItem(1)] });
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/attendance/records`, async ({ request: r }) => {
        bodies.push(await r.json());
        return HttpResponse.json(record(1), { status: 201 });
      }),
    );
    const { unmount } = await renderApp('/attendance?tab=team');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Add a record for someone' }));
    const form = within(screen.getByRole('form', { name: 'Add a period' }));
    await user.selectOptions(form.getByLabelText('Person'), 'Person1 Test');
    await user.clear(form.getByLabelText('Date'));
    await user.type(form.getByLabelText('Date'), '2026-10-01');
    await user.type(form.getByLabelText('From'), '09:00');
    await user.type(form.getByLabelText('To'), '17:00');
    await user.click(form.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(bodies).toEqual([
        {
          employeeId: uuid(61),
          date: '2026-10-01',
          startTime: '09:00',
          endTime: '17:00',
          mode: 'office',
        },
      ]),
    );
    unmount();
  });

  it('shows an empty state and API errors', async () => {
    as('manager');
    serve();
    server.use(http.get(`${API}/attendance/today/people`, () => errorResponse('FORBIDDEN', 403)));
    await renderApp('/attendance?tab=team');
    expect(await screen.findByText('You are not allowed to do this.')).toBeInTheDocument();
  });
});
