import {
  NOTIFICATION_TYPES,
  NOTIFICATION_TYPE_KEYS,
  type NotificationItem,
  type NotificationList,
} from '@intime/contracts';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { UNREAD_POLL_MS } from '@/features/notifications/api/get-unread-count';
import { notificationKeys } from '@/features/notifications/api/keys';
import { SAMPLES } from '@/features/notifications/utils/samples';
import { initTestI18n } from '@/testing/i18n';
import {
  API,
  errorResponse,
  server,
  signedInHandlers,
  userWithPermissions,
  userWithRole,
} from '@/testing/server';
import { comment, serveTalk, task } from '@/testing/task-fixtures';
import { openAccountMenu, renderApp } from '@/testing/utils';

const uuid = (n: number) => `0192f5a0-0000-7000-8000-${String(n).padStart(12, '0')}`;

const item = (n: number, overrides: Partial<NotificationItem> = {}): NotificationItem => ({
  id: uuid(n),
  type: 'account.roles_changed',
  params: { roleNames: ['HR', 'Manager'] },
  link: '/notifications',
  readAt: null,
  createdAt: '2026-10-21T09:30:00.000Z',
  ...overrides,
});

const list = (
  items: NotificationItem[],
  extra: Partial<NotificationList> = {},
): NotificationList => ({
  items,
  unreadCount: items.filter((i) => i.readAt === null).length,
  nextCursor: null,
  ...extra,
});

