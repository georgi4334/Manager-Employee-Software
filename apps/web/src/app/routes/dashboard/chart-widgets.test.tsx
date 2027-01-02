import {
  addDays,
  daysBetween,
  MAX_REPORT_DAYS,
  type Analytics,
  type DashboardLayout,
  type DashboardWidget,
  type GrantedPermissions,
  todayIn,
} from '@intime/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API, server, signedInHandlers, userWithPermissions } from '@/testing/server';
import { renderApp } from '@/testing/utils';

/* Chart widgets (docs/adr/0045-dashboard-charts.md): values in text, withheld and empty states, a view per width. */

const uuid = (n: number) => `0192f5a0-0000-7000-8000-${String(n).padStart(12, '0')}`;

const week = (i: number, minutes: number) => ({ weekStart: addDays('2026-09-28', i * 7), minutes });

const analytics = (o: Partial<Analytics> = {}): Analytics => ({
  from: '2026-09-28',
  to: '2026-12-20',
  population: 12,
  people: {
    headcount: 12,
    hires: 2,
    leavers: 1,
    byDepartment: [
      { id: uuid(1), name: 'Engineering', count: 8 },
      { id: null, name: null, count: 4 },
    ],
    byEmploymentType: [{ type: 'full_time', count: 12 }],
  },
  absence: {
    days: 20,
    pendingRequests: 3,
    daysPerPerson: 1.5,
    byType: [
      { key: 'annual', name: null, days: 15 },
      { key: 'sick', name: null, days: 5 },
    ],
  },
  attendance: {
    records: 40,
    workedMinutes: 19200,
    byMode: [
      { mode: 'office', records: 30 },
      { mode: 'remote', records: 10 },
    ],
  },
  time: {
    loggedMinutes: 9000,
    billablePercent: 75,
    approvedPercent: 50,
    weeks: Array.from({ length: 12 }, (_, i) => week(i, (i + 1) * 600)),
    topProjects: [
      { id: uuid(5), code: 'WEB', name: 'Website', minutes: 6000 },
      { id: uuid(6), code: 'APP', name: 'Mobile app', minutes: 3000 },
    ],
  },
  projects: {
    byStatus: [{ status: 'active', count: 4 }],
    openTasks: 31,
    overdueTasks: 5,
    budgetWarning: 2,
    budgetOver: 1,
  },
  company: {
    goals: {
      byStatus: [
        { status: 'draft', count: 1 },
        { status: 'active', count: 7 },
        { status: 'done', count: 2 },
        { status: 'cancelled', count: 0 },
      ],
      overdue: 2,
    },
    reviews: {
      cycleId: uuid(7),
      name: 'Annual 2026',
      status: 'open',
      total: 12,
      selfSubmitted: 9,
      managerSubmitted: 6,
      released: 0,
    },
  },
  ...o,
});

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

const card = async (title: string) =>
  (await screen.findByRole('heading', { name: title })).closest('li')!;

const team = { 'analytics.view_team': 'all' } as const;

