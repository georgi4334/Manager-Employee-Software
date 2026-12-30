import {
  addDays,
  todayIn,
  type ChecklistDetail,
  type ChecklistSummary,
  type ChecklistTemplate,
  type MyChecklistItem,
} from '@intime/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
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
const EVA = { id: uuid(1), firstName: 'Eva', lastName: 'Martin' };
const MIA = { id: uuid(2), firstName: 'Mia', lastName: 'Lead' };
const today = todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone);

const item = (n: number, o: Partial<ChecklistDetail['items'][number]> = {}) => ({
  id: uuid(100 + n),
  title: `Step ${n}`,
  description: null,
  responsible: 'manager' as const,
  assignee: MIA,
  dueDate: addDays(today, 10),
  done: false,
  doneAt: null,
  doneBy: null,
  canTick: true,
  ...o,
});

const detail = (o: Partial<ChecklistDetail> = {}): ChecklistDetail => ({
  id: uuid(50),
  employee: EVA,
  kind: 'onboarding',
  name: 'Standard',
  anchorDate: today,
  status: 'open',
  done: 1,
  total: 3,
  overdue: 1,
  createdAt: '2026-11-01T08:00:00Z',
  items: [
    item(1, {
      title: 'Sign the contract',
      responsible: 'hr',
      assignee: null,
      dueDate: addDays(today, -2),
    }),
    item(2, { title: 'Welcome lunch', dueDate: today }),
    item(3, {
      title: 'Read the handbook',
      responsible: 'employee',
      assignee: EVA,
      done: true,
      doneAt: '2026-11-02T10:00:00Z',
      doneBy: EVA,
    }),
  ],
  completedAt: null,
  cancelledAt: null,
  canManage: true,
  ...o,
});

const summary = (o: Partial<ChecklistSummary> = {}): ChecklistSummary => ({
  id: uuid(50),
  employee: EVA,
  kind: 'onboarding',
  name: 'Standard',
  anchorDate: today,
  status: 'open',
  done: 1,
  total: 4,
  overdue: 2,
  createdAt: '2026-11-01T08:00:00Z',
  ...o,
});

const template = (o: Partial<ChecklistTemplate> = {}): ChecklistTemplate => ({
  id: uuid(70),
  name: 'Standard onboarding',
  kind: 'onboarding',
  isDefault: true,
  items: [{ id: uuid(71), title: 'Laptop', description: null, responsible: 'hr', offsetDays: -3 }],
  canEdit: true,
  ...o,
});

const mine = (o: Partial<MyChecklistItem> = {}): MyChecklistItem => ({
  ...item(9, { title: 'Order a laptop', dueDate: addDays(today, -1) }),
  checklist: { id: uuid(50), kind: 'onboarding', employee: EVA },
  mine: true,
  ...o,
});

interface Served {
  detail?: ChecklistDetail;
  list?: ChecklistSummary[];
  templates?: ChecklistTemplate[];
  mine?: MyChecklistItem[];
}

