import type {
  CommentRequest,
  Task,
  TaskActivity,
  TaskActivityList,
  TaskPerson,
} from '@intime/contracts';
import { http, HttpResponse } from 'msw';
import { API, errorResponse, server } from './server';

/** Sample data for the tests of the task pages. */
export const uuid = (n: number) => `0192f5a0-0000-7000-8000-${String(n).padStart(12, '0')}`;
export const P1 = uuid(1);
export const DAN = { id: uuid(70), firstName: 'Dan', lastName: 'Dev' };
export const MIA = { id: uuid(60), firstName: 'Mia', lastName: 'Manager' };
export const PETRA = { id: uuid(80), firstName: 'Petra', lastName: 'Lead' };

export const task = (n: number, o: Partial<Task> = {}): Task => ({
  id: uuid(500 + n),
  key: `WEB-${n}`,
  number: n,
  project: { id: P1, code: 'WEB', name: 'Website' },
  milestone: null,
  title: `Task ${n}`,
  description: null,
  type: 'functional',
  status: 'todo',
  priority: 'normal',
  assignee: DAN,
  estimateHours: null,
  dueDate: null,
  doneOn: null,
  overdue: false,
  canEdit: true,
  canMove: true,
  commentCount: 0,
  ...o,
});

type Comment = Extract<TaskActivity, { kind: 'comment' }>;
type Move = Extract<TaskActivity, { kind: 'status' }>;

export const comment = (n: number, text: string, o: Partial<Comment> = {}): Comment => ({
  kind: 'comment',
  id: uuid(900 + n),
  author: MIA,
  createdAt: `2026-11-02T09:${String(n).padStart(2, '0')}:00.000Z`,
  editedAt: null,
  text,
  mentions: [],
  canEdit: false,
  canDelete: false,
  ...o,
});

export const moved = (n: number, o: Partial<Move> = {}): Move => ({
  kind: 'status',
  id: uuid(900 + n),
  author: DAN,
  createdAt: `2026-11-02T09:${String(n).padStart(2, '0')}:00.000Z`,
  fromStatus: 'todo',
  toStatus: 'in_progress',
  ...o,
});

interface Talk {
  /** Newest first, like the server; a second page is what "Show earlier" brings. */
  pages?: TaskActivity[][];
  people?: TaskPerson[];
  canComment?: boolean;
}

/** An open task: its details, the talk on it, and what the page sends. Comments that are sent stay. */
export function serveTalk(
  opened: Task,
  { pages = [[]], people = [], canComment = true }: Talk = {},
) {
  const talk = pages.map((items) => [...items]);
  const calls = {
    asked: 0,
    before: [] as (string | null)[],
    people: 0,
    post: [] as CommentRequest[],
    patch: [] as [string, CommentRequest][],
    del: [] as string[],
  };
  const count = () => talk.flat().filter((entry) => entry.kind === 'comment').length;
  const at = `${API}/tasks/${opened.id}`;
  server.use(
    http.get(at, () => {
      calls.asked += 1;
      return HttpResponse.json({ ...opened, commentCount: count() });
    }),
    http.get(`${at}/activity`, ({ request }) => {
      const before = new URL(request.url).searchParams.get('before');
      calls.before.push(before);
      const page = before ? Number(before) : 0;
      return HttpResponse.json({
        items: talk[page] ?? [],
        nextCursor: page + 1 < talk.length ? String(page + 1) : null,
        canComment,
      } satisfies TaskActivityList);
    }),
    http.get(`${at}/people`, () => {
      calls.people += 1;
      return HttpResponse.json({ items: people });
    }),
    http.post(`${at}/comments`, async ({ request }) => {
      const body = (await request.json()) as CommentRequest;
      calls.post.push(body);
      const added = comment(50 + calls.post.length, body.text, {
        author: DAN,
        mentions: people.filter(({ id }) => body.text.includes(id)),
        canEdit: true,
        canDelete: true,
      });
      talk[0]!.unshift(added);
      return HttpResponse.json(added, { status: 201 });
    }),
    http.patch(`${at}/comments/:id`, async ({ request, params }) => {
      const body = (await request.json()) as CommentRequest;
      calls.patch.push([String(params.id), body]);
      const found = talk.flat().find((entry) => entry.id === params.id);
      if (found?.kind !== 'comment') return errorResponse('NOT_FOUND', 404);
      Object.assign(found, { text: body.text, editedAt: '2026-11-02T10:00:00.000Z' });
      return HttpResponse.json(found);
    }),
    http.delete(`${at}/comments/:id`, ({ params }) => {
      calls.del.push(String(params.id));
      for (const page of talk) {
        const index = page.findIndex((entry) => entry.id === params.id);
        if (index >= 0) page.splice(index, 1);
      }
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return calls;
}
