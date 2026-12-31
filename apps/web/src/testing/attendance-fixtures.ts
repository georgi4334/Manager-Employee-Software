import {
  countPresence,
  groupAttendanceDays,
  sortAttendanceDays,
  sortPresence,
  summarizeAttendanceDays,
  type AttendanceDayPage,
  type AttendanceRecord,
  type AttendanceSort,
  type AttendanceStatus,
  type Employee,
  type Presence,
  type PresenceItem,
  type PresencePage,
  type PresenceSort,
} from '@intime/contracts';
import { http, HttpResponse } from 'msw';
import { ME, own, uuid } from './person-fixtures';
import { API, errorResponse, server, signedInHandlers, userWithRole } from './server';

/** Records and presence for the attendance tests, and the server that answers with them. */
export const OTHER = uuid(51);

export const record = (n: number, o: Partial<AttendanceRecord> = {}): AttendanceRecord => ({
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
export const openRecord = (o: Partial<AttendanceRecord> = {}) =>
  record(9, {
    endTime: null,
    checkOutAt: null,
    minutes: null,
    open: true,
    startTime: '08:15',
    ...o,
  });

export const status = (o: Partial<AttendanceStatus> = {}): AttendanceStatus => ({
  today: '2026-10-24',
  open: null,
  records: [],
  minutes: 0,
  ...o,
});

export const presenceItem = (n: number, o: Partial<PresenceItem> = {}): PresenceItem => ({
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

export function serve(o: Served = {}) {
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
export const signInAs = (role: 'employee' | 'manager' | 'hr') =>
  server.use(...signedInHandlers(userWithRole(role)));
