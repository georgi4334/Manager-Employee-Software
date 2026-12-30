import {
  addDays,
  TASK_STATUSES,
  todayIn,
  type ProjectDetail,
  type ProjectSummary,
  type Task,
  type TaskStatus,
} from '@intime/contracts';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initTestI18n } from '@/testing/i18n';
import {
  API,
  errorResponse,
  server,
  signedInHandlers,
  userWithPermissions,
  userWithRole,
} from '@/testing/server';
import { expectDialogLocked, holdRequest, renderApp } from '@/testing/utils';

const uuid = (n: number) => `0192f5a0-0000-7000-8000-${String(n).padStart(12, '0')}`;
const P1 = uuid(1);
const DAN = { id: uuid(70), firstName: 'Dan', lastName: 'Dev' };
const MIA = { id: uuid(60), firstName: 'Mia', lastName: 'Manager' };

const task = (n: number, o: Partial<Task> = {}): Task => ({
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
  ...o,
});

const summary = (o: Partial<ProjectSummary> = {}): ProjectSummary => ({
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
  lead: MIA,
  health: 'on_track',
  canEdit: true,
  canStaff: true,
  ...o,
});

const detail: ProjectDetail = {
  ...summary(),
  description: null,
  milestones: [
    {
      id: uuid(301),
      title: 'Beta',
      dueDate: '2026-03-01',
      status: 'open',
      doneOn: null,
      overdueDays: 0,
    },
  ],
  assignments: [
    {
      id: uuid(401),
      employee: DAN,
      role: null,
      allocationPct: 50,
      fromDate: '2026-02-02',
      toDate: null,
      overAllocated: false,
    },
  ],
};

