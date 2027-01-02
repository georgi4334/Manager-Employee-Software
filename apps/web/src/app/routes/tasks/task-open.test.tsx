import { MAX_COMMENT_MENTIONS, MAX_COMMENT_TEXT, mentionToken, type Task } from '@intime/contracts';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { taskKeys } from '@/api/tasks/keys';
import { API, errorResponse, server, signedInHandlers, userWithRole } from '@/testing/server';
import {
  comment,
  DAN,
  MIA,
  moved,
  P1,
  PETRA,
  serveTalk,
  task,
  uuid,
} from '@/testing/task-fixtures';
import { expectDialogLocked, holdRequest, renderApp } from '@/testing/utils';

const empty = { items: [], total: 0, page: 1, pageSize: 25 };
/** The page with these tasks on it. */
const serveList = (items: Task[] = []) =>
  server.use(
    http.get(`${API}/tasks`, () =>
      HttpResponse.json({ items, total: items.length, page: 1, pageSize: 50 }),
    ),
    http.get(`${API}/projects`, () => HttpResponse.json(empty)),
  );
const login = task(12, { title: 'Fix the login page', canEdit: false });
const address = (opened = login) => `/tasks?task=${opened.id}`;
const dialog = () => screen.getByRole('dialog');
const box = () => within(dialog()).getByLabelText<HTMLTextAreaElement>('Write a comment');
const send = () => within(dialog()).getByRole('button', { name: 'Send' });
const entries = () =>
  within(within(dialog()).getByRole('list', { name: /^Comments/ }))
    .getAllByRole('listitem')
    .map((li) => li.textContent);

