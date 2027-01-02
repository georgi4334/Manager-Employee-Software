import type { Employee, ProjectSummary, Task } from '@intime/contracts';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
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
import { serveTalk } from '@/testing/task-fixtures';
import { renderApp } from '@/testing/utils';

const uuid = (n: number) => `0192f5a0-0000-7000-8000-${String(n).padStart(12, '0')}`;
const page = <T,>(items: T[]) => ({ items, total: items.length, page: 1, pageSize: 5 });

const eva = {
  id: uuid(1),
  firstName: 'Eva',
  lastName: 'Martin',
  jobTitle: 'Designer',
  department: { id: uuid(2), name: 'Product' },
} as Employee;
const website: ProjectSummary = {
  id: uuid(3),
  code: 'WEB',
  name: 'Website relaunch',
  client: null,
  status: 'active',
  priority: 'normal',
  isBillable: true,
  budgetHours: null,
  startDate: '2026-10-01',
  endDate: null,
  lead: null,
  health: null,
  canEdit: false,
  canStaff: false,
};
const task: Task = {
  id: uuid(4),
  key: 'WEB-12',
  number: 12,
  project: { id: uuid(3), code: 'WEB', name: 'Website relaunch' },
  milestone: null,
  title: 'Hero image',
  description: null,
  type: 'functional',
  status: 'done',
  priority: 'normal',
  assignee: null,
  estimateHours: null,
  dueDate: null,
  doneOn: '2026-10-30',
  overdue: false,
  canEdit: false,
  canMove: false,
  commentCount: 0,
};

/** Answers the three searches and records what was asked. */
function serveSearch(o: { people?: Employee[]; projects?: ProjectSummary[]; tasks?: Task[] } = {}) {
  const asked: URL[] = [];
  const record = (request: Request) => {
    const url = new URL(request.url);
    if (url.searchParams.get('pageSize') === '5') asked.push(url);
    return url;
  };
  server.use(
    http.get(`${API}/employees`, ({ request }) => {
      record(request);
      return HttpResponse.json(page(o.people ?? []));
    }),
    http.get(`${API}/projects`, ({ request }) => {
      record(request);
      return HttpResponse.json(page(o.projects ?? []));
    }),
    http.get(`${API}/tasks`, ({ request }) => {
      record(request);
      return HttpResponse.json(page(o.tasks ?? []));
    }),
  );
  return asked;
}

const dialog = () => screen.getByRole('dialog', { name: 'Search and go' });
const box = () => within(dialog()).getByRole('combobox');
const searchButton = () => screen.getByRole('button', { name: 'Search people, projects, pages…' });

const scope = (name: string) => within(dialog()).getByRole('radio', { name });

const options = () =>
  within(dialog())
    .getAllByRole('option')
    .map((o) => o.textContent);