function serve(items: Task[] = [], projects: ProjectSummary[] = [summary()]) {
  const calls = {
    tasks: [] as URL[],
    patch: [] as unknown[],
    post: [] as unknown[],
    del: [] as string[],
  };
  server.use(
    http.get(`${API}/tasks`, ({ request }) => {
      calls.tasks.push(new URL(request.url));
      return HttpResponse.json({ items, total: items.length, page: 1, pageSize: 50 });
    }),
    http.get(`${API}/projects`, () =>
      HttpResponse.json({ items: projects, total: projects.length, page: 1, pageSize: 25 }),
    ),
    http.get(`${API}/projects/${P1}`, () => HttpResponse.json(detail)),
    http.patch(`${API}/tasks/:id`, async ({ request, params }) => {
      const body = await request.json();
      calls.patch.push(body);
      const found = items.find((t) => t.id === params.id)!;
      return HttpResponse.json({ ...found, ...(body as object) });
    }),
    http.post(`${API}/projects/${P1}/tasks`, async ({ request }) => {
      const body = await request.json();
      calls.post.push(body);
      return HttpResponse.json(task(9), { status: 201 });
    }),
    http.delete(`${API}/tasks/:id`, ({ params }) => {
      calls.del.push(String(params.id));
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return calls;
}
const as = (role: 'employee' | 'manager' | 'hr') =>
  server.use(...signedInHandlers(userWithRole(role)));

describe('access and structure', () => {
  it('is not for people without a task permission', async () => {
    server.use(
      ...signedInHandlers(userWithPermissions({ 'notification.manage_own_prefs': 'own' })),
    );
    await renderApp('/tasks');
    expect(await screen.findByText('No access')).toBeInTheDocument();
  });

  it('needs the task permission and nothing else', async () => {
    server.use(...signedInHandlers(userWithPermissions({ 'task.view': 'own' })));
    serve([task(1, { canEdit: false })]);
    await renderApp('/tasks');
    expect(await screen.findByText('Task 1')).toBeInTheDocument();
  });

  it('gives employees the list without a way to create', async () => {
    serve([task(1, { canEdit: false })], [summary({ canEdit: false })]);
    await renderApp('/tasks');
    expect(await screen.findByText('Task 1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New task' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('is in German and Bulgarian', async () => {
    serve([task(1)]);
    await initTestI18n('de');
    const { unmount } = await renderApp('/tasks');
    expect(await screen.findByRole('heading', { name: 'Aufgaben' })).toBeInTheDocument();
    unmount();
    await initTestI18n('bg');
    await renderApp('/tasks');
    expect(await screen.findByRole('heading', { name: 'Задачи' })).toBeInTheDocument();
  });
});

describe('the list and the board', () => {
  it('shows key, assignee, due date, overdue flag and hours', async () => {
    as('manager');
    serve([
      task(1, {
        dueDate: '2026-01-02',
        overdue: true,
        estimateHours: 2.5,
        milestone: { id: uuid(301), title: 'Beta' },
      }),
      task(2, { assignee: null, status: 'done', doneOn: '2026-01-03' }),
    ]);
    await renderApp('/tasks');
    const rows = within(await screen.findByRole('list', { name: 'Tasks' })).getAllByRole(
      'listitem',
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('WEB-1');
    expect(rows[0]).toHaveTextContent('Dan Dev');
    expect(rows[0]).toHaveTextContent('Beta');
    expect(rows[0]).toHaveTextContent('Overdue');
    expect(rows[0]).toHaveTextContent('2.5 h');
    expect(rows[1]).toHaveTextContent('Unassigned');
    expect(rows[1]).not.toHaveTextContent('Overdue');
  });

  it('asks for open tasks first and passes every filter to the API', async () => {
    as('manager');
    const calls = serve([task(1)]);
    await renderApp('/tasks');
    await screen.findByText('Task 1');
    expect(calls.tasks.at(-1)?.searchParams.get('status')).toBe('open');
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Status'), 'review');
    await user.selectOptions(screen.getByLabelText('Type'), 'non_functional');
    await user.selectOptions(screen.getByLabelText('Project'), P1);
    await user.click(screen.getByRole('checkbox', { name: 'Assigned to me' }));
    await user.type(screen.getByRole('searchbox'), 'WEB-1');
    await waitFor(() => {
      const url = calls.tasks.at(-1)!.searchParams;
      expect([
        url.get('status'),
        url.get('type'),
        url.get('projectId'),
        url.get('assignee'),
        url.get('q'),
      ]).toEqual(['review', 'non_functional', P1, 'me', 'WEB-1']);
    });
  });

  it('has the list and the board in the side menu, which keeps the project', async () => {
    as('manager');
    const calls = serve([task(1)]);
    const { router } = await renderApp(`/tasks?project=${P1}`);
    const user = userEvent.setup();
    const menu = await screen.findByRole('list', { name: 'Sections of Tasks' });
    const links = within(menu).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['List', 'Board']);
    expect(links[0]).toHaveAttribute('aria-current', 'page');
    await user.click(links[1]!);
    expect(await screen.findByRole('heading', { name: 'To do (1)' })).toBeInTheDocument();
    expect(router.state.location.search).toBe(`?project=${P1}&view=board`);
    expect(links[1]).toHaveAttribute('aria-current', 'page');
    expect(links[0]).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('button', { name: 'Board' })).toHaveAttribute('aria-pressed', 'true');
    expect(calls.tasks.at(-1)?.searchParams.get('projectId')).toBe(P1);
    // the tabs of the page and the menu say the same
    await user.click(screen.getByRole('button', { name: 'List' }));
    expect(links[0]).toHaveAttribute('aria-current', 'page');
    expect(router.state.location.search).toBe(`?project=${P1}`);
  });

  it('starts the board on page 1 when it is opened from the side menu', async () => {
    as('manager');
    serve();
    server.use(
      http.get(`${API}/tasks`, () =>
        HttpResponse.json({ items: [task(1)], total: 120, page: 1, pageSize: 50 }),
      ),
    );
    await renderApp('/tasks');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Page 2 of 3')).toBeInTheDocument();
    const menu = screen.getByRole('list', { name: 'Sections of Tasks' });
    await user.click(within(menu).getByRole('link', { name: 'Board' }));
    expect(await screen.findByText('Page 1 of 3')).toBeInTheDocument();
    await user.click(within(menu).getByRole('link', { name: 'List' }));
    expect(await screen.findByText('Page 1 of 3')).toBeInTheDocument();
  });

  it('puts the list and the board above the filters', async () => {
    as('manager');
    serve([task(1)]);
    await renderApp('/tasks');
    const tabs = await screen.findByRole('group', { name: 'View' });
    expect(
      tabs.compareDocumentPosition(screen.getByRole('searchbox')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('groups the board by status', async () => {
    as('manager');
    serve([task(1), task(2, { status: 'in_progress' }), task(3, { status: 'done' })]);
    await renderApp('/tasks?view=board');
    for (const [heading, title] of [
      ['To do (1)', 'Task 1'],
      ['In progress (1)', 'Task 2'],
      ['In review (0)', null],
      ['Done (1)', 'Task 3'],
    ] as const) {
      const section = (await screen.findByRole('heading', { name: heading })).closest('section')!;
      if (title) expect(within(section).getByText(title)).toBeInTheDocument();
      else expect(within(section).queryAllByRole('listitem')).toHaveLength(0);
    }
  });

  it('shows an empty state and an error with a retry', async () => {
    as('manager');
    serve([]);
    const { unmount } = await renderApp('/tasks');
    expect(await screen.findByText('No tasks to show.')).toBeInTheDocument();
    unmount();
    server.use(http.get(`${API}/tasks`, () => errorResponse('INTERNAL', 500)));
    await renderApp('/tasks');
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('a search in the address', () => {
  it('replaces the search when a link opens a task while the page is open', async () => {
    as('manager');
    const calls = serve([task(1)]);
    const { router } = await renderApp('/tasks');
    await screen.findByRole('list', { name: 'Tasks' });
    await router.navigate(`/tasks?project=${uuid(200)}&q=WEB-7`);
    await waitFor(() => expect(calls.tasks.at(-1)?.searchParams.get('q')).toBe('WEB-7'));
    expect(calls.tasks.at(-1)?.searchParams.get('status')).toBe('all');
    expect(screen.getByRole('searchbox', { name: /search/i })).toHaveValue('WEB-7');
  });
});

describe('changing tasks', () => {
  it('moves a task with the status select, sending only the status', async () => {
    as('employee');
    const calls = serve([task(1, { canEdit: false, canMove: true })]);
    await renderApp('/tasks');
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText('Status of WEB-1'), 'in_progress');
    await waitFor(() => expect(calls.patch).toEqual([{ status: 'in_progress' }]));
  });

  it('shows the status as text when the person cannot move the task', async () => {
    serve([task(1, { canEdit: false, canMove: false, status: 'review' })]);
    await renderApp('/tasks');
    const row = (await screen.findByText('Task 1')).closest('li')!;
    expect(within(row).queryByRole('combobox')).not.toBeInTheDocument();
    expect(row).toHaveTextContent('In review');
  });

  it('shows the API error when a move is refused', async () => {
    as('employee');
    serve([task(1)]);
    server.use(http.patch(`${API}/tasks/:id`, () => errorResponse('FORBIDDEN', 403)));
    await renderApp('/tasks');
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText('Status of WEB-1'), 'done');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  const openNew = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await screen.findByRole('button', { name: 'New task' }));
    return within(screen.getByRole('form', { name: 'New task' }));
  };
  const API_PROJECT = summary({ id: uuid(202), code: 'API', name: 'Interface' });

  it('creates a task in a dialog from a title and a project, and says so', async () => {
    as('manager');
    const calls = serve([task(1)], [summary(), API_PROJECT]);
    await renderApp('/tasks');
    const user = userEvent.setup();
    const form = await openNew(user);
    expect(screen.getByRole('dialog', { name: 'New task' })).toBeInTheDocument();
    expect(form.getByLabelText('Title')).toHaveFocus();
    await user.click(form.getByRole('button', { name: 'Create task' }));
    expect(await form.findAllByText('This field is required.')).toHaveLength(2); // title, project
    expect(calls.post).toEqual([]);
    await user.type(form.getByLabelText('Title'), 'Write the login');
    await user.selectOptions(form.getByLabelText('Project'), P1);
    await user.click(form.getByRole('button', { name: 'Create task' }));
    expect(await screen.findByText('WEB-9 created.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.post).toEqual([
      { title: 'Write the login', type: 'functional', status: 'todo', priority: 'normal' },
    ]);
  });

  it('sends who, how urgent, by when and every field that was added', async () => {
    as('manager');
    const calls = serve([]);
    await renderApp('/tasks');
    const user = userEvent.setup();
    const form = await openNew(user);
    // the only project is chosen already
    expect(form.getByLabelText('Project')).toHaveValue(P1);
    await user.type(form.getByLabelText('Title'), 'Write the login');
    await form.findByRole('option', { name: 'Dan Dev' });
    await user.selectOptions(form.getByLabelText('Assigned to'), DAN.id);
    expect(form.getByRole('radio', { name: 'Normal' })).toBeChecked();
    await user.click(form.getByRole('radio', { name: 'High' }));
    await user.click(form.getByRole('button', { name: 'Tomorrow' }));
    const tomorrow = addDays(todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone), 1);
    expect(form.getByLabelText('Due date')).toHaveValue(tomorrow);

    // rarely used fields open with their button, take the focus, and the button goes
    for (const label of ['Milestone', 'Estimate (hours)', 'Type', 'Status', 'Description'])
      expect(form.queryByLabelText(label)).not.toBeInTheDocument();
    await user.click(form.getByRole('button', { name: 'Description' }));
    expect(form.getByLabelText('Description')).toHaveFocus();
    expect(form.queryByRole('button', { name: 'Description' })).not.toBeInTheDocument();
    await user.keyboard('With email');
    await user.click(form.getByRole('button', { name: 'Milestone' }));
    await user.selectOptions(form.getByLabelText('Milestone'), uuid(301));
    await user.click(form.getByRole('button', { name: 'Estimate' }));
    await user.type(form.getByLabelText('Estimate (hours)'), '2.5');
    await user.click(form.getByRole('button', { name: 'Type' }));
    await user.selectOptions(form.getByLabelText('Type'), 'non_functional');
    await user.click(form.getByRole('button', { name: 'Status' }));
    await user.selectOptions(form.getByLabelText('Status'), 'in_progress');
    expect(form.queryByRole('group', { name: 'Add to the task' })).not.toBeInTheDocument();
    await user.click(form.getByRole('button', { name: 'Create task' }));
    await waitFor(() =>
      expect(calls.post).toEqual([
        {
          title: 'Write the login',
          description: 'With email',
          type: 'non_functional',
          status: 'in_progress',
          priority: 'high',
          milestoneId: uuid(301),
          assigneeEmployeeId: DAN.id,
          estimateHours: 2.5,
          dueDate: tomorrow,
        },
      ]),
    );
  });

  it('takes a quick due date away with a second tap, and marks one that is typed', async () => {
    as('manager');
    serve([]);
    await renderApp('/tasks');
    const user = userEvent.setup();
    const form = await openNew(user);
    const today = form.getByRole('button', { name: 'Today' });
    await user.click(today);
    expect(today).toHaveAttribute('aria-pressed', 'true');
    await user.click(today);
    expect(today).toHaveAttribute('aria-pressed', 'false');
    expect(form.getByLabelText('Due date')).toHaveValue('');
    const week = addDays(todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone), 7);
    fireEvent.change(form.getByLabelText('Due date'), { target: { value: week } });
    expect(form.getByRole('button', { name: 'In a week' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('offers people and milestones of the chosen project only, and forgets them with it', async () => {
    as('manager');
    const calls = serve([], [summary(), API_PROJECT]);
    server.use(
      http.get(`${API}/projects/${API_PROJECT.id}`, () =>
        HttpResponse.json({
          ...detail,
          ...API_PROJECT,
          lead: null,
          milestones: [],
          assignments: [],
        }),
      ),
      http.post(`${API}/projects/:id/tasks`, async ({ request }) => {
        calls.post.push(await request.json());
        return HttpResponse.json(task(9), { status: 201 });
      }),
    );
    // the project of the filter is where a new task goes
    await renderApp(`/tasks?project=${P1}`);
    const user = userEvent.setup();
    const form = await openNew(user);
    expect(form.getByLabelText('Project')).toHaveValue(P1);
    await form.findByRole('option', { name: 'Dan Dev' });
    await user.selectOptions(form.getByLabelText('Assigned to'), DAN.id);
    await user.selectOptions(form.getByLabelText('Project'), API_PROJECT.id);
    expect(await form.findByText('Nobody is on this project yet.')).toBeInTheDocument();
    expect(form.getByLabelText('Assigned to')).toHaveValue('');
    expect(form.queryByRole('button', { name: 'Milestone' })).not.toBeInTheDocument();
    await user.selectOptions(form.getByLabelText('Project'), '');
    expect(form.getByLabelText('Assigned to')).toBeDisabled();
    expect(form.getByLabelText('Assigned to')).toHaveDisplayValue('Choose a project first');
    await user.selectOptions(form.getByLabelText('Project'), API_PROJECT.id);
    await user.type(form.getByLabelText('Title'), 'x');
    await user.click(form.getByRole('button', { name: 'Create task' }));
    await waitFor(() => expect(calls.post).toHaveLength(1));
    expect(calls.post[0]).not.toHaveProperty('assigneeEmployeeId');
  });

  it('starts without a project when the one of the filter is not theirs to change', async () => {
    as('manager');
    serve([], [summary({ canEdit: false }), API_PROJECT, summary({ id: uuid(203), code: 'OPS' })]);
    await renderApp(`/tasks?project=${P1}`);
    const form = await openNew(userEvent.setup());
    expect(form.getByLabelText('Project')).toHaveDisplayValue('Choose a project');
    expect(form.queryByRole('option', { name: 'WEB · Website' })).not.toBeInTheDocument();
  });

  it('sends nothing when the dialog is cancelled, and cannot be closed while sending', async () => {
    as('manager');
    const calls = serve([]);
    const pending = holdRequest();
    server.use(
      http.post(`${API}/projects/${P1}/tasks`, async ({ request }) => {
        calls.post.push(await request.json());
        await pending.held;
        return HttpResponse.json(task(9), { status: 201 });
      }),
    );
    await renderApp('/tasks');
    const user = userEvent.setup();
    let form = await openNew(user);
    await user.type(form.getByLabelText('Title'), 'Half');
    await user.click(form.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.post).toEqual([]);
    form = await openNew(user);
    expect(form.getByLabelText('Title')).toHaveValue(''); // starts afresh
    await user.type(form.getByLabelText('Title'), 'Whole{Enter}');
    await expectDialogLocked(user, 'Cancel');
    pending.release();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.post).toHaveLength(1);
  });

  it('explains a refused assignee', async () => {
    as('manager');
    serve([]);
    server.use(
      http.post(`${API}/projects/${P1}/tasks`, () =>
        errorResponse('VALIDATION_FAILED', 400, {
          details: [{ path: 'assigneeEmployeeId', code: 'assignee_not_on_project', message: 'x' }],
        }),
      ),
    );
    await renderApp('/tasks?project=' + P1);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'New task' }));
    const form = screen.getByRole('form', { name: 'New task' });
    await user.type(within(form).getByLabelText('Title'), 'x');
    await user.click(within(form).getByRole('button', { name: 'Create task' }));
    expect(
      await within(form).findByText('Only people on the project can be given its tasks.'),
    ).toBeInTheDocument();
  });

  it('edits only what changed, and deletes', async () => {
    as('manager');
    const calls = serve([task(1)]);
    await renderApp('/tasks');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const form = screen.getByRole('form', { name: 'Edit task' });
    const title = within(form).getByLabelText('Title');
    await user.clear(title);
    await user.type(title, 'Renamed');
    await user.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.patch).toEqual([{ title: 'Renamed' }]));
    expect(await screen.findByText('WEB-1 saved.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await user.click(await screen.findByRole('button', { name: 'Yes, delete it' }));
    await waitFor(() => expect(calls.del).toEqual([uuid(501)]));
  });
});

describe('the card on the board', () => {
  const card = async (title: string) => (await screen.findByText(title)).closest('li')!;

  it('says nothing about type and priority of a usual task', async () => {
    as('manager');
    serve([task(1)]);
    await renderApp('/tasks?view=board');
    const usual = await card('Task 1');
    expect(usual).not.toHaveTextContent(/functional|normal|priority/i);
  });

  it('says what stands out: a high or low priority, a non-functional task', async () => {
    as('manager');
    serve([task(1, { priority: 'high', type: 'non_functional' }), task(2, { priority: 'low' })]);
    await renderApp('/tasks?view=board');
    const first = await card('Task 1');
    expect(within(first).getByText('High priority')).toBeInTheDocument();
    expect(within(first).getByText('Non-functional')).toBeInTheDocument();
    const second = await card('Task 2');
    expect(within(second).getByText('Low priority')).toBeInTheDocument();
    expect(second).not.toHaveTextContent('Non-functional');
  });

  it('says once that a task is overdue, beside its date, and still reads the date as due', async () => {
    as('manager');
    serve([
      task(1, { dueDate: '2026-01-02', overdue: true, estimateHours: 2.5 }),
      task(2, { dueDate: '2027-01-02', milestone: { id: uuid(301), title: 'Beta' } }),
    ]);
    await renderApp('/tasks?view=board');
    const late = await card('Task 1');
    expect(within(late).getAllByText('Overdue')).toHaveLength(1);
    expect(within(late).getByText('2 Jan 2026')).toBeInTheDocument();
    expect(within(late).getByText('Due 2 Jan 2026')).toHaveClass('sr-only');
    expect(late).toHaveTextContent('Dan Dev');
    expect(late).toHaveTextContent('2.5 h');
    const early = await card('Task 2');
    expect(within(early).getByText('Due 2 Jan 2027')).not.toHaveClass('sr-only');
    expect(early).not.toHaveTextContent('Overdue');
    expect(early).toHaveTextContent('Beta');
  });

  it('shows the day a task was done instead of its due date', async () => {
    as('manager');
    serve([task(1, { status: 'done', doneOn: '2026-01-03', dueDate: '2026-01-02' })]);
    await renderApp('/tasks?view=board');
    const done = await card('Task 1');
    expect(done).toHaveTextContent('Done 3 Jan 2026');
    expect(done).not.toHaveTextContent('2 Jan 2026');
    expect(done).not.toHaveTextContent('Overdue');
  });

  it('changes the status in the list under the bar', async () => {
    as('manager');
    const calls = serve([task(1)]);
    await renderApp('/tasks?view=board');
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText('Status of WEB-1'), 'review');
    await waitFor(() => expect(calls.patch).toEqual([{ status: 'review' }]));
  });

  it('shows the status as text, without actions, to a person who cannot change the task', async () => {
    serve([task(1, { canEdit: false, canMove: false, status: 'review', assignee: null })]);
    await renderApp('/tasks?view=board');
    const fixed = await card('Task 1');
    expect(within(fixed).getByText('In review')).toBeInTheDocument();
    expect(within(fixed).getByText('Unassigned')).toBeInTheDocument();
    expect(within(fixed).queryByRole('combobox')).not.toBeInTheDocument();
    expect(within(fixed).queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows the error on the card when the change is refused', async () => {
    as('manager');
    serve([task(1)]);
    server.use(http.patch(`${API}/tasks/:id`, () => errorResponse('FORBIDDEN', 403)));
    await renderApp('/tasks?view=board');
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText('Status of WEB-1'), 'done');
    expect(await within(await card('Task 1')).findByRole('alert')).toBeInTheDocument();
  });
});

describe('deleting a task', () => {
  const question = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    return within(await screen.findByRole('dialog', { name: /Delete this task/ }));
  };

  it.each(['/tasks', '/tasks?view=board'])(
    'asks first and says so afterwards (%s)',
    async (path) => {
      as('manager');
      const items = [task(1)];
      const calls = serve(items);
      await renderApp(path);
      const user = userEvent.setup();
      const dialog = await question(user);
      expect(dialog.getByText('WEB-1')).toBeInTheDocument();
      expect(dialog.getByText(/“Task 1” is deleted for everyone/)).toBeInTheDocument();
      expect(calls.del).toEqual([]);
      items.pop();
      await user.click(dialog.getByRole('button', { name: 'Yes, delete it' }));
      expect(await screen.findByText('WEB-1 deleted.')).toBeInTheDocument();
      expect(calls.del).toEqual([uuid(501)]);
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(screen.queryByText('Task 1')).not.toBeInTheDocument();
    },
  );

  it('deletes nothing on Cancel or Escape', async () => {
    as('manager');
    const calls = serve([task(1)]);
    await renderApp('/tasks?view=board');
    const user = userEvent.setup();
    await user.click((await question(user)).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await question(user);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.del).toEqual([]);
    expect(screen.getByText('Task 1')).toBeInTheDocument();
  });

  it('cannot be closed while the task is being deleted, and is sent once', async () => {
    as('manager');
    const calls = serve([task(1)]);
    const { held, release } = holdRequest();
    server.use(
      http.delete(`${API}/tasks/:id`, async ({ params }) => {
        calls.del.push(String(params.id));
        await held;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await renderApp('/tasks?view=board');
    const user = userEvent.setup();
    const dialog = await question(user);
    const confirm = dialog.getByRole('button', { name: 'Yes, delete it' });
    await user.click(confirm);
    await expectDialogLocked(user, 'Cancel');
    expect(confirm).toBeDisabled();
    release();
    expect(await screen.findByText('WEB-1 deleted.')).toBeInTheDocument();
    expect(calls.del).toEqual([uuid(501)]);
  });

  it('stays open and says why a task with logged time cannot be deleted', async () => {
    as('manager');
    serve([task(1)]);
    server.use(
      http.delete(`${API}/tasks/:id`, () =>
        errorResponse('CONFLICT', 409, { params: { field: 'time_logged' } }),
      ),
    );
    await renderApp('/tasks');
    const user = userEvent.setup();
    const dialog = await question(user);
    await user.click(dialog.getByRole('button', { name: 'Yes, delete it' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'This task has logged time, so it cannot be deleted. Set it to Done instead.',
    );
    expect(screen.queryByText('WEB-1 deleted.')).not.toBeInTheDocument();
    // the next question starts without the old error
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect((await question(user)).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows any other refusal in the dialog', async () => {
    as('manager');
    serve([task(1)]);
    server.use(http.delete(`${API}/tasks/:id`, () => errorResponse('FORBIDDEN', 403)));
    await renderApp('/tasks?view=board');
    const user = userEvent.setup();
    const dialog = await question(user);
    await user.click(dialog.getByRole('button', { name: 'Yes, delete it' }));
    const alert = await dialog.findByRole('alert');
    expect(alert).not.toHaveTextContent('logged time');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('editing in the dialog', () => {
  it('shows what the task has, and closes without a request when nothing changed', async () => {
    as('manager');
    const calls = serve([
      task(1, {
        description: 'Text',
        estimateHours: 2,
        milestone: { id: uuid(301), title: 'Beta' },
        dueDate: '2030-01-02',
      }),
    ]);
    await renderApp('/tasks?view=board');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Edit task' }));
    expect(dialog.getByText('WEB-1')).toBeInTheDocument();
    expect(dialog.queryByLabelText('Project')).not.toBeInTheDocument();
    expect(dialog.getByLabelText('Description')).toHaveValue('Text');
    expect(dialog.getByLabelText('Milestone')).toHaveValue(uuid(301));
    expect(dialog.getByLabelText('Estimate (hours)')).toHaveValue('2');
    expect(dialog.getByLabelText('Assigned to')).toHaveValue(DAN.id);
    expect(dialog.getByLabelText('Status')).toHaveValue('todo');
    expect(dialog.getByLabelText('Due date')).toHaveValue('2030-01-02');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.patch).toEqual([]);
    expect(screen.queryByText('WEB-1 saved.')).not.toBeInTheDocument();
  });

  it('closes and says so when the saved task moves to another column', async () => {
    as('manager');
    const items = [task(1)];
    serve(items);
    server.use(
      http.patch(`${API}/tasks/:id`, async ({ request }) => {
        items[0] = { ...items[0]!, ...((await request.json()) as object) };
        return HttpResponse.json(items[0]);
      }),
    );
    await renderApp('/tasks?view=board');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Edit task' }));
    await user.selectOptions(dialog.getByLabelText('Status'), 'review');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('WEB-1 saved.')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'In review (1)' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('on the project page', () => {
  it('shows the number of open tasks and links to them', async () => {
    as('manager');
    serve([task(1), task(2)]);
    server.use(http.get(`${API}/projects/${P1}`, () => HttpResponse.json(detail)));
    await renderApp(`/projects/${P1}`);
    expect(await screen.findByText('2 open tasks')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the tasks' })).toHaveAttribute(
      'href',
      `/tasks?project=${P1}`,
    );
  });

  it('is hidden from people who cannot see tasks', async () => {
    server.use(...signedInHandlers(userWithPermissions({ 'project.view': 'own' })));
    serve([task(1)]);
    await renderApp(`/projects/${P1}`);
    await screen.findByRole('heading', { name: 'Website' });
    expect(screen.queryByRole('link', { name: 'Open the tasks' })).not.toBeInTheDocument();
  });
});

describe('drag and drop on the board', () => {
  /** jsdom has no layout: four columns of 200px side by side. */
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const at = TASK_STATUSES.indexOf(this.getAttribute('data-column') as TaskStatus);
      if (at >= 0) return new DOMRect(at * 200, 0, 190, 600);
      // the board itself is the parent of the columns
      return this.querySelector(':scope > [data-column]')
        ? new DOMRect(0, 0, 790, 600)
        : new DOMRect(0, 0, 180, 100);
    });
  });
  afterEach(() => vi.restoreAllMocks());
  const column = async (heading: RegExp) =>
    (await screen.findByRole('heading', { name: heading })).closest('section')!;
  const card = (title: string) => screen.getByText(title).closest('li')!;
  const at = (status: TaskStatus) => ({
    clientX: TASK_STATUSES.indexOf(status) * 200 + 100,
    clientY: 300,
  });
  const mouse = { pointerId: 1, button: 0, buttons: 1, pointerType: 'mouse' };
  const pickUp = (el: HTMLElement, from: TaskStatus, over: TaskStatus) => {
    fireEvent.pointerDown(el, { ...mouse, ...at(from) });
    fireEvent.pointerMove(window, { ...mouse, ...at(over) });
  };
  const dragTo = (el: HTMLElement, from: TaskStatus, to: TaskStatus) => {
    pickUp(el, from, to);
    fireEvent.pointerUp(window, { ...mouse, ...at(to) });
  };

  it('moves a card to the column it is dropped on, with the same request as the select', async () => {
    as('manager');
    const calls = serve([task(1), task(2, { status: 'in_progress' })]);
    await renderApp('/tasks?view=board');
    const done = await column(/^Done/);
    dragTo(card('Task 1'), 'todo', 'done');
    // the card waits in its new column while the request runs
    expect(within(done).getByText('Task 1')).toBeInTheDocument();
    await waitFor(() => expect(calls.patch).toEqual([{ status: 'done' }]));
    expect(await screen.findByText('WEB-1 moved to Done')).toBeInTheDocument();
  });

  it('keeps the status select on every movable card', async () => {
    as('manager');
    serve([task(1)]);
    await renderApp('/tasks?view=board');
    await column(/^To do/);
    expect(screen.getByLabelText('Status of WEB-1')).toBeInTheDocument();
    expect(card('Task 1')).toHaveAttribute('data-draggable', 'true');
  });

  it('does not let a card be picked up when the person cannot move it', async () => {
    as('employee');
    const calls = serve([task(1, { canEdit: false, canMove: false })]);
    await renderApp('/tasks?view=board');
    const done = await column(/^Done/);
    expect(card('Task 1')).not.toHaveAttribute('data-draggable');
    dragTo(card('Task 1'), 'todo', 'done');
    expect(within(done).queryByText('Task 1')).not.toBeInTheDocument();
    expect(calls.patch).toEqual([]);
  });

  it('sends nothing when a card is dropped back on its own column', async () => {
    as('manager');
    const calls = serve([task(1)]);
    await renderApp('/tasks?view=board');
    await column(/^To do/);
    dragTo(card('Task 1'), 'todo', 'todo');
    await new Promise((r) => setTimeout(r, 50));
    expect(calls.patch).toEqual([]);
  });

  it('puts the card back and shows the error when the move is refused', async () => {
    as('manager');
    serve([task(1)]);
    server.use(http.patch(`${API}/tasks/:id`, () => errorResponse('FORBIDDEN', 403)));
    await renderApp('/tasks?view=board');
    const done = await column(/^Done/);
    dragTo(card('Task 1'), 'todo', 'done');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await waitFor(() => expect(within(done).queryByText('Task 1')).not.toBeInTheDocument());
    expect(within(await column(/^To do/)).getByText('Task 1')).toBeInTheDocument();
  });

  it('shows where the card would land while it is held over a column; Escape puts it back', async () => {
    as('manager');
    // the list comes newest first; the card takes that place in the other column, not the end
    const calls = serve([task(3, { status: 'done' }), task(2), task(1, { status: 'done' })]);
    await renderApp('/tasks?view=board');
    const done = await column(/^Done/);
    pickUp(card('Task 2'), 'todo', 'done');
    expect(await screen.findByRole('heading', { name: 'Done (3)' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'To do (0)' })).toBeInTheDocument();
    const order = [...done.querySelectorAll('li')].map((li) => li.textContent);
    expect(order.map((text) => /Task \d/.exec(text)![0])).toEqual(['Task 3', 'Task 2', 'Task 1']);
    expect(done.querySelector('[data-dragging]')).toHaveTextContent('Task 2');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('heading', { name: 'To do (1)' })).toBeInTheDocument();
    expect(document.querySelector('[data-dragging], [data-drag-copy]')).toBeNull();
    fireEvent.pointerUp(window, { ...mouse, ...at('done') });
    await new Promise((r) => setTimeout(r, 50));
    expect(calls.patch).toEqual([]);
  });

  it('changes nothing when the card is let go outside the board', async () => {
    as('manager');
    const calls = serve([task(1)]);
    await renderApp('/tasks?view=board');
    const done = await column(/^Done/);
    pickUp(card('Task 1'), 'todo', 'done');
    expect(await within(done).findByText('Task 1')).toBeInTheDocument();
    // between two columns it stays where it is held
    fireEvent.pointerMove(window, { ...mouse, clientX: 595, clientY: 300 });
    await new Promise((r) => setTimeout(r, 150));
    expect(within(done).getByText('Task 1')).toBeInTheDocument();
    fireEvent.pointerUp(window, { ...mouse, clientX: 1000, clientY: 300 });
    expect(within(await column(/^To do/)).getByText('Task 1')).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 50));
    expect(calls.patch).toEqual([]);
  });

  /** PATCH requests that wait until the test answers them, in the order they came. */
  const heldRequests = () => {
    const waiting: { status: string; answer: (refuse?: boolean) => void }[] = [];
    server.use(
      http.patch(`${API}/tasks/:id`, async ({ request }) => {
        const { status } = (await request.json()) as { status: string };
        const refuse = await new Promise<boolean>((resolve) =>
          waiting.push({ status, answer: (no = false) => resolve(no) }),
        );
        return refuse ? errorResponse('FORBIDDEN', 403) : HttpResponse.json(task(1));
      }),
    );
    return waiting;
  };

  it('a card moved again while it is saved ends where it was dropped last', async () => {
    as('manager');
    serve([task(1)]);
    const waiting = heldRequests();
    await renderApp('/tasks?view=board');
    const done = await column(/^Done/);
    dragTo(card('Task 1'), 'todo', 'in_progress');
    await waitFor(() => expect(waiting).toHaveLength(1));
    expect(screen.getByLabelText('Status of WEB-1')).toBeDisabled();
    dragTo(card('Task 1'), 'in_progress', 'done');
    expect(within(done).getByText('Task 1')).toBeInTheDocument();
    // the second request waits for the first, and the card does not jump back in between
    await new Promise((r) => setTimeout(r, 50));
    expect(waiting).toHaveLength(1);
    waiting[0]!.answer();
    await waitFor(() => expect(waiting).toHaveLength(2));
    expect(waiting.map((w) => w.status)).toEqual(['in_progress', 'done']);
    expect(within(done).getByText('Task 1')).toBeInTheDocument();
    waiting[1]!.answer();
    expect(await screen.findByText('WEB-1 moved to Done')).toBeInTheDocument();
  });

  it('says so when the first of two moves is refused, also when the second one works', async () => {
    as('manager');
    serve([task(1), task(2)]);
    const waiting = heldRequests();
    await renderApp('/tasks?view=board');
    await column(/^Done/);
    dragTo(card('Task 1'), 'todo', 'done');
    await waitFor(() => expect(waiting).toHaveLength(1));
    dragTo(card('Task 2'), 'todo', 'done');
    await waitFor(() => expect(waiting).toHaveLength(2));
    waiting[0]!.answer(true);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(within(await column(/^To do/)).getByText('Task 1')).toBeInTheDocument();
    waiting[1]!.answer();
    expect(await screen.findByText('WEB-2 moved to Done')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('two quick moves both stay in their new column while they are saved', async () => {
    as('manager');
    const calls = serve([task(1), task(2)]);
    await renderApp('/tasks?view=board');
    const done = await column(/^Done/);
    dragTo(card('Task 1'), 'todo', 'done');
    dragTo(card('Task 2'), 'todo', 'done');
    expect(within(done).getByText('Task 1')).toBeInTheDocument();
    expect(within(done).getByText('Task 2')).toBeInTheDocument();
    await waitFor(() => expect(calls.patch).toHaveLength(2));
  });
});