describe('dashboard chart widgets', () => {
  let restore: (() => void) | undefined;
  afterEach(() => {
    restore?.();
    restore = undefined;
  });

  it('hours trend: a half shows 8 weeks with the average, full shows 12 and the shares', async () => {
    restore = wideScreen();
    show(['chart_hours_trend', 'chart_top_projects'], [2, 4], team);
    server.use(http.get(`${API}/analytics`, () => HttpResponse.json(analytics())));
    await renderApp('/');
    const trend = await card('Hours trend');
    expect(await within(trend).findByText('Last 8 weeks')).toBeInTheDocument();
    // weeks 5..12 of 600-minute steps: (50+...+120)/8 h = 85 h average
    expect(within(trend).getAllByText('Average 85:00 a week').length).toBeGreaterThan(0);
    expect(within(trend).getByRole('list', { name: 'Hours per week' }).children).toHaveLength(12);
    const top = await card('Projects with most hours');
    expect(within(top).getByText('WEB · 67 % of all hours')).toBeInTheDocument();
    expect(within(top).getByText('100:00')).toBeInTheDocument();
  });

  it('hours trend at a quarter leads with this week and a sparkline', async () => {
    restore = wideScreen();
    show(['chart_hours_trend'], [1], team);
    server.use(http.get(`${API}/analytics`, () => HttpResponse.json(analytics())));
    const { container } = await renderApp('/');
    const trend = await card('Hours trend');
    expect(await within(trend).findByText('120:00')).toBeInTheDocument();
    expect(within(trend).getByText('This week so far')).toBeInTheDocument();
    expect(container.querySelector('svg polyline')).not.toBeNull();
  });

  it('absence and departments split into parts with values and shares, or say when withheld', async () => {
    restore = wideScreen();
    show(['chart_absence_types', 'chart_departments', 'chart_work_mode'], [2, 2, 2], team);
    server.use(http.get(`${API}/analytics`, () => HttpResponse.json(analytics())));
    await renderApp('/');
    const absence = await card('Absence by type');
    expect(await within(absence).findByText('15 days · 75 %')).toBeInTheDocument();
    expect(within(absence).getByText('Annual leave')).toBeInTheDocument();
    expect(within(absence).getByText('5 days · 25 %')).toBeInTheDocument();
    const departments = await card('People by department');
    expect(within(departments).getByText('Engineering')).toBeInTheDocument();
    expect(within(departments).getByText('No department')).toBeInTheDocument();
    expect(
      within(await card('Where people work')).getByText('30 records · 75 %'),
    ).toBeInTheDocument();
  });

  it('a small group withholds every breakdown in words', async () => {
    show(['chart_absence_types', 'chart_departments', 'chart_work_mode'], [2, 2, 2], team);
    const small = analytics();
    server.use(
      http.get(`${API}/analytics`, () =>
        HttpResponse.json({
          ...small,
          people: { ...small.people, byDepartment: null },
          absence: { ...small.absence, byType: null },
          attendance: { ...small.attendance, byMode: null },
        }),
      ),
    );
    await renderApp('/');
    expect(await screen.findAllByText(/group is too small/)).toHaveLength(3);
  });

  it('company charts are hidden without analytics.view_company', async () => {
    show(['chart_goal_status', 'chart_review_cycle', 'notifications'], [2, 2, 2], team);
    await renderApp('/');
    expect(
      await screen.findByRole('heading', { name: 'Latest notifications' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Goals by status' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Review cycle' })).not.toBeInTheDocument();
  });

  it('goal status and the review cycle in text', async () => {
    restore = wideScreen();
    show(['chart_goal_status', 'chart_review_cycle'], [2, 2], {
      ...team,
      'analytics.view_company': 'all',
    });
    server.use(http.get(`${API}/analytics`, () => HttpResponse.json(analytics())));
    await renderApp('/');
    const goals = await card('Goals by status');
    expect(await within(goals).findByText('7 · 70 %')).toBeInTheDocument();
    expect(within(goals).getByText('2 goals are overdue.')).toBeInTheDocument();
    const cycle = await card('Review cycle');
    expect(within(cycle).getByText('Annual 2026')).toBeInTheDocument();
    expect(within(cycle).getByText('9 of 12')).toBeInTheDocument();
    expect(within(cycle).getByText('6 of 12')).toBeInTheDocument();
  });

  it('who is away: a lane per person, masked leave says Absent, and every range in text', async () => {
    restore = wideScreen();
    show(['chart_away'], [2], { 'leave.view': 'team' });
    let to = '';
    server.use(
      http.get(`${API}/leave/requests`, ({ request }) => {
        const url = new URL(request.url);
        const from = url.searchParams.get('from')!;
        to = url.searchParams.get('to')!;
        const item = (id: number, first: string, start: number, end: number, masked: boolean) => ({
          id: uuid(id),
          employee: { id: uuid(id + 10), firstName: first, lastName: 'K' },
          leaveType: masked
            ? null
            : { id: uuid(30), key: 'annual', name: null, color: null, isSick: false },
          masked,
          status: 'approved',
          startDate: addDays(from, start),
          endDate: addDays(from, end),
          days: end - start + 1,
        });
        return HttpResponse.json({
          items: [item(1, 'Maria', 0, 2, false), item(2, 'Ivan', 3, 4, true)],
          total: 2,
          page: 1,
          pageSize: 100,
        });
      }),
    );
    await renderApp('/');
    const away = await card('Who is away');
    const values = await within(away).findByRole('list', { name: 'Approved leave in this period' });
    expect(values.children).toHaveLength(2);
    expect(values).toHaveTextContent(/Maria K: Annual leave/);
    expect(values).toHaveTextContent(/Ivan K: Absent/);
    expect(within(away).getByText('Next 7 days')).toBeInTheDocument();
    expect(to).not.toBe('');
  });

  it('who is away says so when nobody is', async () => {
    show(['chart_away'], [2], { 'leave.view': 'team' });
    server.use(
      http.get(`${API}/leave/requests`, () =>
        HttpResponse.json({ items: [], total: 0, page: 1, pageSize: 100 }),
      ),
    );
    await renderApp('/');
    expect(await screen.findByText('Nobody is away in this period.')).toBeInTheDocument();
  });

  it('task flow reads one total per status and shows the open count at a quarter', async () => {
    restore = wideScreen();
    show(['chart_task_flow'], [1], { 'task.view': 'all' });
    const totals: Record<string, number> = { todo: 6, in_progress: 3, review: 1, done: 10 };
    server.use(
      http.get(`${API}/tasks`, ({ request }) => {
        const status = new URL(request.url).searchParams.get('status') ?? '';
        return HttpResponse.json({ items: [], total: totals[status] ?? 0, page: 1, pageSize: 1 });
      }),
    );
    await renderApp('/');
    const flow = await card('Task flow');
    expect(await within(flow).findByText('open tasks')).toBeInTheDocument();
    expect(within(flow).getByText('10', { selector: 'p' })).toBeInTheDocument();
    expect(within(flow).getByText('10 · 50 %')).toBeInTheDocument();
    expect(within(flow).getByText('In review')).toBeInTheDocument();
  });

  it('project health counts the first page and says it read only part of the list', async () => {
    restore = wideScreen();
    show(['chart_project_health'], [3], { 'project.view': 'all' });
    const project = (n: number, health: string) => ({
      id: uuid(n),
      code: `P${n}`,
      name: `Project ${n}`,
      health,
    });
    server.use(
      http.get(`${API}/projects`, () =>
        HttpResponse.json({
          items: [project(1, 'on_track'), project(2, 'at_risk'), project(3, 'off_track')],
          total: 30,
          page: 1,
          pageSize: 3,
        }),
      ),
    );
    await renderApp('/');
    const health = await card('Project health');
    expect(
      await within(health).findByText('Based on the first 3 of 30 active projects.'),
    ).toBeInTheDocument();
    expect(within(health).getByRole('heading', { name: 'Needs attention' })).toBeInTheDocument();
    expect(within(health).getByText('Project 2')).toBeInTheDocument();
    expect(within(health).queryByText('Project 1')).not.toBeInTheDocument();
  });

  it('budgets show the share used with its level in words', async () => {
    show(['chart_budgets'], [2], { 'time.report_project': 'all' });
    const row = (n: number, logged: number, budget: number | null) => ({
      id: uuid(n),
      label: `Project ${n}`,
      detail: null,
      totalMinutes: logged,
      billableMinutes: 0,
      approvedMinutes: 0,
      budgetMinutes: budget,
      loggedMinutes: logged,
    });
    const periods: { from: string | null; to: string | null }[] = [];
    server.use(
      http.get(`${API}/time/reports`, ({ request }) => {
        const params = new URL(request.url).searchParams;
        periods.push({ from: params.get('from'), to: params.get('to') });
        return HttpResponse.json({
          rows: [row(1, 600, 1000), row(2, 1200, 1000), row(3, 500, null)],
          totals: {},
        });
      }),
    );
    await renderApp('/');
    const budgets = await card('Project budgets');
    // a whole year (the longest report), so a project that went quiet after running over still shows
    await waitFor(() => expect(periods).toHaveLength(1));
    const [{ from, to }] = periods as [{ from: string; to: string }];
    expect(daysBetween(from, to)).toBe(MAX_REPORT_DAYS - 1);
    expect(
      within(budgets).getByText(
        'Projects with hours in the last 12 months; budget used by all hours logged so far',
      ),
    ).toBeInTheDocument();
    expect(await within(budgets).findByText('120 %')).toBeInTheDocument();
    expect(within(budgets).getByText('Over budget')).toBeInTheDocument();
    expect(within(budgets).getByText('60 %')).toBeInTheDocument();
    expect(within(budgets).queryByText('Project 3')).not.toBeInTheDocument();
  });

  it('workload heatmap: counts at a quarter, a cell per person and day in text when wider', async () => {
    restore = wideScreen();
    show(['chart_workload_heatmap'], [2], { 'capacity.view': 'all' });
    server.use(
      http.get(`${API}/capacity`, ({ request }) => {
        const from = new URL(request.url).searchParams.get('from')!;
        const statuses = ['free', 'busy', 'full', 'over', 'leave', 'off', 'off'];
        return HttpResponse.json({
          from,
          to: addDays(from, 6),
          items: [
            {
              employee: { id: uuid(1), firstName: 'Maria', lastName: 'K' },
              availableMinutes: 0,
              plannedMinutes: 0,
              loggedMinutes: 0,
              overtimeMinutes: 0,
              freeMinutes: 0,
              level: 'busy',
              days: statuses.map((status, i) => ({
                date: addDays(from, i),
                availableMinutes: 480,
                plannedMinutes: 0,
                loggedMinutes: 0,
                status,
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
    const heat = await card('Workload this week');
    const values = await within(heat).findByRole('list', { name: 'Workload per person and day' });
    // a half shows Monday to Friday
    expect(values.children).toHaveLength(5);
    expect(values).toHaveTextContent(/Maria K, .+: Over-booked/);
    expect(values).toHaveTextContent(/Maria K, .+: Leave/);
  });

  it('the goals card lists more goals as it gets wider', async () => {
    restore = wideScreen();
    show(['goals'], [2], { 'goal.view': 'own' });
    let pageSize = '';
    server.use(
      http.get(`${API}/goals`, ({ request }) => {
        pageSize = new URL(request.url).searchParams.get('pageSize') ?? '';
        return HttpResponse.json({ items: [], total: 0, page: 1, pageSize: 6, scopeTotals: {} });
      }),
    );
    await renderApp('/');
    expect(await screen.findByRole('heading', { name: 'Goals' })).toBeInTheDocument();
    expect(pageSize).toBe('6');
  });
});

const localToday = () => todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone);

describe('dashboard widgets with better views', () => {
  let restore: (() => void) | undefined;
  afterEach(() => {
    restore?.();
    restore = undefined;
  });

  it('where people work is a donut of the modes with the total inside, colour by mode, values in the legend', async () => {
    restore = wideScreen();
    show(['chart_work_mode'], [2], team);
    server.use(http.get(`${API}/analytics`, () => HttpResponse.json(analytics())));
    await renderApp('/');
    const mode = await card('Where people work');
    expect(await within(mode).findByText('30 records · 75 %')).toBeInTheDocument();
    const slices = mode.querySelectorAll('path[fill^="var(--chart"]');
    expect(slices).toHaveLength(2);
    expect(slices[0]).toHaveAttribute('fill', 'var(--chart-1)');
    expect(slices[1]).toHaveAttribute('fill', 'var(--chart-2)');
    expect(slices[0]).toHaveAttribute('fill-rule', 'evenodd');
    expect(within(mode).getByText('40')).toBeInTheDocument();
    expect(within(mode).getByText('records')).toBeInTheDocument();
  });

  it('waiting for me shows the total, one bar per kind, longest first, and what is late', async () => {
    show(['waiting'], [2], { 'leave.approve': 'team' });
    const today = localToday();
    const leave = (n: number) => ({
      id: uuid(n),
      status: 'pending',
      canApprove: true,
      createdAt: '2026-12-01T10:00:00Z',
      startDate: today,
      endDate: today,
      days: 1,
      employee: { id: uuid(n + 10), firstName: 'Maria', lastName: 'K' },
      leaveType: null,
      masked: false,
    });
    const step = (n: number, dueDate: string) => ({
      id: uuid(n),
      done: false,
      dueDate,
      title: 'Step',
    });
    server.use(
      http.get(`${API}/leave/requests`, () =>
        HttpResponse.json({
          items: [leave(1), leave(2), leave(3)],
          total: 3,
          page: 1,
          pageSize: 100,
        }),
      ),
      http.get(`${API}/checklists/my-items`, () =>
        HttpResponse.json({ items: [step(5, addDays(today, -2)), step(6, addDays(today, 3))] }),
      ),
    );
    await renderApp('/');
    const waiting = await card('Waiting for me');
    expect(await within(waiting).findByText('things waiting')).toBeInTheDocument();
    expect(within(waiting).getByText('5')).toBeInTheDocument();
    expect(within(waiting).getAllByText('1 late')).toHaveLength(2);
    const rows = within(waiting).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent(/3$/);
    expect(rows[1]).toHaveTextContent(/1 late/);
  });

  it('active projects put off-track ones first, marked in colour and words', async () => {
    show(['projects'], [2], { 'project.view': 'all' });
    const project = (n: number, name: string, health: string, endDate: string | null = null) => ({
      id: uuid(n),
      code: `P${n}`,
      name,
      health,
      endDate,
      lead: null,
    });
    server.use(
      http.get(`${API}/projects`, () =>
        HttpResponse.json({
          items: [
            project(1, 'Alpha', 'on_track'),
            project(2, 'Beta', 'off_track', '2026-01-15'),
            project(3, 'Gamma', 'at_risk'),
          ],
          total: 3,
          page: 1,
          pageSize: 25,
        }),
      ),
    );
    await renderApp('/');
    const projects = await card('Active projects');
    expect(await within(projects).findByText('1 off track')).toHaveClass('text-danger');
    expect(within(projects).getByText('1 at risk')).toBeInTheDocument();
    const rows = within(projects).getAllByRole('listitem');
    expect(rows.map((r) => r.querySelector('p')?.textContent)).toEqual(['Beta', 'Gamma', 'Alpha']);
    expect(rows[0]!.querySelector('span[aria-hidden="true"]')).toHaveClass('bg-danger');
    expect(within(rows[0]!).getByText('Off track')).toHaveClass('bg-danger');
    expect(within(rows[0]!).getByText(/^Ended /)).toBeInTheDocument();
  });

  it('my tasks split by status, count what is overdue and list what is due next', async () => {
    show(['tasks'], [2], { 'task.view': 'own' });
    const today = localToday();
    const task = (n: number, title: string, dueDate: string | null, overdue: boolean) => ({
      id: uuid(n),
      key: `WEB-${n}`,
      title,
      status: 'todo',
      dueDate,
      overdue,
      project: { id: uuid(40), code: 'WEB', name: 'Website' },
    });
    const totals: Record<string, number> = { todo: 2, in_progress: 1, review: 0 };
    server.use(
      http.get(`${API}/tasks`, ({ request }) => {
        const status = new URL(request.url).searchParams.get('status') ?? '';
        if (status === 'open') {
          return HttpResponse.json({
            items: [
              task(1, 'Later', null, false),
              task(2, 'Today', today, false),
              task(3, 'Late', addDays(today, -1), true),
            ],
            total: 3,
            page: 1,
            pageSize: 50,
          });
        }
        return HttpResponse.json({ items: [], total: totals[status] ?? 0, page: 1, pageSize: 1 });
      }),
    );
    await renderApp('/');
    const tasks = await card('My tasks');
    expect(await within(tasks).findByText('3 open')).toBeInTheDocument();
    // the shared late mark (LateBadge): the text sits inside the solid danger pill
    expect(within(tasks).getByText('1 overdue').parentElement).toHaveClass('bg-danger');
    expect(await within(tasks).findByText('In progress')).toBeInTheDocument();
    const titles = within(tasks)
      .getAllByRole('listitem')
      .map((li) => li.querySelector('p')?.textContent)
      .filter((text) => text && ['Later', 'Today', 'Late'].includes(text));
    expect(titles).toEqual(['Late', 'Today', 'Later']);
    // each line opens its task
    expect(within(tasks).getByRole('link', { name: /^Late(?!r)/ })).toHaveAttribute(
      'href',
      `/tasks?task=${uuid(3)}`,
    );
    expect(within(tasks).getByText('1 day overdue').parentElement).toHaveClass('bg-danger');
    expect(within(tasks).getByText('Due today')).toHaveClass('bg-warning');
  });

  it('notifications are a feed by day: unread count, open marks read, mark all read', async () => {
    show(['notifications'], [2], {});
    const reads: string[] = [];
    const now = new Date();
    server.use(
      http.get(`${API}/notifications`, () =>
        HttpResponse.json({
          items: [
            {
              id: uuid(1),
              type: 'leave.approved',
              params: { startDate: '2026-12-28', endDate: '2026-12-30' },
              link: '/',
              readAt: null,
              createdAt: now.toISOString(),
            },
            {
              id: uuid(2),
              type: 'goal.assigned',
              params: { goalId: uuid(9) },
              link: '/',
              readAt: now.toISOString(),
              createdAt: new Date(now.getTime() - 5 * 24 * 3600 * 1000).toISOString(),
            },
          ],
          unreadCount: 1,
          nextCursor: null,
        }),
      ),
      http.post(`${API}/notifications/:id/read`, ({ params }) => {
        reads.push(String(params.id));
        return new HttpResponse(null, { status: 204 });
      }),
      http.post(`${API}/notifications/read-all`, () => {
        reads.push('all');
        return HttpResponse.json({ updated: 1 });
      }),
    );
    await renderApp('/');
    const feed = await card('Latest notifications');
    expect(await within(feed).findByText('1 unread')).toBeInTheDocument();
    expect(within(feed).getByRole('heading', { name: 'Today' })).toBeInTheDocument();
    expect(within(feed).getByRole('heading', { name: 'Earlier' })).toBeInTheDocument();
    const user = userEvent.setup();
    const unread = within(feed)
      .getAllByRole('button')
      .find((b) => b.textContent?.includes('Unread'))!;
    await user.click(unread);
    await waitFor(() => expect(reads).toContain(uuid(1)));
    await user.click(within(feed).getByRole('button', { name: 'Read all' }));
    await waitFor(() => expect(reads).toContain('all'));
  });
});