describe('command palette', () => {
  it('opens from the header button with actions and pages, and closes with Escape', async () => {
    await renderApp('/');
    const user = userEvent.setup();
    const button = searchButton();
    await user.click(button);
    expect(box()).toHaveFocus();
    expect(within(dialog()).getByRole('group', { name: 'Actions' })).toBeInTheDocument();
    expect(within(dialog()).getByRole('group', { name: 'Pages' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(button).toHaveFocus();
  });

  it('opens and closes with Ctrl+K and ⌘K', async () => {
    await renderApp('/');
    const user = userEvent.setup();
    await user.keyboard('{Control>}k{/Control}');
    expect(dialog()).toBeInTheDocument();
    await user.keyboard('{Control>}k{/Control}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.keyboard('{Meta>}k{/Meta}');
    expect(dialog()).toBeInTheDocument();
  });

  it('opens with Ctrl+K on a Cyrillic keyboard layout (the physical K key)', async () => {
    await renderApp('/');
    fireEvent.keyDown(document, { key: 'л', code: 'KeyK', ctrlKey: true });
    expect(await screen.findByRole('dialog', { name: 'Search and go' })).toBeInTheDocument();
  });

  it('finds a page section and goes there with Enter', async () => {
    server.use(...signedInHandlers(userWithRole('manager')));
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(searchButton());
    await user.type(box(), 'leave appro');
    expect(options()[0]).toMatch(/^Leave › Approvals/);
    // shown as crumbs: the section stands out, the page leads to it
    const first = within(dialog()).getAllByRole('option')[0]!;
    expect(within(first).getByText('Approvals')).toHaveClass('font-semibold');
    expect(within(first).getByText('Leave')).toHaveClass('text-muted-foreground');
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('heading', { level: 1, name: 'Leave' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not repeat a page as its own section', async () => {
    server.use(...signedInHandlers(userWithRole('admin')));
    serveSearch();
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(searchButton());
    await user.type(box(), 'proj');
    const pages = within(dialog()).getByRole('group', { name: 'Pages' });
    expect(within(pages).getByRole('option', { name: /Projects › Clients/ })).toBeInTheDocument();
    expect(
      within(pages).queryByRole('option', { name: /Projects › Projects/ }),
    ).not.toBeInTheDocument();
  });

  it('moves through the options with the arrows and wraps around', async () => {
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(searchButton());
    const all = within(dialog()).getAllByRole('option');
    expect(all[0]).toHaveAttribute('aria-selected', 'true');
    expect(box()).toHaveAttribute('aria-activedescendant', all[0]!.id);
    await user.keyboard('{ArrowDown}');
    expect(all[1]).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(all[all.length - 1]).toHaveAttribute('aria-selected', 'true');
  });

  it('shows only what the user may use', async () => {
    server.use(...signedInHandlers(userWithPermissions({})));
    const asked = serveSearch();
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(searchButton());
    expect(options()).toEqual([
      expect.stringMatching(/^My profile/),
      expect.stringMatching(/^Notification settings/),
      expect.stringMatching(/^Dashboard/),
      expect.stringMatching(/^Waiting for me/),
    ]);
    await user.type(box(), 'eva');
    expect(await within(dialog()).findByText('Nothing found.')).toBeInTheDocument();
    // without the permissions, nobody is asked about people, projects or tasks
    expect(asked).toEqual([]);
  });

  it('searches people, projects and tasks and opens the task itself', async () => {
    server.use(...signedInHandlers(userWithRole('admin')));
    serveTalk(task);
    const asked = serveSearch({ people: [eva], projects: [website], tasks: [task] });
    const { router } = await renderApp('/');
    const user = userEvent.setup();
    await user.click(searchButton());
    await user.type(box(), 'web');
    const tasks = await within(dialog()).findByRole('group', { name: 'Tasks' });
    expect(within(dialog()).getByRole('group', { name: 'People' })).toHaveTextContent(
      'Eva MartinDesigner · Product',
    );
    expect(within(dialog()).getByRole('group', { name: 'Projects' })).toHaveTextContent(
      'Website relaunch',
    );
    expect(tasks).toHaveTextContent('WEB-12 · Website relaunch');
    expect(asked.map((u) => `${u.pathname}?q=${u.searchParams.get('q')}`)).toEqual(
      expect.arrayContaining([
        '/api/v1/employees?q=web',
        '/api/v1/projects?q=web',
        '/api/v1/tasks?q=web',
      ]),
    );
    await user.click(within(tasks).getByRole('option', { name: /Hero image/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Tasks' })).toBeInTheDocument();
    const opened = await screen.findByRole('dialog', { name: 'Hero image' });
    expect(opened).toHaveTextContent('WEB-12 · Website relaunch');
    expect(router.state.location.search).toBe(`?task=${task.id}`);
  });

  it('does not ask the server for one letter', async () => {
    server.use(...signedInHandlers(userWithRole('admin')));
    const asked = serveSearch();
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(searchButton());
    await user.type(box(), 'e');
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(asked).toEqual([]);
  });

  it('says when results could not be loaded and keeps the pages', async () => {
    server.use(...signedInHandlers(userWithRole('admin')));
    serveSearch();
    server.use(http.get(`${API}/employees`, () => errorResponse('INTERNAL_ERROR', 500)));
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(searchButton());
    await user.type(box(), 'employ');
    expect(
      await within(dialog()).findByText('Some results could not be loaded.'),
    ).toBeInTheDocument();
    expect(options()[0]).toMatch(/^Employees/);
  });

  it('says what it searches and shows the shortcut as key caps', async () => {
    await renderApp('/');
    const button = searchButton();
    expect(button).toHaveAttribute('aria-keyshortcuts', 'Control+K Meta+K');
    const caps = [...button.querySelectorAll('kbd')].map((k) => k.textContent);
    expect(caps).toEqual(['Ctrl', 'K']);
  });

  it('gives a tip before typing, and a footer with the keys and the count', async () => {
    serveSearch();
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(searchButton());
    expect(within(dialog()).getByText('Try a name, a project code or “leave”.')).toBeVisible();
    for (const hint of ['to move', 'to open', 'to switch', 'to close']) {
      expect(within(dialog()).getByText(hint)).toBeInTheDocument();
    }
    await user.type(box(), 'dash');
    expect(within(dialog()).queryByText(/Try a name/)).not.toBeInTheDocument();
    // the visible count in the footer and the spoken one, once the search has answered
    expect(await within(dialog()).findAllByText(/^\d+ results?$/)).toHaveLength(2);
  });

  it('marks the typed letters in the results', async () => {
    server.use(...signedInHandlers(userWithRole('admin')));
    serveSearch();
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(searchButton());
    await user.type(box(), 'emplo');
    const first = within(dialog()).getAllByRole('option')[0]!;
    expect(first).toHaveTextContent(/^Employees/);
    expect(within(first).getByText('Emplo').tagName).toBe('MARK');
  });

  it('narrows the search to one kind and asks the server only for that kind', async () => {
    server.use(...signedInHandlers(userWithRole('admin')));
    const asked = serveSearch({ people: [eva], projects: [website], tasks: [task] });
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(searchButton());
    expect(scope('All')).toHaveAttribute('aria-checked', 'true');
    await user.click(scope('People'));
    expect(scope('People')).toHaveAttribute('aria-checked', 'true');
    expect(box()).toHaveFocus();
    await user.type(box(), 'web');
    await within(dialog()).findByRole('group', { name: 'People' });
    expect(within(dialog()).queryByRole('group', { name: 'Pages' })).not.toBeInTheDocument();
    expect(within(dialog()).queryByRole('group', { name: 'Projects' })).not.toBeInTheDocument();
    expect(asked.map((u) => u.pathname)).toEqual(['/api/v1/employees']);
  });

  it('searches pages without asking the server', async () => {
    server.use(...signedInHandlers(userWithRole('admin')));
    const asked = serveSearch({ people: [eva] });
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(searchButton());
    await user.click(scope('Pages'));
    await user.type(box(), 'employ');
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(options()[0]).toMatch(/^Employees/);
    expect(within(dialog()).queryByRole('group', { name: 'People' })).not.toBeInTheDocument();
    expect(asked).toEqual([]);
  });

  it('switches the scope with Tab and Shift+Tab, round the ends', async () => {
    server.use(...signedInHandlers(userWithRole('admin')));
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(searchButton());
    await user.keyboard('{Tab}');
    expect(scope('Pages')).toHaveAttribute('aria-checked', 'true');
    expect(box()).toHaveFocus();
    await user.keyboard('{Shift>}{Tab}{Tab}{/Shift}');
    expect(scope('Tasks')).toHaveAttribute('aria-checked', 'true');
  });

  it('offers only the scopes the user may search', async () => {
    server.use(...signedInHandlers(userWithPermissions({})));
    await renderApp('/');
    await userEvent.setup().click(searchButton());
    expect(
      within(dialog())
        .getAllByRole('radio')
        .map((r) => r.textContent),
    ).toEqual(['All', 'Pages']);
  });

  it.each([
    ['de', 'Personen, Projekte, Seiten suchen …', 'Suchen und springen'],
    ['bg', 'Търсете хора, проекти, страници…', 'Търсене и преход'],
  ] as const)('is translated (%s)', async (language, button, title) => {
    await initTestI18n(language);
    await renderApp('/');
    await userEvent.setup().click(screen.getByRole('button', { name: button }));
    expect(screen.getByRole('dialog', { name: title })).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/palette:|actions\.|groups\./);
  });
});