function serve(o: Served = {}) {
  const calls = {
    ticks: [] as { url: string; body: unknown }[],
    posts: [] as { url: string; body: unknown }[],
    puts: [] as { url: string; body: unknown }[],
    patches: [] as { url: string; body: unknown }[],
    deletes: [] as string[],
    lists: [] as URL[],
  };
  const current = o.detail ?? detail();
  server.use(
    http.get(`${API}/checklists/my-items`, () => HttpResponse.json({ items: o.mine ?? [] })),
    http.get(`${API}/checklists`, ({ request }) => {
      calls.lists.push(new URL(request.url));
      const items = o.list ?? [];
      return HttpResponse.json({ items, total: items.length, page: 1, pageSize: 25 });
    }),
    http.get(`${API}/checklists/:id`, ({ params }) =>
      params.id === current.id ? HttpResponse.json(current) : errorResponse('NOT_FOUND', 404),
    ),
    http.put(`${API}/checklists/:id/items/:itemId/done`, async ({ request }) => {
      calls.ticks.push({ url: request.url, body: await request.json() });
      return HttpResponse.json(current);
    }),
    http.post(`${API}/checklists/:id/cancel`, ({ request }) => {
      calls.posts.push({ url: request.url, body: null });
      return HttpResponse.json({
        ...current,
        status: 'cancelled',
        cancelledAt: '2026-11-03T08:00:00Z',
      });
    }),
    http.post(`${API}/checklists/:id/items`, async ({ request }) => {
      calls.posts.push({ url: request.url, body: await request.json() });
      return HttpResponse.json(current, { status: 201 });
    }),
    http.patch(`${API}/checklists/:id/items/:itemId`, async ({ request }) => {
      calls.patches.push({ url: request.url, body: await request.json() });
      return HttpResponse.json(current);
    }),
    http.post(`${API}/checklists`, async ({ request }) => {
      calls.posts.push({ url: request.url, body: await request.json() });
      return HttpResponse.json(current, { status: 201 });
    }),
    http.get(`${API}/checklist-templates`, () =>
      HttpResponse.json({ items: o.templates ?? [template()] }),
    ),
    http.get(`${API}/checklist-templates/:id`, ({ params }) => {
      const found = (o.templates ?? [template()]).find((t) => t.id === params.id);
      return found ? HttpResponse.json(found) : errorResponse('NOT_FOUND', 404);
    }),
    http.post(`${API}/checklist-templates`, async ({ request }) => {
      calls.posts.push({ url: request.url, body: await request.json() });
      return HttpResponse.json(template(), { status: 201 });
    }),
    http.put(`${API}/checklist-templates/:id`, async ({ request }) => {
      calls.puts.push({ url: request.url, body: await request.json() });
      return HttpResponse.json(template());
    }),
    http.delete(`${API}/checklist-templates/:id`, ({ request }) => {
      calls.deletes.push(request.url);
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(`${API}/org/chart`, () =>
      HttpResponse.json({
        nodes: [EVA, MIA].map((p) => ({
          ...p,
          jobTitle: null,
          managerId: null,
          departmentId: null,
        })),
      }),
    ),
  );
  return calls;
}

const main = () => within(screen.getByRole('main'));

describe('checklists page', () => {
  it('shows an employee only their to-dos, and ticks one', async () => {
    const calls = serve({
      mine: [mine(), mine({ id: uuid(110), title: 'Badge photo', mine: false })],
    });
    await renderApp('/checklists');
    expect(main().getByRole('heading', { level: 1, name: 'Checklists' })).toBeInTheDocument();
    // one section only: no tab list
    expect(main().queryByRole('button', { name: 'People' })).not.toBeInTheDocument();
    const list = await main().findByRole('list', { name: 'My to-dos' });
    const row = within(list).getByText('Order a laptop').closest('li')!;
    expect(row).toHaveTextContent('Onboarding of Eva Martin');
    expect(row).toHaveTextContent('1 day late');
    // the title opens the checklist
    expect(within(row).getByRole('link', { name: 'Order a laptop' })).toHaveAttribute(
      'href',
      `/checklists/${uuid(50)}`,
    );
    expect(within(list).getByText('Badge photo').closest('li')).toHaveTextContent('for HR');
    await userEvent
      .setup()
      .click(within(row).getByRole('checkbox', { name: 'Mark “Order a laptop” as done' }));
    await waitFor(() => expect(calls.ticks).toHaveLength(1));
    expect(calls.ticks[0]!.url).toContain(`/checklists/${uuid(50)}/items/${uuid(109)}/done`);
    expect(calls.ticks[0]!.body).toEqual({ done: true });
  });

  it('says how far away each due date is, in words', async () => {
    const due = (n: number, days: number) =>
      mine({ id: uuid(120 + n), title: `Due ${n}`, dueDate: addDays(today, days) });
    serve({ mine: [due(1, -3), due(2, 0), due(3, 1), due(4, 3), due(5, 40)] });
    await renderApp('/checklists');
    const list = await main().findByRole('list', { name: 'My to-dos' });
    const rows = within(list).getAllByRole('listitem');
    const words = ['3 days late', 'Due today', 'Due tomorrow', 'Due in 3 days', 'Due in 40 days'];
    expect(rows).toHaveLength(words.length);
    words.forEach((text, i) => expect(rows[i]).toHaveTextContent(text));
  });

  it('says so when nothing waits', async () => {
    serve();
    await renderApp('/checklists');
    expect(await main().findByText('Nothing is waiting for you.')).toBeInTheDocument();
  });

  it('lists checklists of people for a manager and filters them', async () => {
    server.use(...signedInHandlers(userWithRole('manager')));
    const calls = serve({ list: [summary()] });
    await renderApp('/checklists?tab=people');
    const list = await main().findByRole('list', { name: 'People' });
    const card = within(list).getByRole('link', { name: 'Eva Martin' }).closest('li')!;
    expect(card).toHaveTextContent('1 of 4 done');
    expect(card).toHaveTextContent('2 overdue');
    expect(
      within(card).getByRole('progressbar', { name: 'Progress of the checklist for Eva Martin' }),
    ).toHaveValue(25);
    expect(within(list).getByRole('link', { name: 'Eva Martin' })).toHaveAttribute(
      'href',
      `/checklists/${uuid(50)}`,
    );
    const user = userEvent.setup();
    await user.selectOptions(main().getByLabelText('Kind'), 'offboarding');
    await waitFor(() => expect(calls.lists.at(-1)?.searchParams.get('kind')).toBe('offboarding'));
    // managers see no Templates section
    expect(main().queryByRole('button', { name: 'Templates' })).not.toBeInTheDocument();
  });

  it('starts a checklist in a dialog after validation, which stays open while it sends', async () => {
    server.use(...signedInHandlers(userWithRole('manager')));
    const calls = serve({ list: [] });
    const saving = holdRequest();
    server.use(
      http.post(`${API}/checklists`, async ({ request }) => {
        calls.posts.push({ url: request.url, body: await request.json() });
        await saving.held;
        return HttpResponse.json(detail(), { status: 201 });
      }),
    );
    await renderApp('/checklists?tab=people');
    const user = userEvent.setup();
    const opener = await main().findByRole('button', { name: 'Start a checklist' });
    await user.click(opener);
    const dialog = within(screen.getByRole('dialog', { name: 'Start a checklist' }));
    expect(dialog.getByLabelText('Person')).toHaveFocus();
    await user.click(dialog.getByRole('button', { name: 'Start' }));
    expect(await dialog.findAllByText('This field is required.')).toHaveLength(2);
    expect(calls.posts).toEqual([]);

    await user.selectOptions(dialog.getByLabelText('Person'), EVA.id);
    await user.selectOptions(await dialog.findByLabelText('Template'), uuid(70));
    await user.click(dialog.getByRole('button', { name: 'Start' }));
    await expectDialogLocked(user, 'Cancel');
    saving.release();
    expect(await screen.findByText('Checklist started for Eva Martin.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(opener).toHaveFocus();
    expect(calls.posts.map((p) => p.body)).toEqual([{ employeeId: EVA.id, templateId: uuid(70) }]);
  });

  it('forgets a start that was cancelled', async () => {
    server.use(...signedInHandlers(userWithRole('manager')));
    const calls = serve({ list: [] });
    await renderApp('/checklists?tab=people');
    const user = userEvent.setup();
    await user.click(await main().findByRole('button', { name: 'Start a checklist' }));
    const dialog = () => within(screen.getByRole('dialog', { name: 'Start a checklist' }));
    await user.selectOptions(dialog().getByLabelText('Person'), EVA.id);
    await user.click(dialog().getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(main().getByRole('button', { name: 'Start a checklist' }));
    expect(dialog().getByLabelText('Person')).toHaveValue('');
    expect(calls.posts).toEqual([]);
  });

  it('says in the dialog when there is no template to start from', async () => {
    server.use(...signedInHandlers(userWithRole('manager')));
    serve({ list: [], templates: [] });
    await renderApp('/checklists?tab=people');
    const user = userEvent.setup();
    await user.click(await main().findByRole('button', { name: 'Start a checklist' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Start a checklist' }));
    expect(await dialog.findByText(/There are no templates yet/)).toBeInTheDocument();
    expect(dialog.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument();
  });

  it('offers no start without the permission to manage checklists', async () => {
    server.use(...signedInHandlers(userWithPermissions({ 'checklist.view': 'reports' })));
    serve({ list: [summary()] });
    await renderApp('/checklists?tab=people');
    await main().findByRole('list', { name: 'People' });
    expect(main().queryByRole('button', { name: 'Start a checklist' })).not.toBeInTheDocument();
  });

  it('says which rule a start broke', async () => {
    server.use(...signedInHandlers(userWithRole('hr')));
    serve({ list: [] });
    server.use(
      http.post(`${API}/checklists`, () =>
        errorResponse('CONFLICT', 409, { params: { field: 'open' } }),
      ),
    );
    await renderApp('/checklists?tab=people');
    const user = userEvent.setup();
    await user.click(await main().findByRole('button', { name: 'Start a checklist' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Start a checklist' }));
    await user.selectOptions(dialog.getByLabelText('Person'), EVA.id);
    await user.selectOptions(dialog.getByLabelText('Template'), uuid(70));
    await user.click(dialog.getByRole('button', { name: 'Start' }));
    expect(
      await dialog.findByText('This person already has an open checklist of this kind.'),
    ).toBeInTheDocument();
    // the choice is still there to correct
    expect(dialog.getByLabelText('Person')).toHaveValue(EVA.id);
    expect(dialog.getByRole('button', { name: 'Start' })).toBeEnabled();
  });

  it('shows HR the templates with a button for a new one', async () => {
    server.use(...signedInHandlers(userWithRole('hr')));
    serve({
      templates: [
        template(),
        template({
          id: uuid(80),
          name: 'Leaving',
          kind: 'offboarding',
          isDefault: false,
          items: [],
        }),
      ],
    });
    await renderApp('/checklists?tab=templates');
    const list = await main().findByRole('list', { name: 'Templates' });
    const first = within(list).getByRole('link', { name: 'Standard onboarding' }).closest('li')!;
    expect(first).toHaveTextContent('Starts automatically');
    expect(first).toHaveTextContent('1 step');
    expect(within(list).getByRole('link', { name: 'Leaving' }).closest('li')).toHaveTextContent(
      '0 steps',
    );
    expect(main().getByRole('button', { name: 'New template' })).toBeInTheDocument();
  });

  it('says on a template card how many steps there are and how long it runs, not which', async () => {
    server.use(...signedInHandlers(userWithRole('hr')));
    const step = (n: number, title: string, offsetDays: number) => ({
      id: uuid(200 + n),
      title,
      description: null,
      responsible: 'hr' as const,
      offsetDays,
    });
    serve({
      templates: [
        template({
          items: [
            step(1, 'Probation review', 90),
            step(2, 'Laptop', -5),
            step(3, 'Handbook', 1),
            step(4, 'Welcome', 0),
            step(5, 'Training', 7),
          ],
        }),
        template({ id: uuid(80), name: 'One day', isDefault: false, items: [step(6, 'Talk', 0)] }),
      ],
    });
    await renderApp('/checklists?tab=templates');
    const card = async (name: string) => (await main().findByRole('link', { name })).closest('li')!;
    const long = await card('Standard onboarding');
    expect(long).not.toHaveTextContent('Laptop');
    expect(long).toHaveTextContent('5 steps');
    expect(long).toHaveTextContent('5 days before – 90 days after');
    const short = await card('One day');
    expect(short).not.toHaveTextContent('Starts automatically');
    expect(short).toHaveTextContent('1 stepOn the day');
    expect(short).not.toHaveTextContent('–');
  });
});

describe('paging and access', () => {
  it('pages through more checklists than fit on one page', async () => {
    server.use(...signedInHandlers(userWithRole('hr')));
    const calls = serve({ list: [summary()] });
    server.use(
      http.get(`${API}/checklists`, ({ request }) => {
        calls.lists.push(new URL(request.url));
        return HttpResponse.json({ items: [summary()], total: 30, page: 1, pageSize: 25 });
      }),
    );
    await renderApp('/checklists?tab=people');
    expect(await main().findByText('Page 1 of 2')).toBeInTheDocument();
    await userEvent.setup().click(main().getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(calls.lists.at(-1)?.searchParams.get('page')).toBe('2'));
  });

  it('lets an assignee without checklist permissions open the checklist of their step', async () => {
    server.use(...signedInHandlers(userWithPermissions({})));
    serve({ detail: detail({ canManage: false }) });
    await renderApp(`/checklists/${uuid(50)}`);
    expect(
      await main().findByRole('heading', { level: 1, name: 'Eva Martin' }),
    ).toBeInTheDocument();
  });
});

describe('checklist page', () => {
  it('shows the steps by due date with states, progress and who did them', async () => {
    server.use(...signedInHandlers(userWithRole('manager')));
    serve();
    await renderApp(`/checklists/${uuid(50)}`);
    expect(
      await main().findByRole('heading', { level: 1, name: 'Eva Martin' }),
    ).toBeInTheDocument();
    expect(main().getByText('1 of 3 done')).toBeInTheDocument();
    expect(main().getByRole('progressbar')).toHaveValue(33);
    expect(main().getByText('1 overdue')).toBeInTheDocument();
    const steps = within(main().getByRole('list', { name: 'Steps' })).getAllByRole('listitem');
    expect(steps.map((s) => within(s).getByRole('checkbox').getAttribute('aria-label'))).toEqual([
      'Mark “Sign the contract” as done',
      'Mark “Welcome lunch” as done',
      'Mark “Read the handbook” as not done',
    ]);
    expect(steps[0]).toHaveTextContent('HR group');
    expect(steps[0]).toHaveTextContent('2 days late');
    expect(steps[1]).toHaveTextContent('Due today');
    expect(steps[2]).toHaveTextContent('Done by Eva Martin');
    expect(within(steps[2]!).getByRole('checkbox')).toBeChecked();
  });

  it('ticks and unticks a step', async () => {
    server.use(...signedInHandlers(userWithRole('manager')));
    const calls = serve();
    await renderApp(`/checklists/${uuid(50)}`);
    const user = userEvent.setup();
    await user.click(
      await main().findByRole('checkbox', { name: 'Mark “Read the handbook” as not done' }),
    );
    await waitFor(() => expect(calls.ticks.at(-1)?.body).toEqual({ done: false }));
    await user.click(main().getByRole('checkbox', { name: 'Mark “Welcome lunch” as done' }));
    await waitFor(() => expect(calls.ticks.at(-1)?.body).toEqual({ done: true }));
  });

  it('does not let a person tick a step that is not theirs, nor edit', async () => {
    serve({
      detail: detail({
        canManage: false,
        items: [item(1, { title: 'Welcome lunch', canTick: false })],
      }),
    });
    await renderApp(`/checklists/${uuid(50)}`);
    expect(
      await main().findByRole('checkbox', { name: 'Mark “Welcome lunch” as done' }),
    ).toBeDisabled();
    expect(main().queryByRole('button', { name: 'Add a step' })).not.toBeInTheDocument();
    expect(main().queryByRole('button', { name: 'Cancel checklist' })).not.toBeInTheDocument();
  });

  it('adds a step in a dialog after validation, which stays open while it sends', async () => {
    server.use(...signedInHandlers(userWithRole('manager')));
    const calls = serve();
    const saving = holdRequest();
    server.use(
      http.post(`${API}/checklists/:id/items`, async ({ request }) => {
        calls.posts.push({ url: request.url, body: await request.json() });
        await saving.held;
        return HttpResponse.json(detail(), { status: 201 });
      }),
    );
    await renderApp(`/checklists/${uuid(50)}`);
    const user = userEvent.setup();
    await user.click(await main().findByRole('button', { name: 'Add a step' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Add a step' }));
    expect(dialog.getByLabelText('Title')).toHaveFocus();
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(await dialog.findByText('This field is required.')).toBeInTheDocument();
    expect(calls.posts).toEqual([]);

    await user.type(dialog.getByLabelText('Title'), 'Team intro');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await expectDialogLocked(user, 'Cancel');
    saving.release();
    expect(await screen.findByText('“Team intro” added.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.posts.map((p) => p.body)).toEqual([
      { title: 'Team intro', description: null, responsible: 'hr', dueDate: today },
    ]);
  });

  it('changes a step in a dialog, and shows why a change was refused', async () => {
    server.use(...signedInHandlers(userWithRole('manager')));
    const calls = serve();
    server.use(
      http.patch(
        `${API}/checklists/:id/items/:itemId`,
        () => errorResponse('CONFLICT', 409, { params: { field: 'status' } }),
        { once: true },
      ),
    );
    await renderApp(`/checklists/${uuid(50)}`);
    const user = userEvent.setup();
    await user.click(await main().findByRole('button', { name: 'Edit “Welcome lunch”' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Edit step' }));
    expect(dialog.getByLabelText('Title')).toHaveValue('Welcome lunch');
    await user.selectOptions(dialog.getByLabelText('Assignee'), EVA.id);
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(await dialog.findByText('This checklist was cancelled.')).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('“Welcome lunch” saved.')).toBeInTheDocument();
    expect(calls.patches.at(-1)?.body).toMatchObject({ assigneeEmployeeId: EVA.id });
  });

  it('cancels the checklist only after asking', async () => {
    server.use(...signedInHandlers(userWithRole('manager')));
    const calls = serve();
    await renderApp(`/checklists/${uuid(50)}`);
    const user = userEvent.setup();
    await user.click(await main().findByRole('button', { name: 'Cancel checklist' }));
    const dialog = () => within(screen.getByRole('dialog', { name: 'Cancel this checklist?' }));
    await user.click(dialog().getByRole('button', { name: 'Keep it' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.posts).toEqual([]);
    await user.click(main().getByRole('button', { name: 'Cancel checklist' }));
    await user.click(dialog().getByRole('button', { name: 'Yes, cancel it' }));
    await waitFor(() => expect(calls.posts.some((p) => p.url.endsWith('/cancel'))).toBe(true));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('offers neither adding nor cancelling once it was cancelled', async () => {
    server.use(...signedInHandlers(userWithRole('manager')));
    serve({
      detail: detail({
        status: 'cancelled',
        cancelledAt: '2026-11-03T08:00:00Z',
        canManage: false,
      }),
    });
    await renderApp(`/checklists/${uuid(50)}`);
    expect(await main().findByText(/This checklist was cancelled on/)).toBeInTheDocument();
    expect(main().queryByRole('button', { name: 'Add a step' })).not.toBeInTheDocument();
    expect(main().queryByRole('button', { name: 'Cancel checklist' })).not.toBeInTheDocument();
    expect(main().queryByText('1 overdue')).not.toBeInTheDocument();
  });

  it('says when a checklist is not there', async () => {
    serve();
    await renderApp(`/checklists/${uuid(99)}`);
    expect(
      await main().findByRole('heading', { level: 1, name: 'Checklist not found' }),
    ).toBeInTheDocument();
  });
});

describe('new template', () => {
  /** Opens the dialog on the Templates tab as HR. */
  async function openNew() {
    server.use(...signedInHandlers(userWithRole('hr')));
    const calls = serve();
    await renderApp('/checklists?tab=templates');
    const user = userEvent.setup();
    await user.click(main().getByRole('button', { name: 'New template' }));
    const dialog = within(screen.getByRole('dialog', { name: 'New template' }));
    return { calls, user, dialog };
  }

  it('is made with a name and a tap on the usual steps', async () => {
    const { calls, user, dialog } = await openNew();
    expect(dialog.getByLabelText('Name')).toHaveFocus();
    await user.type(dialog.getByLabelText('Name'), ' Welcome ');
    const laptop = dialog.getByRole('button', { name: 'Prepare laptop' });
    await user.click(laptop);
    await user.click(dialog.getByRole('button', { name: 'Welcome meeting' }));
    await user.click(dialog.getByRole('button', { name: 'Read the handbook' }));
    expect(laptop).toHaveAttribute('aria-pressed', 'true');
    // a second tap takes the step out again
    await user.click(dialog.getByRole('button', { name: 'Read the handbook' }));
    const steps = within(dialog.getByRole('list', { name: 'Steps' }));
    expect(steps.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Prepare laptopHR · 5 days before',
      'Welcome meetingTheir manager · On the day',
    ]);
    await user.click(dialog.getByRole('switch', { name: 'Start automatically' }));
    await user.click(dialog.getByRole('button', { name: 'Create template' }));
    expect(await screen.findByText('“Welcome” created.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.posts.map((p) => p.body)).toEqual([
      {
        name: 'Welcome',
        kind: 'onboarding',
        isDefault: true,
        items: [
          { title: 'Prepare laptop', description: null, responsible: 'hr', offsetDays: -5 },
          { title: 'Welcome meeting', description: null, responsible: 'manager', offsetDays: 0 },
        ],
      },
    ]);
  });

  it('offers the usual steps of the kind and keeps what was added', async () => {
    const { user, dialog } = await openNew();
    await user.click(dialog.getByRole('button', { name: 'Prepare laptop' }));
    await user.click(dialog.getByRole('radio', { name: 'Offboarding' }));
    expect(dialog.queryByRole('button', { name: 'Welcome meeting' })).not.toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Exit interview' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(dialog.getByRole('list', { name: 'Steps' })).toHaveTextContent('Prepare laptop');
    expect(dialog.getByText(/Days count from the person’s leaving date\./)).toBeInTheDocument();
  });

  it('writes own steps one after the other with Enter, with days before or after', async () => {
    const { calls, user, dialog } = await openNew();
    await user.type(dialog.getByLabelText('Name'), 'Welcome');
    await user.click(dialog.getByRole('button', { name: 'Add a step' }));
    expect(dialog.getByLabelText('Title')).toHaveFocus();
    // nothing written yet: Enter does not pile up empty steps
    await user.keyboard('{Enter}');
    expect(dialog.getAllByRole('listitem')).toHaveLength(1);

    await user.keyboard('Order a chair');
    await user.selectOptions(dialog.getByLabelText('When'), 'Days before');
    await user.clear(dialog.getByLabelText('Number of days'));
    await user.type(dialog.getByLabelText('Number of days'), '1x2{Enter}');
    // the next step is open and has the focus; the first one is a line again
    expect(dialog.getAllByRole('listitem')[0]).toHaveTextContent(
      'Order a chairHR · 12 days before',
    );
    expect(dialog.getByLabelText('Title')).toHaveFocus();
    await user.keyboard('Team lunch');
    await user.selectOptions(dialog.getByLabelText('Who does it'), 'Their manager');
    await user.selectOptions(dialog.getByLabelText('When'), 'Days after');
    await user.click(dialog.getByLabelText('Title'));
    await user.keyboard('{Enter}');
    // the empty step at the end does not count
    expect(dialog.getAllByRole('listitem')).toHaveLength(3);
    expect(calls.posts).toEqual([]);
    await user.click(dialog.getByRole('button', { name: 'Create template' }));
    await waitFor(() =>
      expect(calls.posts.at(-1)?.body).toMatchObject({
        items: [
          { title: 'Order a chair', responsible: 'hr', offsetDays: -12 },
          { title: 'Team lunch', responsible: 'manager', offsetDays: 1 },
        ],
      }),
    );
  });

  it('refuses a template without a name or steps, and a day out of range', async () => {
    const { calls, user, dialog } = await openNew();
    await user.keyboard('{Enter}');
    expect(await dialog.findByText('This field is required.')).toBeInTheDocument();
    expect(dialog.getByText('Add at least one step.')).toBeInTheDocument();

    await user.type(dialog.getByLabelText('Name'), 'Welcome');
    await user.click(dialog.getByRole('button', { name: 'Prepare laptop' }));
    await waitFor(() =>
      expect(dialog.queryByText('Add at least one step.')).not.toBeInTheDocument(),
    );
    await user.click(dialog.getByRole('button', { name: /^Prepare laptopHR/ }));
    await user.clear(dialog.getByLabelText('Number of days'));
    await user.type(dialog.getByLabelText('Number of days'), '61');
    // closed again, a wrong step opens by itself
    await user.click(dialog.getByRole('button', { name: /^Prepare laptopHR/ }));
    await user.click(dialog.getByRole('button', { name: 'Create template' }));
    expect(
      await dialog.findByText('Use whole days: at most 60 before and 180 after.'),
    ).toBeInTheDocument();
    expect(dialog.getByLabelText('Number of days')).toBeInvalid();
    expect(calls.posts).toEqual([]);
  });

  it('removes a step and gives the focus to "Add a step"', async () => {
    const { user, dialog } = await openNew();
    await user.click(dialog.getByRole('button', { name: 'Prepare laptop' }));
    await user.click(dialog.getByRole('button', { name: 'Remove “Prepare laptop”' }));
    expect(dialog.queryByRole('list', { name: 'Steps' })).not.toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Add a step' })).toHaveFocus();
    expect(dialog.getByRole('button', { name: 'Prepare laptop' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('stays open while it sends and shows why it was refused', async () => {
    const { user, dialog } = await openNew();
    const saving = holdRequest();
    server.use(
      http.post(`${API}/checklist-templates`, async () => {
        await saving.held;
        return errorResponse('CONFLICT', 409, { params: { field: 'limit' } });
      }),
    );
    await user.type(dialog.getByLabelText('Name'), 'Welcome');
    await user.click(dialog.getByRole('button', { name: 'Prepare laptop' }));
    await user.click(dialog.getByRole('button', { name: 'Create template' }));
    await expectDialogLocked(user, 'Cancel');
    saving.release();
    expect(await dialog.findByText('That is the maximum.')).toBeInTheDocument();
    expect(dialog.getByLabelText('Name')).toHaveValue('Welcome');
    expect(dialog.getByRole('button', { name: 'Create template' })).toBeEnabled();
  });

  it('leads from the old address to the Templates tab', async () => {
    server.use(...signedInHandlers(userWithRole('hr')));
    serve();
    await renderApp('/checklists/templates/new');
    expect(await main().findByRole('list', { name: 'Templates' })).toBeInTheDocument();
  });
});

describe('template editor', () => {
  it('changes, moves and removes steps of an existing template', async () => {
    server.use(...signedInHandlers(userWithRole('hr')));
    const [laptop] = template().items;
    const calls = serve({
      templates: [
        template({
          items: [
            laptop!,
            { ...laptop!, id: uuid(72), title: 'Lunch', offsetDays: 0 },
            { ...laptop!, id: uuid(73), title: 'Badge', offsetDays: 4 },
          ],
        }),
      ],
    });
    await renderApp(`/checklists/templates/${uuid(70)}`);
    const user = userEvent.setup();
    expect(await main().findByLabelText('Name')).toHaveValue('Standard onboarding');
    // the usual steps are for new templates only
    expect(main().queryByRole('group', { name: 'Usual steps' })).not.toBeInTheDocument();
    expect(main().getByRole('button', { name: 'Move “Laptop” up' })).toBeDisabled();
    await user.click(main().getByRole('button', { name: 'Move “Lunch” up' }));
    await user.click(main().getByRole('button', { name: 'Remove “Badge”' }));
    await user.click(main().getByRole('button', { name: /^LaptopHR/ }));
    expect(main().getByLabelText('When')).toHaveDisplayValue('Days before');
    expect(main().getByLabelText('Number of days')).toHaveValue('3');
    await user.selectOptions(main().getByLabelText('When'), 'On the day');
    expect(main().queryByLabelText('Number of days')).not.toBeInTheDocument();
    await user.type(main().getByLabelText('Details (optional)'), 'With a dock');
    await user.click(main().getByRole('button', { name: 'Save template' }));
    await waitFor(() =>
      expect(calls.puts.at(-1)?.body).toEqual({
        name: 'Standard onboarding',
        kind: 'onboarding',
        isDefault: true,
        items: [
          { title: 'Lunch', description: null, responsible: 'hr', offsetDays: 0 },
          { title: 'Laptop', description: 'With a dock', responsible: 'hr', offsetDays: 0 },
        ],
      }),
    );
    expect(await main().findByRole('list', { name: 'Templates' })).toBeInTheDocument();
  });

  it('goes on to the next step with Enter; an empty one at the end does not stop saving', async () => {
    server.use(...signedInHandlers(userWithRole('hr')));
    const [laptop] = template().items;
    const calls = serve({
      templates: [
        template({ items: [laptop!, { ...laptop!, id: uuid(72), title: 'Lunch', offsetDays: 0 }] }),
      ],
    });
    await renderApp(`/checklists/templates/${uuid(70)}`);
    const user = userEvent.setup();
    await user.click(await main().findByRole('button', { name: /^LaptopHR/ }));
    await user.type(main().getByLabelText('Title'), ' and dock{Enter}');
    // the next step opens, nothing is added in the middle of a correction
    expect(main().getAllByRole('listitem')).toHaveLength(2);
    expect(main().getByLabelText('Title')).toHaveValue('Lunch');
    expect(main().getByLabelText('Title')).toHaveFocus();
    // after the last one there is room for another, which may stay empty
    await user.keyboard('{Enter}');
    expect(main().getAllByRole('listitem')).toHaveLength(3);
    await user.click(main().getByRole('button', { name: 'Save template' }));
    await waitFor(() =>
      expect(calls.puts.at(-1)?.body).toMatchObject({
        items: [{ title: 'Laptop and dock' }, { title: 'Lunch' }],
      }),
    );
  });

  it('does not drop a step whose title was cleared', async () => {
    server.use(...signedInHandlers(userWithRole('hr')));
    const calls = serve();
    await renderApp(`/checklists/templates/${uuid(70)}`);
    const user = userEvent.setup();
    await user.click(await main().findByRole('button', { name: /^LaptopHR/ }));
    await user.clear(main().getByLabelText('Title'));
    await user.click(main().getByRole('button', { name: 'Save template' }));
    expect(await main().findByText('This field is required.')).toBeInTheDocument();
    expect(calls.puts).toEqual([]);
  });

  it('deletes a template after asking', async () => {
    server.use(...signedInHandlers(userWithRole('hr')));
    const calls = serve();
    await renderApp(`/checklists/templates/${uuid(70)}`);
    const user = userEvent.setup();
    await user.click(await main().findByRole('button', { name: 'Delete template' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Delete this template?' }));
    expect(calls.deletes).toEqual([]);
    await user.click(dialog.getByRole('button', { name: 'Yes, delete' }));
    await waitFor(() => expect(calls.deletes).toHaveLength(1));
  });

  it('says when a template is not there', async () => {
    server.use(...signedInHandlers(userWithRole('hr')));
    serve();
    await renderApp(`/checklists/templates/${uuid(99)}`);
    expect(await main().findByRole('heading', { name: 'Template not found' })).toBeInTheDocument();
  });

  it('is not open to people without the permission', async () => {
    server.use(...signedInHandlers(userWithRole('manager')));
    serve();
    await renderApp(`/checklists/templates/${uuid(70)}`);
    expect(main().getByRole('heading', { level: 1, name: 'No access' })).toBeInTheDocument();
  });
});

describe('translations', () => {
  it.each([
    ['de', 'Checklisten', 'Nichts wartet auf Sie.'],
    ['bg', 'Чеклисти', 'Нищо не ви чака.'],
  ] as const)('is translated (%s)', async (language, title, empty) => {
    await initTestI18n(language);
    serve();
    await renderApp('/checklists');
    expect(main().getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    expect(await main().findByText(empty)).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/checklists:|mine\.|tabs\./);
  });
});
