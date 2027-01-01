import type { OneOnOneDetail, OneOnOneSummary } from '@intime/contracts';
import { http, HttpResponse } from 'msw';
import { uuid } from './person-fixtures';
import { API, server, signedInHandlers, userWithRole } from './server';

/** Meetings and people for the 1:1 tests, and the server that answers with them. */
export const MIA = { id: uuid(60), firstName: 'Mia', lastName: 'Manager' };
export const DAN = { id: uuid(70), firstName: 'Dan', lastName: 'Dev' };
export const EVE = { id: uuid(71), firstName: 'Eve', lastName: 'Eng' };

export const summary = (n: number, o: Partial<OneOnOneSummary> = {}): OneOnOneSummary => ({
  id: uuid(500 + n),
  other: MIA,
  role: 'employee',
  date: '2026-11-02',
  time: '10:00',
  durationMinutes: 30,
  status: 'scheduled',
  repeatWeeks: null,
  openActionItems: 0,
  ...o,
});

export const detail = (n: number, o: Partial<OneOnOneDetail> = {}): OneOnOneDetail => ({
  ...summary(n),
  manager: MIA,
  employee: DAN,
  agenda: null,
  sharedNotes: null,
  privateNotes: null,
  actionItems: [],
  fromBefore: [],
  canEdit: true,
  ...o,
});

export const people = (items: { relation: 'manager' | 'report'; p: typeof MIA }[]) => ({
  items: items.map(({ relation, p }) => ({ ...p, relation })),
});

export function serveList(
  items: OneOnOneSummary[] = [],
  who = people([{ relation: 'manager', p: MIA }]),
) {
  const calls = { list: [] as URL[], post: [] as unknown[] };
  server.use(
    http.get(`${API}/one-on-ones/people`, () => HttpResponse.json(who)),
    http.get(`${API}/one-on-ones`, ({ request }) => {
      calls.list.push(new URL(request.url));
      return HttpResponse.json({ items, total: items.length, page: 1, pageSize: 25 });
    }),
    http.post(`${API}/one-on-ones`, async ({ request }) => {
      calls.post.push(await request.json());
      return HttpResponse.json(detail(9), { status: 201 });
    }),
  );
  return calls;
}

export function serveDetail(meeting: OneOnOneDetail) {
  const calls = {
    patch: [] as unknown[],
    /** `this` or `following`, for every change. */
    mode: [] as (string | null)[],
    post: [] as unknown[],
    itemPatch: [] as unknown[],
    del: [] as string[],
  };
  server.use(
    http.get(`${API}/one-on-ones/people`, () => HttpResponse.json(people([]))),
    http.get(`${API}/one-on-ones`, () =>
      HttpResponse.json({ items: [], total: 0, page: 1, pageSize: 25 }),
    ),
    http.get(`${API}/one-on-ones/${meeting.id}`, () => HttpResponse.json(meeting)),
    http.patch(`${API}/one-on-ones/${meeting.id}`, async ({ request }) => {
      calls.patch.push(await request.json());
      calls.mode.push(new URL(request.url).searchParams.get('mode'));
      return HttpResponse.json(meeting);
    }),
    http.post(`${API}/one-on-ones/${meeting.id}/action-items`, async ({ request }) => {
      calls.post.push(await request.json());
      return HttpResponse.json(meeting, { status: 201 });
    }),
    http.patch(`${API}/one-on-ones/${meeting.id}/action-items/:itemId`, async ({ request }) => {
      calls.itemPatch.push(await request.json());
      return HttpResponse.json(meeting);
    }),
    http.delete(`${API}/one-on-ones/${meeting.id}/action-items/:itemId`, ({ params }) => {
      calls.del.push(String(params.itemId));
      return HttpResponse.json(meeting);
    }),
  );
  return calls;
}
export const as = (role: 'employee' | 'manager' | 'hr') =>
  server.use(...signedInHandlers(userWithRole(role)));

export const item = (n: number, o: object = {}) => ({
  id: uuid(900 + n),
  title: `Item ${n}`,
  owner: DAN,
  dueDate: null,
  done: false,
  overdue: false,
  ...o,
});