describe('opening a task', () => {
  it('opens from its card, shows what it is about, and closes back to the list as it was', async () => {
    const opened = task(12, {
      title: 'Fix the login page',
      canEdit: false,
      canMove: false,
      priority: 'high',
      dueDate: '2099-01-15',
      description: 'Steps: https://docs.acme.eu/login.',
    });
    serveList([opened]);
    serveTalk(opened);
    const { router } = await renderApp('/tasks?view=board');
    const user = userEvent.setup();
    await user.click(screen.getByRole('link', { name: 'Fix the login page' }));
    expect(await screen.findByRole('dialog', { name: 'Fix the login page' })).toHaveTextContent(
      /WEB-12 · Website.*To do.*High priority.*Dan Dev.*Due/,
    );
    expect(router.state.location.search).toBe(`?view=board&task=${opened.id}`);
    const link = within(dialog()).getByRole('link', { name: /docs\.acme\.eu/ });
    expect(link).toHaveAttribute('href', 'https://docs.acme.eu/login');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
    // somebody who may not change it gets no buttons for that
    expect(within(dialog()).queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(within(dialog()).queryByRole('combobox')).not.toBeInTheDocument();

    await user.click(within(dialog()).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(router.state.location.search).toBe('?view=board');
  });

  it('opens from its address, and the back button of the browser closes it', async () => {
    serveList();
    serveTalk(login);
    const { router } = await renderApp('/', { entries: ['/tasks', address()] });
    expect(await screen.findByRole('dialog', { name: 'Fix the login page' })).toBeInTheDocument();
    await act(() => router.navigate(-1));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('closes to the list when it was opened by a link from outside', async () => {
    serveList();
    serveTalk(login);
    const { router } = await renderApp(`${address()}&project=${P1}`);
    await userEvent.setup().keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(router.state.location.pathname + router.state.location.search).toBe(
      `/tasks?project=${P1}`,
    );
  });

  it('says so when the task is gone or not theirs to see', async () => {
    serveList();
    server.use(http.get(`${API}/tasks/:id`, () => errorResponse('NOT_FOUND', 404)));
    await renderApp(address());
    expect(dialog()).toHaveTextContent(
      'This task no longer exists, or you are not allowed to see it.',
    );
    expect(within(dialog()).queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('says so when the address holds no task id', async () => {
    serveList();
    server.use(http.get(`${API}/tasks/:id`, () => errorResponse('VALIDATION_FAILED', 400)));
    await renderApp('/tasks?task=x/../y');
    expect(dialog()).toHaveTextContent('This task no longer exists');
  });

  it('shows the error when the comments cannot be loaded, and tries again', async () => {
    serveList();
    serveTalk(login, { pages: [[comment(1, 'Hello')]] });
    server.use(
      http.get(`${API}/tasks/${login.id}/activity`, () => errorResponse('INTERNAL', 500), {
        once: true,
      }),
    );
    await renderApp(address());
    expect(within(dialog()).getByRole('alert')).toBeInTheDocument();
    await userEvent.setup().click(within(dialog()).getByRole('button', { name: 'Try again' }));
    expect(await within(dialog()).findByText('Hello')).toBeInTheDocument();
  });

  it('moves the task and shows the error of a refused move', async () => {
    serveList();
    serveTalk(login);
    server.use(http.patch(`${API}/tasks/${login.id}`, () => errorResponse('FORBIDDEN', 403)));
    await renderApp(address());
    const user = userEvent.setup();
    await user.selectOptions(within(dialog()).getByRole('combobox'), 'In review');
    expect(await within(dialog()).findByRole('alert')).toBeInTheDocument();
  });

  it('is changed and deleted in the same dialog', async () => {
    const mine = { ...login, canEdit: true };
    serveList([mine]);
    serveTalk(mine);
    const calls: string[] = [];
    server.use(
      http.get(`${API}/projects/${P1}`, () => errorResponse('NOT_FOUND', 404)),
      http.delete(`${API}/tasks/${mine.id}`, () => {
        calls.push('deleted');
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { router } = await renderApp(address());
    const user = userEvent.setup();
    await user.click(within(dialog()).getByRole('button', { name: 'Edit' }));
    expect(screen.getByRole('dialog', { name: 'Edit task' })).toBeInTheDocument();
    await user.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Delete' }));
    expect(screen.getByRole('dialog', { name: 'Delete this task?' })).toHaveTextContent(
      'together with its comments',
    );
    await user.click(within(dialog()).getByRole('button', { name: 'Yes, delete it' }));
    expect(await screen.findByText('WEB-12 deleted.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls).toEqual(['deleted']);
    expect(router.state.location.search).toBe('');
  });

  it('shows the number of comments on the cards, and nothing without any', async () => {
    serveList([task(1, { commentCount: 1 }), task(2, { commentCount: 12 }), task(3)]);
    await renderApp('/tasks');
    expect(screen.getByText('1 comment')).toBeInTheDocument();
    expect(screen.getByText('12 comments')).toBeInTheDocument();
    expect(screen.queryByText('0 comments')).not.toBeInTheDocument();
  });
});

describe('reading the talk', () => {
  it('shows comments and moves in between, the oldest first, with names and links', async () => {
    serveList();
    const calls = serveTalk(login, {
      pages: [
        [
          comment(3, 'Safari, see http://acme.eu/a', {
            author: DAN,
            editedAt: '2026-11-02T10:00:00Z',
          }),
          moved(2),
          comment(1, `Which browser? ${mentionToken(DAN.id)}`, { mentions: [DAN] }),
        ],
      ],
    });
    await renderApp(address());
    expect(within(dialog()).getByRole('heading', { name: 'Comments (2)' })).toBeInTheDocument();
    const [first, second, third] = entries();
    expect(first).toMatch(/Mia Manager.*Which browser\? @Dan Dev/);
    expect(first).not.toContain('edited');
    expect(second).toMatch(/Dan Dev moved it to “In progress”/);
    expect(third).toMatch(/Dan Dev.*edited.*Safari, see http:\/\/acme\.eu\/a/);
    expect(within(dialog()).getByRole('link', { name: /acme\.eu\/a/ })).toBeInTheDocument();
    // nobody writes yet, so nobody asked who can be mentioned
    expect(calls.people).toBe(0);
  });

  it('never turns a dangerous address or markup into more than text', async () => {
    serveList();
    serveTalk(login, {
      pages: [[comment(1, 'javascript:alert(1) <img src=x onerror=alert(1)>')]],
    });
    await renderApp(address());
    expect(entries()[0]).toContain('javascript:alert(1) <img src=x onerror=alert(1)>');
    expect(within(dialog()).queryByRole('link', { name: /alert/ })).not.toBeInTheDocument();
    expect(dialog().querySelector('img')).toBeNull();
  });

  it('a move and a mention of somebody who was erased carry no name', async () => {
    serveList();
    serveTalk(login, {
      pages: [[moved(2, { author: null }), comment(1, `Ask ${mentionToken(uuid(99))}`)]],
    });
    await renderApp(address());
    expect(entries()).toEqual([
      expect.stringContaining('Ask @—'),
      expect.stringContaining('Moved to “In progress”'),
    ]);
  });

  it('loads earlier entries above the others', async () => {
    serveList();
    const calls = serveTalk(login, { pages: [[comment(2, 'Newer')], [comment(1, 'Older')]] });
    await renderApp(address());
    const user = userEvent.setup();
    await user.click(within(dialog()).getByRole('button', { name: 'Show earlier' }));
    await waitFor(() => expect(entries()).toHaveLength(2));
    expect(entries()).toEqual([expect.stringContaining('Older'), expect.stringContaining('Newer')]);
    expect(calls.before).toEqual([null, '1']);
    expect(
      within(dialog()).queryByRole('button', { name: 'Show earlier' }),
    ).not.toBeInTheDocument();
  });

  it('goes to the newest comment once, not again while somebody reads', async () => {
    const jumps = vi.spyOn(Element.prototype, 'scrollIntoView');
    const toEnd = () =>
      jumps.mock.calls.filter(([to]) => (to as { block?: string })?.block === 'end');
    const mine = { ...login, canEdit: true };
    serveList();
    serveTalk(mine, { pages: [[comment(1, 'Hello')]] });
    const { client } = await renderApp(`${address()}#comments`);
    await waitFor(() => expect(toEnd()).toHaveLength(1));

    // a look for news that fails changes nothing that is there
    const activity = `${API}/tasks/${login.id}/activity`;
    server.use(
      http.get(activity, () => errorResponse('INTERNAL_ERROR', 500), { once: true }),
      http.get(`${API}/projects/${P1}`, () => errorResponse('NOT_FOUND', 404)),
    );
    await act(() => client.refetchQueries({ queryKey: taskKeys.activity(login.id) }));
    expect(within(dialog()).queryByRole('alert')).not.toBeInTheDocument();
    expect(entries()).toHaveLength(1);
    await act(() => client.refetchQueries({ queryKey: taskKeys.activity(login.id) }));

    const user = userEvent.setup();
    await user.click(within(dialog()).getByRole('button', { name: 'Edit' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    await within(dialog()).findByText('Hello');
    expect(toEnd()).toHaveLength(1);
    jumps.mockRestore();
  });

  it('lets a person without an employee record read only', async () => {
    serveList();
    serveTalk(login, { pages: [[comment(1, 'Hello')]], canComment: false });
    await renderApp(address());
    expect(dialog()).toHaveTextContent('Only people with an employee record can write comments.');
    expect(within(dialog()).queryByRole('textbox')).not.toBeInTheDocument();
  });
});

describe('writing a comment', () => {
  it('sends with the button, shows it at the end and empties the box', async () => {
    serveList();
    const calls = serveTalk(login, { pages: [[comment(1, 'Which browser?')]] });
    await renderApp(address());
    const user = userEvent.setup();
    expect(send()).toBeDisabled();
    await user.type(box(), '   ');
    expect(send()).toBeDisabled();
    await user.clear(box());
    await user.type(box(), 'Safari{Enter}on an iPhone');
    await user.click(send());
    await waitFor(() => expect(entries()).toHaveLength(2));
    expect(calls.post).toEqual([{ text: 'Safari\non an iPhone' }]);
    expect(entries()[1]).toContain('on an iPhone');
    await waitFor(() => expect(box()).toHaveValue(''));
    expect(within(dialog()).getByRole('heading', { name: 'Comments (2)' })).toBeInTheDocument();
  });

  it('sends with Ctrl and Enter', async () => {
    serveList();
    const calls = serveTalk(login);
    await renderApp(address());
    await userEvent.setup().type(box(), 'Done{Control>}{Enter}{/Control}');
    await waitFor(() => expect(calls.post).toEqual([{ text: 'Done' }]));
  });

  it('is sent once, and the dialog cannot be closed meanwhile', async () => {
    serveList();
    serveTalk(login);
    const request = holdRequest();
    let sent = 0;
    server.use(
      http.post(`${API}/tasks/${login.id}/comments`, async () => {
        sent += 1;
        await request.held;
        return HttpResponse.json(comment(9, 'Hi'), { status: 201 });
      }),
    );
    await renderApp(address());
    const user = userEvent.setup();
    await user.type(box(), 'Hi');
    await user.click(send());
    await expectDialogLocked(user);
    fireEvent.submit(box().form!);
    request.release();
    await waitFor(() => expect(box()).toHaveValue(''));
    expect(sent).toBe(1);
  });

  it('a comment that was sent is not in the box again after going back at once', async () => {
    serveList([login]);
    serveTalk(login);
    const request = holdRequest();
    server.use(
      http.post(`${API}/tasks/${login.id}/comments`, async () => {
        await request.held;
        return HttpResponse.json(comment(9, 'Hi'), { status: 201 });
      }),
    );
    const { router } = await renderApp('/tasks');
    const user = userEvent.setup();
    const open = () => user.click(screen.getByRole('link', { name: 'Fix the login page' }));
    await open();
    await user.type(await screen.findByLabelText('Write a comment'), 'Hi');
    await user.click(send());
    await act(() => router.navigate(-1)); // the back button of the phone
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // opened again while it is still on its way: it cannot be sent twice
    await open();
    expect(await screen.findByLabelText('Write a comment')).toHaveValue('Hi');
    expect(within(dialog()).getByRole('button', { name: 'Sending…' })).toBeDisabled();
    request.release();
    await waitFor(() => expect(box()).toHaveValue(''));
  });

  it('keeps the text and says why when it is refused', async () => {
    serveList();
    serveTalk(login);
    server.use(
      http.post(`${API}/tasks/${login.id}/comments`, () =>
        errorResponse('VALIDATION_FAILED', 400, {
          details: [{ path: 'text', code: 'unknown_employee', message: 'x' }],
        }),
      ),
    );
    await renderApp(address());
    const user = userEvent.setup();
    await user.type(box(), 'Hi Petra');
    await user.click(send());
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
      'Somebody you mentioned is no longer on this task.',
    );
    expect(box()).toHaveValue('Hi Petra');
    expect(box()).toHaveAccessibleDescription(/no longer on this task/);
  });

  it('refuses a text that is too long before it is sent, and accepts the longest one', async () => {
    serveList();
    const calls = serveTalk(login);
    await renderApp(address());
    const user = userEvent.setup();
    fireEvent.change(box(), { target: { value: 'x'.repeat(MAX_COMMENT_TEXT + 1) } });
    await user.click(send());
    expect(within(dialog()).getByRole('alert')).toHaveTextContent('At most 2000 characters.');
    expect(calls.post).toEqual([]);
    fireEvent.change(box(), { target: { value: 'x'.repeat(MAX_COMMENT_TEXT) } });
    expect(within(dialog()).queryByRole('alert')).not.toBeInTheDocument();
    await user.click(send());
    await waitFor(() => expect(calls.post).toHaveLength(1));
  });

  it('keeps a text that was not sent while the page is open, for each task its own', async () => {
    const other = task(13, { title: 'Other task' });
    serveList([login, other]);
    serveTalk(login);
    serveTalk(other);
    await renderApp('/tasks');
    const user = userEvent.setup();
    await user.click(screen.getByRole('link', { name: 'Fix the login page' }));
    await user.type(await screen.findByLabelText('Write a comment'), 'Half a thou');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(screen.getByRole('link', { name: 'Other task' }));
    expect(await screen.findByLabelText('Write a comment')).toHaveValue('');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(screen.getByRole('link', { name: 'Fix the login page' }));
    expect(await screen.findByLabelText('Write a comment')).toHaveValue('Half a thou');
  });
});

describe('mentioning somebody', () => {
  const people = [MIA, PETRA, DAN];
  const list = () => within(dialog()).findByRole('listbox', { name: 'People you can mention' });
  const names = (within_: HTMLElement) =>
    within(within_)
      .getAllByRole('option')
      .map((option) => option.textContent);

  it('offers people after an @, and the arrow keys and Enter choose one', async () => {
    serveList();
    const calls = serveTalk(login, { people });
    await renderApp(address());
    const user = userEvent.setup();
    await user.type(box(), 'Ask @');
    expect(names(await list())).toEqual([
      expect.stringContaining('Mia Manager'),
      expect.stringContaining('Petra Lead'),
      expect.stringContaining('Dan Dev'),
    ]);
    expect(within(dialog()).getByRole('status')).toHaveTextContent(/^3 people\./);
    await user.keyboard('{ArrowDown}');
    const chosen = within(await list()).getByRole('option', { selected: true });
    expect(chosen).toHaveTextContent('Petra Lead');
    expect(box()).toHaveAttribute('aria-activedescendant', chosen.id);
    await user.keyboard('{Enter}please');
    expect(box()).toHaveValue('Ask @Petra Lead please');
    expect(box()).toHaveFocus();
    expect(within(dialog()).queryByRole('listbox')).not.toBeInTheDocument();
    await user.click(send());
    // the person is stored, not the name
    await waitFor(() =>
      expect(calls.post).toEqual([{ text: `Ask ${mentionToken(PETRA.id)} please` }]),
    );
    await waitFor(() => expect(entries()[0]).toContain('Ask @Petra Lead please'));
  });

  it('knows a typed name in small letters, and Enter after a whole name keeps that person', async () => {
    const other = { id: uuid(61), firstName: 'Mia', lastName: 'Managerson' };
    serveList();
    const calls = serveTalk(login, { people: [other, ...people] });
    await renderApp(address());
    const user = userEvent.setup();
    await user.type(box(), '@petra lead, ask @mia manager');
    expect(names(await list())).toEqual([
      expect.stringMatching(/Mia Manager$/),
      expect.stringContaining('Mia Managerson'),
    ]);
    await user.keyboard('{Enter}today');
    expect(box()).toHaveValue('@petra lead, ask @Mia Manager today');
    await user.click(send());
    await waitFor(() =>
      expect(calls.post).toEqual([
        { text: `${mentionToken(PETRA.id)}, ask ${mentionToken(MIA.id)} today` },
      ]),
    );
  });

  it('never loses a mention because the names are not there yet', async () => {
    serveList();
    const calls = serveTalk(login, { people });
    const second = holdRequest();
    let asked = 0;
    server.use(
      http.get(`${API}/tasks/${login.id}/people`, async () => {
        asked += 1;
        if (asked === 1) return errorResponse('INTERNAL_ERROR', 500);
        await second.held;
        return HttpResponse.json({ items: people });
      }),
    );
    await renderApp(address());
    const user = userEvent.setup();
    await user.type(box(), 'Hi @Petra Lead');
    await user.click(send());
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
      'The names are not loaded yet, so nobody would be told. Please try again in a moment.',
    );
    expect(calls.post).toEqual([]);
    // sending asked for them again; once they are there the warning goes
    second.release();
    await waitFor(() => expect(within(dialog()).queryByRole('alert')).not.toBeInTheDocument());
    await user.click(send());
    await waitFor(() => expect(calls.post).toEqual([{ text: `Hi ${mentionToken(PETRA.id)}` }]));
  });

  it('works with the @ button and a tap, in the middle of a text', async () => {
    serveList();
    serveTalk(login, { people });
    await renderApp(address());
    const user = userEvent.setup();
    await user.type(box(), 'Hello');
    await user.click(within(dialog()).getByRole('button', { name: 'Mention somebody' }));
    expect(box()).toHaveValue('Hello @');
    await user.keyboard('li'); // nobody
    expect(within(dialog()).queryByRole('listbox')).not.toBeInTheDocument();
    await user.keyboard('{Backspace}{Backspace}lea');
    await user.click(within(await list()).getByRole('option', { name: /Petra Lead/ }));
    expect(box()).toHaveValue('Hello @Petra Lead ');
    expect(box()).toHaveFocus();
  });

  it('says so when there is nobody to mention', async () => {
    serveList();
    serveTalk(login, { people: [] });
    await renderApp(address());
    const user = userEvent.setup();
    await user.click(box());
    await waitFor(() => expect(within(dialog()).getByRole('status')).toBeEmptyDOMElement());
    await user.click(within(dialog()).getByRole('button', { name: 'Mention somebody' }));
    expect(await within(dialog()).findByText('Nobody else is on this task yet.')).toBeVisible();
    await user.keyboard('x');
    expect(within(dialog()).getByRole('status')).toBeEmptyDOMElement();
  });

  it('Escape closes the list and not the dialog', async () => {
    serveList();
    serveTalk(login, { people });
    await renderApp(address());
    const user = userEvent.setup();
    await user.type(box(), '@');
    await list();
    await user.keyboard('{Escape}');
    expect(within(dialog()).queryByRole('listbox')).not.toBeInTheDocument();
    expect(box()).toHaveValue('@');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('refuses more people than allowed', async () => {
    const many = Array.from({ length: MAX_COMMENT_MENTIONS + 1 }, (_, i) => ({
      id: uuid(700 + i),
      firstName: 'Ann',
      lastName: String.fromCharCode(65 + i),
    }));
    serveList();
    const calls = serveTalk(login, { people: many });
    await renderApp(address());
    const user = userEvent.setup();
    await user.type(box(), '@');
    await list();
    const text = many.map(({ lastName }) => `@Ann ${lastName}`).join(' ');
    fireEvent.change(box(), { target: { value: text } });
    await user.click(send());
    expect(within(dialog()).getByRole('alert')).toHaveTextContent('At most 10 people');
    expect(calls.post).toEqual([]);
  });
});

describe('changing and deleting a comment', () => {
  const own = comment(1, `Ask ${mentionToken(PETRA.id)}`, {
    author: DAN,
    mentions: [PETRA],
    canEdit: true,
    canDelete: true,
  });

  it('the author changes it, with the names as they are read', async () => {
    serveList();
    const calls = serveTalk(login, { pages: [[own]], people: [MIA, PETRA] });
    await renderApp(address());
    const user = userEvent.setup();
    await user.click(within(dialog()).getByRole('button', { name: 'Edit your comment' }));
    const field = within(dialog()).getByLabelText<HTMLTextAreaElement>('Edit your comment');
    expect(field).toHaveValue('Ask @Petra Lead');
    expect(field).toHaveFocus();
    await user.type(field, ' again');
    await user.click(within(dialog()).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(entries()[0]).toContain('Ask @Petra Lead again'));
    expect(entries()[0]).toContain('edited');
    expect(calls.patch).toEqual([[own.id, { text: `Ask ${mentionToken(PETRA.id)} again` }]]);
  });

  it('sends nothing when nothing changed or the change is cancelled', async () => {
    serveList();
    const calls = serveTalk(login, { pages: [[own]], people: [PETRA] });
    await renderApp(address());
    const user = userEvent.setup();
    await user.click(within(dialog()).getByRole('button', { name: 'Edit your comment' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Save' }));
    await user.click(await within(dialog()).findByRole('button', { name: 'Edit your comment' }));
    await user.type(within(dialog()).getByLabelText('Edit your comment'), ' x');
    await user.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    expect(entries()[0]).toContain('Ask @Petra Lead');
    expect(entries()[0]).not.toContain(' x');
    expect(calls.patch).toEqual([]);
  });

  it('asks before it is deleted', async () => {
    serveList();
    const calls = serveTalk(login, { pages: [[own]] });
    await renderApp(address());
    const user = userEvent.setup();
    const bin = { name: 'Delete the comment by Dan Dev' };
    await user.click(within(dialog()).getByRole('button', bin));
    const question = within(dialog()).getByRole('group', { name: 'Delete this comment?' });
    await user.click(within(question).getByRole('button', { name: 'Cancel' }));
    expect(calls.del).toEqual([]);
    await user.click(within(dialog()).getByRole('button', bin));
    await user.click(within(dialog()).getByRole('button', { name: 'Yes, delete it' }));
    expect(await within(dialog()).findByText('No comments yet.')).toBeInTheDocument();
    expect(calls.del).toEqual([own.id]);
  });

  it('the project lead can delete a comment of somebody else, never change it', async () => {
    serveList();
    serveTalk(login, { pages: [[comment(1, 'Hello', { canDelete: true }), comment(0, 'Hi')]] });
    await renderApp(address());
    expect(within(dialog()).getAllByRole('button', { name: /^Delete the comment/ })).toHaveLength(
      1,
    );
    expect(
      within(dialog()).queryByRole('button', { name: 'Edit your comment' }),
    ).not.toBeInTheDocument();
  });

  it('says why a comment could not be deleted', async () => {
    serveList();
    serveTalk(login, { pages: [[own]] });
    server.use(
      http.delete(`${API}/tasks/${login.id}/comments/:id`, () => errorResponse('NOT_FOUND', 404)),
    );
    await renderApp(address());
    const user = userEvent.setup();
    await user.click(within(dialog()).getByRole('button', { name: /^Delete the comment/ }));
    await user.click(within(dialog()).getByRole('button', { name: 'Yes, delete it' }));
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent('no longer exists');
  });
});

it('an administrator without an employee record opens tasks too', async () => {
  server.use(...signedInHandlers(userWithRole('admin')));
  serveList([login]);
  serveTalk(login, { canComment: false });
  await renderApp(address());
  expect(screen.getByRole('dialog', { name: 'Fix the login page' })).toBeInTheDocument();
});
