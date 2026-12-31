import type { Employee, Holiday, LeaveBalances, LeaveRequest, LeaveType } from '@intime/contracts';
import { http, HttpResponse } from 'msw';
import { ME, own, uuid } from './person-fixtures';
import { API, errorResponse, server, signedInHandlers, userWithRole } from './server';

/** Leave types, requests and balances for the leave tests, and the server that answers with them. */
export const ANNUAL = uuid(1);
export const SICK = uuid(2);
const UNPAID = uuid(3);
const CUSTOM = uuid(4);

export const leaveType = (id: string, o: Partial<LeaveType>): LeaveType => ({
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

export const TYPES: LeaveType[] = [
  leaveType(ANNUAL, {
    key: 'annual',
    tracksBalance: true,
    color: 'success',
    allowanceDays: 20,
    carryOverMaxDays: 5,
  }),
  leaveType(SICK, { key: 'sick', isSick: true, requiresApproval: false, color: 'warning' }),
  leaveType(UNPAID, { key: 'unpaid', color: 'info' }),
  leaveType(CUSTOM, { name: 'Study leave', color: 'accent' }),
];

export const request = (n: number, o: Partial<LeaveRequest> = {}): LeaveRequest => ({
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

export const balances = (o: Partial<LeaveBalances['balances'][number]> = {}): LeaveBalances => ({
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

export function serve(o: Served = {}) {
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
export const signInAs = (role: 'employee' | 'manager' | 'hr') =>
  server.use(...signedInHandlers(userWithRole(role)));
export const FUTURE = '2030-03-04';
export const FUTURE_END = '2030-03-08';

/** Also answers what the Settings tab reads; returns the holiday queries. */
export function serveSettings(extra: Served = {}) {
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
