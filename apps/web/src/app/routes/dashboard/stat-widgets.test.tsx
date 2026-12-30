import {
  addDays,
  todayIn,
  weekStartOf,
  type DashboardLayout,
  type DashboardWidget,
  type GrantedPermissions,
} from '@intime/contracts';
import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API, server, signedInHandlers, userWithPermissions } from '@/testing/server';
import { renderApp } from '@/testing/utils';

/* Figure cards (docs/adr/0045-dashboard-charts.md, "Figure cards"): one number, then a small chart and its words. */

const uuid = (n: number) => `0192f5a0-0000-7000-8000-${String(n).padStart(12, '0')}`;
const person = (n: number, firstName: string, lastName: string) => ({
  id: uuid(n),
  firstName,
  lastName,
});
const today = () => todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone);

function wideScreen() {
  const original = window.matchMedia;
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query.includes('min-width'),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  return () => {
    window.matchMedia = original;
  };
}

function show(
  widgets: DashboardWidget[],
  spans: DashboardLayout['spans'],
  permissions: GrantedPermissions,
) {
  server.use(...signedInHandlers(userWithPermissions(permissions)));
  server.use(
    http.get(`${API}/dashboard/layout`, () =>
      HttpResponse.json({ widgets, spans, isDefault: false, canEdit: false }),
    ),
    http.get(`${API}/notifications`, () =>
      HttpResponse.json({ items: [], unreadCount: 0, nextCursor: null }),
    ),
  );
}

const figure = async (title: string) => screen.findByRole('link', { name: new RegExp(title) });

const presence = () => ({
  date: today(),
  items: [
    {
      employee: person(1, 'Maria', 'Kova'),
      state: 'working',
      mode: 'office',
      since: '08:00',
      minutes: 120,
    },
    {
      employee: person(2, 'Lukas', 'Bauer'),
      state: 'working',
      mode: 'remote',
      since: '09:00',
      minutes: 60,
    },
    {
      employee: person(3, 'Sofia', 'Ivanova'),
      state: 'done',
      mode: 'office',
      since: null,
      minutes: 480,
    },
    { employee: person(4, 'Dan', 'Petrov'), state: 'leave', mode: null, since: null, minutes: 0 },
    { employee: person(5, 'Eva', 'Lang'), state: 'none', mode: null, since: null, minutes: 0 },
  ],
});

const request = (
  n: number,
  employee: ReturnType<typeof person>,
  start: number,
  waited: number,
) => ({
  id: uuid(100 + n),
  employee,
  leaveType: null,
  masked: true,
  startDate: addDays(today(), start),
  endDate: addDays(today(), start + 1),
  halfDayStart: false,
  halfDayEnd: false,
  days: 2,
  status: 'pending',
  reason: null,
  decisionComment: null,
  decidedAt: null,
  createdAt: new Date(Date.now() - waited * 864e5).toISOString(),
  canApprove: true,
  canCancel: false,
});

