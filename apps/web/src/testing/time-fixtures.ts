import type { ProjectSummary, TimeEntry, Timesheet, TimeWeek } from '@intime/contracts';
import { http, HttpResponse } from 'msw';
import { uuid } from './person-fixtures';
import { API, errorResponse, server, signedInHandlers, userWithRole } from './server';

/** Entries, weeks and timesheets for the time tests, and the server that answers with them. */
export const P1 = uuid(1);
const EVA = { id: uuid(60), firstName: 'Eva', lastName: 'Employee' };
/** A Monday. */
export const WEEK = '2026-10-26';
export const days = (minutes: number[] = [0, 0, 0, 0, 0, 0, 0]) =>
  minutes.map((m, i) => ({ date: `2026-10-${26 + i}`, minutes: m }));

export const entry = (n: number, o: Partial<TimeEntry> = {}): TimeEntry => ({
  id: uuid(500 + n),
  employee: EVA,
  project: { id: P1, code: 'WEB', name: 'Website' },
  task: null,
  workDate: WEEK,
  minutes: 90,
  isBillable: true,
  note: null,
  source: 'manual',
  startedAt: null,
  running: false,
  canEdit: true,
  ...o,
});

export const week = (o: Partial<TimeWeek> = {}): TimeWeek => ({
  weekStart: WEEK,
  employee: EVA,
  status: null,
  timesheetId: null,
  entries: [],
  days: days(),
  totalMinutes: 0,
  billableMinutes: 0,
  canSubmit: true,
  ...o,
});

export const project = (o: Partial<ProjectSummary> = {}): ProjectSummary => ({
  id: P1,
  code: 'WEB',
  name: 'Website',
  client: null,
  status: 'active',
  priority: 'normal',
  isBillable: true,
  budgetHours: null,
  startDate: '2026-01-05',
  endDate: null,
  lead: null,
  health: 'on_track',
  canEdit: false,
  canStaff: false,
  ...o,
});

export const sheet = (n: number, o: Partial<Timesheet> = {}): Timesheet => ({
  id: uuid(700 + n),
  employee: { id: uuid(80 + n), firstName: `Person${n}`, lastName: 'Test' },
  weekStart: WEEK,
  status: 'submitted',
  totalMinutes: 480,
  submittedAt: '2026-11-02T09:00:00Z',
  decidedAt: null,
  canDecide: true,
  canReopen: false,
  ...o,
});

interface Served {
  week?: TimeWeek;
  timer?: TimeEntry | null;
  sheets?: Timesheet[];
  projects?: ProjectSummary[];
}

export function serve(o: Served = {}) {
  const calls = {
    weeks: [] as string[],
    posts: [] as { url: string; body: unknown }[],
    patches: [] as unknown[],
    deletes: [] as string[],
    sheets: [] as string[],
  };
  server.use(
    http.get(`${API}/time/week`, ({ request }) => {
      calls.weeks.push(new URL(request.url).searchParams.get('weekStart') ?? '');
      return HttpResponse.json(o.week ?? week());
    }),
    http.get(`${API}/time/timer`, () => HttpResponse.json({ timer: o.timer ?? null })),
    http.get(`${API}/time/timesheets`, ({ request }) => {
      calls.sheets.push(new URL(request.url).searchParams.get('status') ?? '');
      const items = o.sheets ?? [];
      return HttpResponse.json({ items, total: items.length, page: 1, pageSize: 50 });
    }),
    http.get(`${API}/time/timesheets/:id`, () =>
      HttpResponse.json(week({ entries: [entry(1, { canEdit: false })], days: days([90]) })),
    ),
    http.get(`${API}/time/compare`, () => errorResponse('NOT_FOUND', 404)),
    http.get(`${API}/projects`, () => {
      const items = o.projects ?? [project()];
      return HttpResponse.json({ items, total: items.length, page: 1, pageSize: 25 });
    }),
    http.get(`${API}/tasks`, () =>
      HttpResponse.json({ items: [], total: 0, page: 1, pageSize: 200 }),
    ),
    http.post(`${API}/time/timer/start`, async ({ request }) => {
      calls.posts.push({ url: 'start', body: await request.json() });
      return HttpResponse.json(entry(2, { running: true, minutes: null, source: 'timer' }), {
        status: 201,
      });
    }),
    http.post(`${API}/time/timer/stop`, () => {
      calls.posts.push({ url: 'stop', body: null });
      return HttpResponse.json(entry(2));
    }),
    http.post(`${API}/time/entries`, async ({ request }) => {
      calls.posts.push({ url: 'entries', body: await request.json() });
      return HttpResponse.json(entry(3), { status: 201 });
    }),
    http.patch(`${API}/time/entries/:id`, async ({ request }) => {
      calls.patches.push(await request.json());
      return HttpResponse.json(entry(1));
    }),
    http.delete(`${API}/time/entries/:id`, ({ params }) => {
      calls.deletes.push(String(params.id));
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${API}/time/timesheets/submit`, async ({ request }) => {
      calls.posts.push({ url: 'submit', body: await request.json() });
      return HttpResponse.json(sheet(1, { status: 'submitted', canDecide: false }));
    }),
    http.post(`${API}/time/timesheets/:id/:action`, ({ params }) => {
      calls.posts.push({ url: String(params.action), body: params.id });
      return HttpResponse.json(sheet(1, { status: 'approved' }));
    }),
  );
  return calls;
}
export const signInAs = (role: 'employee' | 'manager' | 'hr') =>
  server.use(...signedInHandlers(userWithRole(role)));