function serve(
  pages: (before: string | null, unreadOnly: boolean) => NotificationList,
  unread = 0,
) {
  const requests: { path: string; before: string | null }[] = [];
  server.use(
    http.get(`${API}/notifications/unread-count`, () => HttpResponse.json({ unreadCount: unread })),
    http.get(`${API}/notifications`, ({ request }) => {
      const query = new URL(request.url).searchParams;
      const before = query.get('before');
      requests.push({ path: 'list', before });
      return HttpResponse.json(pages(before, query.get('unreadOnly') === 'true'));
    }),
    http.post(`${API}/notifications/:id/read`, ({ params }) => {
      requests.push({ path: `read:${String(params.id)}`, before: null });
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${API}/notifications/:id/unread`, ({ params }) => {
      requests.push({ path: `unread:${String(params.id)}`, before: null });
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${API}/notifications/read-all`, () => {
      requests.push({ path: 'read-all', before: null });
      return HttpResponse.json({ updated: 1 });
    }),
  );
  return requests;
}

/** A server that remembers what is read, so the list and the count answer to every switch. */
function serveInbox(items: NotificationItem[]) {
  const state = { items, requests: [] as string[], gate: Promise.resolve() };
  const set = (id: unknown, readAt: string | null) => {
    state.items = state.items.map((i) => (i.id === id ? { ...i, readAt } : i));
    return new HttpResponse(null, { status: 204 });
  };
  const unread = () => state.items.filter((i) => i.readAt === null);
  server.use(
    http.get(`${API}/notifications/unread-count`, () =>
      HttpResponse.json({ unreadCount: unread().length }),
    ),
    http.get(`${API}/notifications`, ({ request }) => {
      const only = new URL(request.url).searchParams.get('unreadOnly') === 'true';
      state.requests.push(only ? 'list:unread' : 'list:all');
      return HttpResponse.json(
        list(only ? unread() : state.items, { unreadCount: unread().length }),
      );
    }),
    http.post(`${API}/notifications/:id/read`, async ({ params }) => {
      state.requests.push(`read:${String(params.id)}`);
      await state.gate;
      return set(params.id, '2026-10-21T10:00:00.000Z');
    }),
    http.post(`${API}/notifications/:id/unread`, async ({ params }) => {
      state.requests.push(`unread:${String(params.id)}`);
      await state.gate;
      return set(params.id, null);
    }),
  );
  return state;
}

/** Holds the answers to switches back until released, as a slow connection would. */
function holdNext(inbox: ReturnType<typeof serveInbox>) {
  let release = () => {};
  inbox.gate = new Promise<void>((resolve) => (release = resolve));
  return { release: () => release() };
}

describe('notification bell', () => {
  it('shows no badge when nothing is unread, and is a closed drop-down button', async () => {
    await renderApp('/');
    const bell = screen.getByRole('button', { name: 'Notifications, 0 unread' });
    expect(bell).toHaveAttribute('aria-expanded', 'false');
    expect(within(bell).queryByText(/\d/)).not.toBeInTheDocument();
  });

  it.each([
    [3, '3'],
    [99, '99'],
    [100, '99+'],
    [4000, '99+'],
  ])('shows %i unread as "%s"', async (count, text) => {
    server.use(
      http.get(`${API}/notifications/unread-count`, () =>
        HttpResponse.json({ unreadCount: count }),
      ),
    );
    await renderApp('/');
    const bell = await screen.findByRole('button', { name: `Notifications, ${count} unread` });
    expect(within(bell).getByText(text)).toBeInTheDocument();
  });

  it('is quiet when the count cannot be loaded (no badge, no error, no retry storm)', async () => {
    let calls = 0;
    server.use(
      http.get(`${API}/notifications/unread-count`, () => {
        calls += 1;
        return errorResponse('INTERNAL_ERROR', 500);
      }),
    );
    await renderApp('/');
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(screen.getByRole('button', { name: 'Notifications, 0 unread' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(calls).toBe(1);
  });

  it('checks once a minute, never in a hidden tab, and again when the user comes back', async () => {
    const { client } = await renderApp('/');
    const options = client.getQueryCache().find({ queryKey: notificationKeys.unreadCount })
      ?.observers[0]?.options;
    expect(options?.refetchInterval).toBe(UNREAD_POLL_MS);
    expect(UNREAD_POLL_MS).toBe(60_000);
    expect(options?.refetchIntervalInBackground).toBe(false);
    expect(options?.refetchOnWindowFocus).toBe(true);
  });

  it.each([
    ['de', 'Benachrichtigungen, 2 ungelesen'],
    ['bg', 'Известия, 2 непрочетени'],
  ] as const)('is labelled in %s', async (language, label) => {
    await initTestI18n(language);
    server.use(
      http.get(`${API}/notifications/unread-count`, () => HttpResponse.json({ unreadCount: 2 })),
    );
    await renderApp('/');
    expect(await screen.findByRole('button', { name: label })).toBeInTheDocument();
  });

  it('does not exist on the sign-in pages', async () => {
    server.use(
      http.get(`${API}/auth/me`, () => errorResponse('UNAUTHENTICATED', 401)),
      http.post(`${API}/auth/refresh`, () => errorResponse('UNAUTHENTICATED', 401)),
      http.get(`${API}/auth/providers`, () => HttpResponse.json({ google: false })),
    );
    await renderApp('/login');
    expect(screen.queryByRole('button', { name: /Notifications/ })).not.toBeInTheDocument();
  });
});

describe('notification drop-down', () => {
  const openPanel = async (count = 0) => {
    const user = userEvent.setup();
    const bell = await screen.findByRole('button', { name: `Notifications, ${count} unread` });
    await user.click(bell);
    return { user, bell, panel: await screen.findByRole('dialog', { name: 'Notifications' }) };
  };

  it('lists the latest notifications with mark all, settings and the full list', async () => {
    serve(() => list([item(2), item(1, { readAt: '2026-10-21T10:00:00.000Z' })]), 1);
    await renderApp('/');
    const { bell, panel } = await openPanel(1);
    expect(bell).toHaveAttribute('aria-expanded', 'true');
    // the header rises above the phone bottom bar while the panel is open
    const header = screen.getByRole('banner');
    expect(panel).toHaveAttribute('data-bell-panel');
    expect(header).toHaveClass('has-[[data-bell-panel]]:z-40');
    expect(header.matches(':has([data-bell-panel])')).toBe(true);
    const p = within(panel);
    expect(await p.findAllByRole('listitem')).toHaveLength(2);
    expect(p.getByRole('button', { name: 'Unread 1' })).toHaveAttribute('aria-pressed', 'false');
    expect(p.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
    expect(p.getByRole('button', { name: 'Read all' })).toBeEnabled();
    expect(p.getByRole('link', { name: 'Notification settings' })).toHaveAttribute(
      'href',
      '/notifications/settings',
    );
    expect(p.getByRole('link', { name: 'See all notifications' })).toHaveAttribute(
      'href',
      '/notifications',
    );
    expect(p.getAllByRole('button', { name: 'Mark as read' })).toHaveLength(1);
    expect(p.getAllByRole('button', { name: 'Mark as unread' })).toHaveLength(1);
  });

  it('closes with Escape and gives focus back to the bell', async () => {
    serve(() => list([]));
    await renderApp('/');
    const { user, bell } = await openPanel();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(bell).toHaveFocus();
    expect(bell).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes on a click outside and when a link is followed', async () => {
    serve(() => list([]));
    await renderApp('/');
    const { user, panel } = await openPanel();
    await user.click(screen.getByRole('main'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    const again = await openPanel();
    expect(panel).not.toBeInTheDocument();
    await again.user.click(
      within(again.panel).getByRole('link', { name: 'Notification settings' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows the empty state with "Read all" disabled', async () => {
    serve(() => list([]));
    await renderApp('/');
    const { panel } = await openPanel();
    expect(await within(panel).findByText('You have no notifications yet.')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Read all' })).toBeDisabled();
  });

  it('says when the list cannot be loaded and can retry', async () => {
    server.use(http.get(`${API}/notifications`, () => errorResponse('SERVICE_UNAVAILABLE', 503)));
    await renderApp('/');
    const { panel } = await openPanel();
    expect(await within(panel).findByRole('alert')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('marks one as read without leaving the page and keeps the panel open', async () => {
    const requests = serve(() => list([item(1)]), 1);
    const { router } = await renderApp('/');
    const { user, panel } = await openPanel(1);
    await user.click(await within(panel).findByRole('button', { name: 'Mark as read' }));
    await waitFor(() => expect(requests.map((r) => r.path)).toContain(`read:${uuid(1)}`));
    expect(router.state.location.pathname).toBe('/');
    expect(screen.getByRole('dialog', { name: 'Notifications' })).toBeInTheDocument();
  });

  it('marks all as read from the panel', async () => {
    const requests = serve(() => list([item(1)]), 1);
    await renderApp('/');
    const { user, panel } = await openPanel(1);
    await user.click(within(panel).getByRole('button', { name: 'Read all' }));
    await waitFor(() => expect(requests.map((r) => r.path)).toContain('read-all'));
  });

  it('opening a notification marks it read, follows its link and closes the panel', async () => {
    const requests = serve(() => list([item(1, { link: '/notifications/settings' })]), 1);
    const { router } = await renderApp('/');
    const { user, panel } = await openPanel(1);
    await user.click(await within(panel).findByText('Your roles changed'));
    await waitFor(() => expect(router.state.location.pathname).toBe('/notifications/settings'));
    expect(requests.map((r) => r.path)).toContain(`read:${uuid(1)}`);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('read and unread', () => {
  const READ = '2026-10-21T10:00:00.000Z';

  it('the dot switches both ways, keeps the panel open and never leaves the page', async () => {
    const inbox = serveInbox([item(1)]);
    const { router } = await renderApp('/');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }));
    const panel = within(await screen.findByRole('dialog', { name: 'Notifications' }));
    await user.click(await panel.findByRole('button', { name: 'Mark as read' }));
    await screen.findByRole('button', { name: 'Notifications, 0 unread' });
    expect(panel.getByRole('button', { name: 'Unread' })).toBeInTheDocument();

    await user.click(await panel.findByRole('button', { name: 'Mark as unread' }));
    await screen.findByRole('button', { name: 'Notifications, 1 unread' });
    expect(await panel.findByRole('button', { name: 'Mark as read' })).toBeInTheDocument();
    expect(inbox.requests.filter((r) => !r.startsWith('list'))).toEqual([
      `read:${uuid(1)}`,
      `unread:${uuid(1)}`,
    ]);
    expect(router.state.location.pathname).toBe('/');
  });

  it('what I mark unread myself is not news: no message, no ringing; a real arrival still is', async () => {
    const inbox = serveInbox([item(1, { readAt: READ })]);
    const { client } = await renderApp('/');
    const user = userEvent.setup();
    const bell = await screen.findByRole('button', { name: 'Notifications, 0 unread' });
    await user.click(bell);
    await user.click(await screen.findByRole('button', { name: 'Mark as unread' }));
    await waitFor(() => expect(bell).toHaveAccessibleName('Notifications, 1 unread'));
    expect(screen.queryByText('You have a new notification')).not.toBeInTheDocument();
    expect(bell.querySelector('.motion-bell-ring')).toBeNull();

    inbox.items = [item(2), ...inbox.items];
    await act(() => client.refetchQueries({ queryKey: notificationKeys.unreadCount }));
    expect(await screen.findByText('You have a new notification')).toBeInTheDocument();
    expect(bell.querySelector('.motion-bell-ring')).not.toBeNull();
  });

  it('a refused switch says so, goes back, and the next arrival is still announced', async () => {
    const inbox = serveInbox([item(1, { readAt: READ })]);
    server.use(
      http.post(`${API}/notifications/:id/unread`, () => errorResponse('SERVICE_UNAVAILABLE', 503)),
    );
    const { client } = await renderApp('/');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Notifications, 0 unread' }));
    const panel = within(await screen.findByRole('dialog', { name: 'Notifications' }));
    await user.click(await panel.findByRole('button', { name: 'Mark as unread' }));
    expect(await panel.findByRole('alert')).toHaveTextContent('temporarily unavailable');
    expect(panel.getByRole('button', { name: 'Mark as unread' })).toBeInTheDocument();

    inbox.items = [item(2), ...inbox.items];
    await act(() => client.refetchQueries({ queryKey: notificationKeys.unreadCount }));
    expect(await screen.findByText('You have a new notification')).toBeInTheDocument();
  });

  it('"Unread" asks the server for unread ones only; a row leaves once read and focus moves on', async () => {
    const inbox = serveInbox([
      item(3, { params: { roleNames: ['Third'] } }),
      item(2, { readAt: READ, params: { roleNames: ['Second'] } }),
      item(1, { params: { roleNames: ['First'] } }),
    ]);
    await renderApp('/notifications');
    const main = within(screen.getByRole('main'));
    const user = userEvent.setup();
    expect(await main.findAllByRole('listitem')).toHaveLength(3);
    await user.click(main.getByRole('button', { name: 'Unread 2' }));
    await waitFor(() => expect(main.queryByText('Second')).not.toBeInTheDocument());
    expect(await main.findAllByRole('listitem')).toHaveLength(2);
    expect(inbox.requests).toContain('list:unread');

    const [first] = main.getAllByRole('button', { name: 'Mark as read' });
    await user.click(first as HTMLElement);
    await waitFor(() => expect(main.queryByText('Third')).not.toBeInTheDocument());
    const left = main.getByRole('button', { name: 'Mark as read' });
    await waitFor(() => expect(left).toHaveFocus());

    await user.click(left);
    expect(await main.findByText('You’re all caught up.')).toBeInTheDocument();
    expect(main.getByRole('button', { name: 'Read all' })).toBeDisabled();
    await user.click(main.getByRole('button', { name: 'All' }));
    expect(await main.findAllByRole('listitem')).toHaveLength(3);
  });

  it('several dots in a row all count, shown at once and sent one after the other', async () => {
    const inbox = serveInbox([item(3), item(2), item(1)]);
    const held = holdNext(inbox);
    await renderApp('/notifications');
    const main = within(screen.getByRole('main'));
    const user = userEvent.setup();
    for (const dot of await main.findAllByRole('button', { name: 'Mark as read' }))
      await user.click(dot);
    // the first answer is still on its way: every row already shows its new state
    expect(main.queryByRole('button', { name: 'Mark as read' })).not.toBeInTheDocument();
    expect(inbox.requests.filter((r) => r.startsWith('read'))).toHaveLength(1);
    held.release();
    await waitFor(() =>
      expect(inbox.requests.filter((r) => r.startsWith('read'))).toEqual([
        `read:${uuid(3)}`,
        `read:${uuid(2)}`,
        `read:${uuid(1)}`,
      ]),
    );
    await screen.findByRole('button', { name: 'Notifications, 0 unread' });
    expect(main.queryByRole('button', { name: 'Mark as read' })).not.toBeInTheDocument();
  });

  it('switching one there and back quickly ends as it was', async () => {
    const inbox = serveInbox([item(1)]);
    const held = holdNext(inbox);
    await renderApp('/notifications');
    const main = within(screen.getByRole('main'));
    const user = userEvent.setup();
    await user.click(await main.findByRole('button', { name: 'Mark as read' }));
    await user.click(main.getByRole('button', { name: 'Mark as unread' }));
    expect(main.getByRole('button', { name: 'Mark as read' })).toBeInTheDocument();
    held.release();
    await waitFor(() => expect(inbox.requests).toContain(`unread:${uuid(1)}`));
    await waitFor(() => expect(inbox.items[0]?.readAt).toBeNull());
    expect(await main.findByRole('button', { name: 'Mark as read' })).toBeInTheDocument();
  });

  it('several marked unread in a row are not news either', async () => {
    const inbox = serveInbox([item(2, { readAt: READ }), item(1, { readAt: READ })]);
    const held = holdNext(inbox);
    await renderApp('/');
    const user = userEvent.setup();
    const bell = await screen.findByRole('button', { name: 'Notifications, 0 unread' });
    await user.click(bell);
    const panel = within(await screen.findByRole('dialog', { name: 'Notifications' }));
    for (const dot of await panel.findAllByRole('button', { name: 'Mark as unread' }))
      await user.click(dot);
    held.release();
    await waitFor(() => expect(bell).toHaveAccessibleName('Notifications, 2 unread'));
    expect(screen.queryByText('You have a new notification')).not.toBeInTheDocument();
    expect(bell.querySelector('.motion-bell-ring')).toBeNull();
  });

  it('says so when one of several switches is refused, and keeps the others', async () => {
    const inbox = serveInbox([item(2), item(1)]);
    const held = holdNext(inbox);
    server.use(
      http.post(`${API}/notifications/${uuid(2)}/read`, async () => {
        await inbox.gate;
        return errorResponse('SERVICE_UNAVAILABLE', 503);
      }),
    );
    await renderApp('/notifications');
    const main = within(screen.getByRole('main'));
    const user = userEvent.setup();
    for (const dot of await main.findAllByRole('button', { name: 'Mark as read' }))
      await user.click(dot);
    held.release();
    await waitFor(() => expect(inbox.items[1]?.readAt).not.toBeNull());
    expect(await main.findByRole('alert')).toHaveTextContent('temporarily unavailable');
    expect(await main.findAllByRole('button', { name: 'Mark as read' })).toHaveLength(1);
    expect(main.getAllByRole('button', { name: 'Mark as unread' })).toHaveLength(1);
  });

  it('the failure of one filter does not hide the other', async () => {
    server.use(
      http.get(`${API}/notifications`, ({ request }) =>
        new URL(request.url).searchParams.has('unreadOnly')
          ? errorResponse('INTERNAL_ERROR', 500)
          : HttpResponse.json(list([item(1)])),
      ),
    );
    await renderApp('/notifications');
    const main = within(screen.getByRole('main'));
    const user = userEvent.setup();
    await main.findByText('Your roles changed');
    await user.click(main.getByRole('button', { name: 'Unread 1' }));
    expect(await main.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    await user.click(main.getByRole('button', { name: 'All' }));
    expect(await main.findByText('Your roles changed')).toBeInTheDocument();
  });
});

describe('notifications page', () => {
  it('groups by day and always says when it came, date and time, in the person’s time zone', async () => {
    const now = new Date();
    const zone = 'Pacific/Kiritimati'; // UTC+14: the day differs from the test machine's most of the time
    server.use(...signedInHandlers({ ...userWithRole('employee'), timezone: zone }));
    serve(() =>
      list([
        item(2, { createdAt: now.toISOString() }),
        item(1, { createdAt: '2026-01-05T22:30:00.000Z' }),
      ]),
    );
    await renderApp('/notifications');
    const main = within(screen.getByRole('main'));
    const today = await main.findByRole('list', { name: 'Today' });
    const time = new Intl.DateTimeFormat('en-GB', { timeStyle: 'short', timeZone: zone });
    expect(within(today).getByText(`Today, ${time.format(now)}`)).toBeInTheDocument();
    const earlier = main.getByRole('list', { name: 'Earlier' });
    expect(within(earlier).getByText('6 Jan 2026, 12:30')).toBeInTheDocument();
    expect(main.getByRole('heading', { level: 2, name: 'Today' })).toBeInTheDocument();
  });

  it('opens the item a notification is about, not only the page of its feature', async () => {
    const nothing = { items: [], total: 0, page: 1, pageSize: 25 };
    server.use(
      http.get(`${API}/projects`, () => HttpResponse.json(nothing)),
      http.get(`${API}/tasks`, () => HttpResponse.json(nothing)),
    );
    serve(() =>
      list([
        item(1, {
          type: 'task.assigned',
          params: { projectId: uuid(9), taskKey: 'WEB-12' },
          link: '/tasks',
        }),
      ]),
    );
    const { router } = await renderApp('/notifications');
    await userEvent.setup().click(await screen.findByRole('button', { name: /New task for you/ }));
    await waitFor(() =>
      expect(router.state.location.pathname + router.state.location.search).toBe(
        `/tasks?project=${uuid(9)}&q=WEB-12`,
      ),
    );
  });

  it('opens the task somebody was mentioned on, at its newest comment', async () => {
    const opened = task(12, { title: 'Fix the login page' });
    serveTalk(opened, { pages: [[comment(1, 'Which browser was it?')]] });
    server.use(http.get(`${API}/projects`, () => HttpResponse.json({ items: [], total: 0 })));
    serve(() =>
      list([
        item(1, {
          type: 'task.mentioned',
          params: { projectId: uuid(9), taskId: opened.id, taskKey: 'WEB-12' },
          link: '/tasks',
        }),
      ]),
    );
    const { router } = await renderApp('/notifications');
    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: /You were mentioned.*WEB-12/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Fix the login page' });
    expect(await within(dialog).findByText('Which browser was it?')).toBeInTheDocument();
    expect(router.state.location.search).toBe(`?task=${opened.id}`);
  });

  it('shows an empty state', async () => {
    serve(() => list([]));
    await renderApp('/notifications');
    expect(await screen.findByText('You have no notifications yet.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Read all' })).toBeDisabled();
  });

  it('shows the text of a notification in the user’s language, with its time, and tells unread from read', async () => {
    serve(() =>
      list([
        item(2),
        item(1, { readAt: '2026-10-21T10:00:00.000Z', params: { roleNames: ['HR'] } }),
      ]),
    );
    await renderApp('/notifications');
    const entries = await within(screen.getByRole('main')).findAllByRole('listitem');
    expect(entries).toHaveLength(2);

    const unread = entries[0] as HTMLElement;
    expect(within(unread).getByText('Your roles changed')).toBeInTheDocument();
    expect(within(unread).getByText('HR and Manager')).toBeInTheDocument();
    expect(within(unread).getByText('Unread')).toBeInTheDocument();
    expect(unread.querySelector('time')).toHaveAttribute('datetime', '2026-10-21T09:30:00.000Z');

    const read = entries[1] as HTMLElement;
    expect(within(read).getByText('HR')).toBeInTheDocument();
    expect(within(read).queryByText('Unread')).not.toBeInTheDocument();
  });

  it.each([
    ['de', 'Ihre Rollen wurden geändert', 'HR und Manager', 'Alle gelesen'],
    ['bg', 'Ролите ви са променени', 'HR и Manager', 'Прочети всички'],
  ] as const)('is translated (%s)', async (language, title, text, markAll) => {
    await initTestI18n(language);
    serve(() => list([item(1)]));
    await renderApp('/notifications');
    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: markAll })).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/notifications:|types\.account/);
  });

  it('opening an unread notification marks it read; opening a read one does not call the server', async () => {
    const requests = serve(() => list([item(2), item(1, { readAt: '2026-10-21T10:00:00.000Z' })]));
    await renderApp('/notifications');
    const [unread, read] = await screen.findAllByRole('button', {
      name: /Your roles changed/,
    });
    await userEvent.setup().click(read as HTMLElement);
    expect(requests.some((r) => r.path.startsWith('read:'))).toBe(false);
    await userEvent.setup().click(unread as HTMLElement);
    await waitFor(() => expect(requests.map((r) => r.path)).toContain(`read:${uuid(2)}`));
  });

  it('a row whose place a newer one took makes room for it instead of showing an error', async () => {
    let replaced = false;
    serve(() => list([item(replaced ? 2 : 1)]));
    server.use(
      http.post(`${API}/notifications/:id/read`, () => {
        replaced = true;
        return errorResponse('NOT_FOUND', 404);
      }),
    );
    await renderApp('/notifications');
    const main = within(screen.getByRole('main'));
    const asked = vi.fn();
    server.events.on('request:start', ({ request }) => asked(new URL(request.url).pathname));
    await userEvent.setup().click(await main.findByRole('button', { name: 'Mark as read' }));
    await waitFor(() => expect(asked).toHaveBeenCalledWith('/api/v1/notifications'));
    // the newer one is there, and still unread
    expect(await main.findByRole('button', { name: 'Mark as read' })).toBeEnabled();
    expect(main.queryByRole('alert')).not.toBeInTheDocument();
    server.events.removeAllListeners();
  });

  it('follows the notification’s link inside the app', async () => {
    serve(() => list([item(1, { link: '/notifications/settings' })]));
    const { router } = await renderApp('/notifications');
    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: /Your roles changed/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/notifications/settings'));
  });

  it.each(['https://evil.example/phish', '//evil.example', 'javascript:alert(1)'])(
    'never follows an unsafe link (%s)',
    async (link) => {
      serve(() => list([item(1, { link })]));
      const { router } = await renderApp('/notifications');
      await userEvent
        .setup()
        .click(await screen.findByRole('button', { name: /Your roles changed/ }));
      await waitFor(() => expect(router.state.location.pathname).toBe('/notifications'));
    },
  );

  it('"Read all" calls the server and refreshes the list and the badge', async () => {
    let read = false;
    const requests: string[] = [];
    server.use(
      http.get(`${API}/notifications/unread-count`, () =>
        HttpResponse.json({ unreadCount: read ? 0 : 1 }),
      ),
      http.get(`${API}/notifications`, () =>
        HttpResponse.json(list([item(1, read ? { readAt: '2026-10-21T10:00:00.000Z' } : {})])),
      ),
      http.post(`${API}/notifications/read-all`, () => {
        requests.push('read-all');
        read = true;
        return HttpResponse.json({ updated: 1 });
      }),
    );
    await renderApp('/notifications');
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Read all' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Read all' })).toBeDisabled());
    expect(requests).toEqual(['read-all']);
    expect(
      await screen.findByRole('button', { name: 'Notifications, 0 unread' }),
    ).toBeInTheDocument();
    const row = within(screen.getByRole('main')).getByRole('listitem');
    expect(within(row).queryByText('Unread')).not.toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Mark as unread' })).toBeInTheDocument();
  });

  it('pages through older notifications with a cursor', async () => {
    const requests = serve((before) =>
      before === null
        ? list([item(3), item(2)], { nextCursor: uuid(2), unreadCount: 3 })
        : list([item(1, { params: { roleNames: ['Employee'] } })], {
            nextCursor: null,
            unreadCount: 3,
          }),
    );
    await renderApp('/notifications');
    expect(await within(screen.getByRole('main')).findAllByRole('listitem')).toHaveLength(2);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Show older' }));
    expect(await within(screen.getByRole('main')).findAllByRole('listitem')).toHaveLength(3);
    expect(within(screen.getByRole('main')).getByText('Employee')).toBeInTheDocument();
    expect(requests.filter((r) => r.path === 'list').map((r) => r.before)).toEqual([null, uuid(2)]);
    expect(screen.queryByRole('button', { name: 'Show older' })).not.toBeInTheDocument();
  });

  it('keeps what is loaded when "Show older" fails, and says so', async () => {
    let up = false;
    server.use(
      http.get(`${API}/notifications`, ({ request }) => {
        if (!new URL(request.url).searchParams.has('before'))
          return HttpResponse.json(list([item(3), item(2)], { nextCursor: uuid(2) }));
        return up ? HttpResponse.json(list([item(1)])) : errorResponse('SERVICE_UNAVAILABLE', 503);
      }),
    );
    await renderApp('/notifications');
    const main = within(screen.getByRole('main'));
    const user = userEvent.setup();
    await user.click(await main.findByRole('button', { name: 'Show older' }));
    expect(await main.findByRole('alert')).toHaveTextContent('temporarily unavailable');
    expect(main.getAllByRole('listitem')).toHaveLength(2);
    up = true;
    await user.click(main.getByRole('button', { name: 'Show older' }));
    await waitFor(() => expect(main.getAllByRole('listitem')).toHaveLength(3));
    expect(main.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows a generic text for a notification type this version does not know', async () => {
    serve(() => list([item(1, { type: 'future.thing', params: { anything: 1 } })]));
    await renderApp('/notifications');
    expect(await screen.findByText('New notification')).toBeInTheDocument();
  });

  it('tolerates broken parameters without crashing', async () => {
    serve(() => list([item(1, { params: { roleNames: 'not-a-list' } })]));
    await renderApp('/notifications');
    expect(await screen.findByText('Your roles changed')).toBeInTheDocument();
  });

  it('shows an error with a retry when loading fails', async () => {
    let up = false;
    server.use(
      http.get(`${API}/notifications`, () =>
        up ? HttpResponse.json(list([item(1)])) : errorResponse('INTERNAL_ERROR', 500),
      ),
    );
    await renderApp('/notifications');
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong on our side');
    up = true;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Your roles changed')).toBeInTheDocument();
  });

  it('shows an error when marking as read fails, and keeps the list', async () => {
    server.use(
      http.get(`${API}/notifications`, () => HttpResponse.json(list([item(1)]))),
      http.post(`${API}/notifications/:id/read`, () => errorResponse('SERVICE_UNAVAILABLE', 503)),
    );
    await renderApp('/notifications');
    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: /Your roles changed/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('temporarily unavailable');
    expect(screen.getByText('Your roles changed')).toBeInTheDocument();
  });

  it('links to the settings', async () => {
    serve(() => list([]));
    await renderApp('/notifications');
    expect(await screen.findByRole('link', { name: 'Notification settings' })).toHaveAttribute(
      'href',
      '/notifications/settings',
    );
  });

  it('is cleared from memory when the user signs out (a shared computer must not show it to the next person)', async () => {
    serve(() => list([item(1)]));
    server.use(http.post(`${API}/auth/logout`, () => new HttpResponse(null, { status: 204 })));
    const { client, router } = await renderApp('/notifications');
    await screen.findByText('Your roles changed');
    expect(client.getQueryData(notificationKeys.list('all'))).toBeDefined();
    await userEvent
      .setup()
      .click((await openAccountMenu()).getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(client.getQueryCache().findAll({ queryKey: notificationKeys.all })).toHaveLength(0);
  });
});

const preferences = (inApp: boolean) => [
  {
    type: 'account.roles_changed',
    channels: { in_app: { enabled: inApp, locked: false }, email: { enabled: true, locked: true } },
  },
];

describe('every notification type has a text', () => {
  it('knows a sample for each type of the catalog', () => {
    expect(Object.keys(SAMPLES).sort()).toEqual([...NOTIFICATION_TYPE_KEYS].sort());
  });

  it.each(['en', 'de', 'bg'] as const)('shows real text for each type in %s', async (language) => {
    await initTestI18n(language);
    const types = NOTIFICATION_TYPE_KEYS;
    serve(() =>
      list(
        types.map((type, i) =>
          item(i + 1, { type, params: SAMPLES[type], link: NOTIFICATION_TYPES[type].link }),
        ),
      ),
    );
    await renderApp('/notifications');
    const entries = await within(screen.getByRole('main')).findAllByRole('listitem');
    expect(entries).toHaveLength(types.length);
    const unknown = (await import(`@/i18n/locales/${language}/notifications.json`)).default.unknown;
    for (const entry of entries) {
      expect(entry).not.toHaveTextContent(new RegExp(unknown.title));
      expect(entry).not.toHaveTextContent(/types\.|notifications:|\{\{/);
    }
  });

  it('lists every type in the settings, with a title', async () => {
    server.use(
      http.get(`${API}/notifications/preferences`, () =>
        HttpResponse.json(
          NOTIFICATION_TYPE_KEYS.map((type) => ({
            type,
            channels: {
              in_app: { enabled: true, locked: false },
              email: { enabled: true, locked: false },
            },
          })),
        ),
      ),
    );
    await renderApp('/notifications/settings');
    await screen.findAllByRole('switch');
    expect(screen.getAllByRole('switch')).toHaveLength(NOTIFICATION_TYPE_KEYS.length * 2);
    expect(document.body).not.toHaveTextContent(/New notification|types\./);
  });
});

describe('notification settings page', () => {
  it('shows each notification type with a switch per channel; required channels are on and cannot be changed', async () => {
    server.use(
      http.get(`${API}/notifications/preferences`, () => HttpResponse.json(preferences(true))),
    );
    await renderApp('/notifications/settings');
    expect(await screen.findByText('Changes to your roles')).toBeInTheDocument();
    const inApp = screen.getByRole('switch', { name: 'In the app: Changes to your roles' });
    const email = screen.getByRole('switch', { name: 'By email: Changes to your roles' });
    expect(inApp).toBeChecked();
    expect(inApp).toBeEnabled();
    expect(email).toBeChecked();
    expect(email).toBeDisabled();
    expect(screen.getByText('Required')).toBeInTheDocument();
  });

  it('switching a channel sends exactly that change and shows the new state from the server', async () => {
    let inApp = true;
    const bodies: unknown[] = [];
    server.use(
      http.get(`${API}/notifications/preferences`, () => HttpResponse.json(preferences(inApp))),
      http.put(`${API}/notifications/preferences`, async ({ request }) => {
        const body = (await request.json()) as { enabled: boolean };
        bodies.push(body);
        inApp = body.enabled;
        return HttpResponse.json(preferences(inApp)[0]);
      }),
    );
    await renderApp('/notifications/settings');
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('switch', { name: 'In the app: Changes to your roles' }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('switch', { name: 'In the app: Changes to your roles' }),
      ).not.toBeChecked(),
    );
    expect(bodies).toEqual([{ type: 'account.roles_changed', channel: 'in_app', enabled: false }]);

    await user.click(screen.getByRole('switch', { name: 'In the app: Changes to your roles' }));
    await waitFor(() =>
      expect(
        screen.getByRole('switch', { name: 'In the app: Changes to your roles' }),
      ).toBeChecked(),
    );
    expect(bodies).toHaveLength(2);
  });

  it('never sends a change for a required channel', async () => {
    const bodies: unknown[] = [];
    server.use(
      http.get(`${API}/notifications/preferences`, () => HttpResponse.json(preferences(true))),
      http.put(`${API}/notifications/preferences`, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json(preferences(true)[0]);
      }),
    );
    await renderApp('/notifications/settings');
    await userEvent
      .setup()
      .click(await screen.findByRole('switch', { name: 'By email: Changes to your roles' }));
    expect(bodies).toEqual([]);
  });

  it('shows the error when saving fails and leaves the switch as it was', async () => {
    server.use(
      http.get(`${API}/notifications/preferences`, () => HttpResponse.json(preferences(true))),
      http.put(`${API}/notifications/preferences`, () => errorResponse('SERVICE_UNAVAILABLE', 503)),
    );
    await renderApp('/notifications/settings');
    await userEvent
      .setup()
      .click(await screen.findByRole('switch', { name: 'In the app: Changes to your roles' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('temporarily unavailable');
    expect(screen.getByRole('switch', { name: 'In the app: Changes to your roles' })).toBeChecked();
  });

  it('shows an error with a retry when the settings cannot be loaded', async () => {
    let up = false;
    server.use(
      http.get(`${API}/notifications/preferences`, () =>
        up ? HttpResponse.json(preferences(true)) : errorResponse('INTERNAL_ERROR', 500),
      ),
    );
    await renderApp('/notifications/settings');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    up = true;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Changes to your roles')).toBeInTheDocument();
  });

  it('is translated', async () => {
    await initTestI18n('de');
    server.use(
      http.get(`${API}/notifications/preferences`, () => HttpResponse.json(preferences(true))),
    );
    await renderApp('/notifications/settings');
    expect(await screen.findByText('Änderungen an Ihren Rollen')).toBeInTheDocument();
    expect(
      screen.getByRole('switch', { name: 'In der App: Änderungen an Ihren Rollen' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Erforderlich')).toBeInTheDocument();
  });

  it('is not available to someone without the permission (the inbox still is)', async () => {
    server.use(...signedInHandlers(userWithPermissions({})));
    serve(() => list([]));
    await renderApp('/notifications/settings');
    expect(screen.getByRole('heading', { level: 1, name: 'No access' })).toBeInTheDocument();
  });

  it('every system role can open it', async () => {
    for (const role of ['employee', 'admin'] as const) {
      server.use(...signedInHandlers(userWithRole(role)));
      server.use(
        http.get(`${API}/notifications/preferences`, () => HttpResponse.json(preferences(true))),
      );
      const { unmount } = await renderApp('/notifications/settings');
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Notification settings' }),
      ).toBeInTheDocument();
      unmount();
    }
  });
});