describe('figure cards', () => {
  let restore: (() => void) | undefined;
  afterEach(() => {
    restore?.();
    restore = undefined;
  });

  it('in today: who is in of everybody, the split by state, and at a quarter no faces', async () => {
    restore = wideScreen();
    show(['stat_presence'], [1], { 'attendance.view': 'all' });
    server.use(http.get(`${API}/attendance/today`, () => HttpResponse.json(presence())));
    await renderApp('/');
    const card = await figure('In today');
    expect(await within(card).findByText('3')).toBeInTheDocument();
    expect(within(card).getByText('of 5 people in today')).toBeInTheDocument();
    expect(within(card).getByText('Working').nextSibling).toHaveTextContent('2');
    expect(within(card).getByText('On leave').nextSibling).toHaveTextContent('1');
    expect(within(card).queryByText('Working now')).not.toBeInTheDocument();
  });

  it('in today, wider: initials of who is working, where they work, and who is on leave', async () => {
    restore = wideScreen();
    show(['stat_presence'], [3], { 'attendance.view': 'all' });
    server.use(http.get(`${API}/attendance/today`, () => HttpResponse.json(presence())));
    await renderApp('/');
    const card = await figure('In today');
    expect(await within(card).findByText('Working now')).toBeInTheDocument();
    expect(within(card).getByText('MK')).toBeInTheDocument();
    expect(within(card).getByText('Maria Kova and Lukas Bauer')).toBeInTheDocument();
    expect(within(card).getByText('Office').nextSibling).toHaveTextContent('2');
    expect(within(card).getByText('Remote').nextSibling).toHaveTextContent('1');
    expect(within(card).getByText('On leave: Dan Petrov')).toBeInTheDocument();
  });

  it('pending approvals: urgency, waiting time and the next requests (shares the inbox query)', async () => {
    restore = wideScreen();
    show(['stat_approvals'], [2], { 'leave.approve': 'all' });
    const params: string[] = [];
    server.use(
      http.get(`${API}/leave/requests`, ({ request: req }) => {
        params.push(new URL(req.url).searchParams.get('pageSize') ?? '');
        return HttpResponse.json({
          items: [
            request(1, person(1, 'Maria', 'Kova'), 2, 0.2),
            request(2, person(2, 'Lukas', 'Bauer'), 20, 3),
            request(3, person(3, 'Sofia', 'Ivanova'), 5, 6.5),
          ],
          total: 3,
          page: 1,
          pageSize: 100,
        });
      }),
    );
    await renderApp('/');
    const card = await figure('Pending approvals');
    expect(await within(card).findByText('2 start within a week')).toBeInTheDocument();
    expect(within(card).getByText('Oldest waits 6 days')).toBeInTheDocument();
    expect(within(card).getByRole('list', { name: 'Requests by waiting time' })).toHaveTextContent(
      'Waiting under 2 days: 1Waiting 2–5 days: 1Waiting over 5 days: 1',
    );
    // a half lists the two soonest starts
    expect(within(card).getByText('Maria Kova')).toBeInTheDocument();
    expect(within(card).getByText('Sofia Ivanova')).toBeInTheDocument();
    expect(within(card).queryByText('Lukas Bauer')).not.toBeInTheDocument();
    expect(params.every((p) => p === '100')).toBe(true);
  });

  it('pending approvals with nothing waiting says so and draws nothing', async () => {
    show(['stat_approvals'], [1], { 'leave.approve': 'all' });
    await renderApp('/');
    const card = await figure('Pending approvals');
    expect(await within(card).findByText('Nothing waiting for you')).toBeInTheDocument();
    expect(card.querySelector('[data-state]')).toBeNull();
  });

  it('my hours: progress to the week, billable share, and days after today are empty', async () => {
    restore = wideScreen();
    show(['stat_hours'], [2], { 'time.log': 'own' });
    const start = weekStartOf(today());
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
    const project = { id: uuid(50), code: 'WEB', name: 'Website' };
    server.use(
      http.get(`${API}/time/week`, () =>
        HttpResponse.json({
          weekStart: start,
          employee: person(1, 'Maria', 'Kova'),
          status: null,
          timesheetId: null,
          entries: [
            { id: uuid(60), workDate: today(), minutes: 300, isBillable: true, project },
            { id: uuid(61), workDate: today(), minutes: 100, isBillable: false, project },
          ],
          days: days.map((date) => ({ date, minutes: date === today() ? 400 : 0 })),
          totalMinutes: 400,
          billableMinutes: 300,
          canSubmit: true,
        }),
      ),
    );
    await renderApp('/');
    const card = await figure('My hours this week');
    expect(await within(card).findByText('75 % billable')).toBeInTheDocument();
    expect(within(card).getByText('6:40 of 40:00')).toBeInTheDocument();
    const values = within(card).getByRole('list', { name: 'Hours per day' });
    expect(values.children).toHaveLength(7);
    const future = days.filter((d) => d > today()).length;
    expect(card.querySelectorAll('[data-state="future"]')).toHaveLength(future);
    expect(card.querySelectorAll('[data-today]')).toHaveLength(1);
    expect(within(values).queryAllByText(/not yet/)).toHaveLength(future);
  });

  it('team workload: who is over-booked, workday columns against 100 % and planned of available', async () => {
    restore = wideScreen();
    show(['stat_workload'], [2], { 'capacity.view': 'all' });
    server.use(
      http.get(`${API}/capacity`, ({ request: req }) => {
        const from = new URL(req.url).searchParams.get('from')!;
        const member = (n: number, name: [string, string], level: string, planned: number) => ({
          employee: person(n, ...name),
          availableMinutes: 2400,
          plannedMinutes: planned * 5,
          loggedMinutes: 0,
          overtimeMinutes: 0,
          freeMinutes: 0,
          level,
          days: Array.from({ length: 7 }, (_, i) => ({
            date: addDays(from, i),
            availableMinutes: i < 5 ? 480 : 0,
            plannedMinutes: i < 5 ? planned : 0,
            loggedMinutes: 0,
            status: i < 5 ? 'busy' : 'off',
          })),
          projects: [],
        });
        return HttpResponse.json({
          from,
          to: addDays(from, 6),
          items: [
            member(1, ['Maria', 'Kova'], 'over', 720),
            member(2, ['Lukas', 'Bauer'], 'free', 120),
          ],
          total: 2,
          page: 1,
          pageSize: 50,
        });
      }),
    );
    await renderApp('/');
    const card = await figure('Team workload');
    expect(await within(card).findByText('1 over-booked')).toBeInTheDocument();
    expect(within(card).getByText('Maria Kova')).toBeInTheDocument();
    expect(within(card).getByText('1 with free time')).toBeInTheDocument();
    expect(within(card).getByText('70:00 planned of 80:00')).toBeInTheDocument();
    // weekends are left out: five workdays at (720 + 120) / 960 = 88 %
    const values = within(card).getByRole('list', { name: 'Planned per workday' });
    expect(values.children).toHaveLength(5);
    expect(values).toHaveTextContent(/: 88 %/);
    expect(card.querySelector('[data-state="over"]')).toBeNull();
  });

  it('team workload marks a day above 100 % in the danger colour', async () => {
    show(['stat_workload'], [1], { 'capacity.view': 'all' });
    server.use(
      http.get(`${API}/capacity`, ({ request: req }) => {
        const from = new URL(req.url).searchParams.get('from')!;
        return HttpResponse.json({
          from,
          to: addDays(from, 6),
          items: [
            {
              employee: person(1, 'Maria', 'Kova'),
              availableMinutes: 2400,
              plannedMinutes: 2640,
              loggedMinutes: 0,
              overtimeMinutes: 0,
              freeMinutes: 0,
              level: 'over',
              days: Array.from({ length: 7 }, (_, i) => ({
                date: addDays(from, i),
                availableMinutes: i < 5 ? 480 : 0,
                plannedMinutes: i === 0 ? 720 : i < 5 ? 480 : 0,
                loggedMinutes: 0,
                status: i < 5 ? 'busy' : 'off',
              })),
              projects: [],
            },
          ],
          total: 1,
          page: 1,
          pageSize: 50,
        });
      }),
    );
    await renderApp('/');
    const card = await figure('Team workload');
    expect(await within(card).findByText('1 over-booked')).toBeInTheDocument();
    const over = card.querySelectorAll('[data-state="over"]');
    expect(over).toHaveLength(1);
    expect(over[0]!.querySelector('.bg-danger')).not.toBeNull();
  });
});
