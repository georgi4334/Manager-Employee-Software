import type { DashboardLayout, GrantedPermissions } from '@intime/contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  API,
  errorResponse,
  server,
  signedInHandlers,
  userWithPermissions,
  userWithRole,
} from '@/tests/server';
import { renderApp } from '@/tests/utils';

function dashboard(layout: Partial<DashboardLayout>, permissions?: GrantedPermissions) {
  const state = {
    layout: { widgets: [], isDefault: false, canEdit: false, ...layout } as DashboardLayout,
    puts: [] as unknown[],
    deletes: 0,
  };
  server.use(
    ...signedInHandlers(permissions ? userWithPermissions(permissions) : userWithRole('admin')),
  );
  server.use(
    http.get(`${API}/dashboard/layout`, () => HttpResponse.json(state.layout)),
    http.put(`${API}/dashboard/layout`, async ({ request }) => {
      const body = (await request.json()) as Pick<DashboardLayout, 'widgets' | 'spans'>;
      state.puts.push(body);
      state.layout = { ...state.layout, ...body, isDefault: false };
      return HttpResponse.json(state.layout);
    }),
    http.delete(`${API}/dashboard/layout`, () => {
      state.deletes++;
      state.layout = { ...state.layout, widgets: ['notifications'], isDefault: true };
      return HttpResponse.json(state.layout);
    }),
    http.get(`${API}/notifications`, () =>
      HttpResponse.json({ items: [], unreadCount: 0, nextCursor: null }),
    ),
    http.get(`${API}/roles`, () =>
      HttpResponse.json([
        {
          id: 'r1',
          key: 'admin',
          name: 'Admin',
          isSystem: true,
          description: null,
          permissionCount: 70,
          userCount: 2,
        },
      ]),
    ),
    http.get(`${API}/org/departments`, () => HttpResponse.json([{ id: 'd1' }, { id: 'd2' }])),
    http.get(`${API}/org/teams`, () => HttpResponse.json([{ id: 't1' }])),
  );
  return state;
}

const widgetList = () => screen.getByRole('list', { name: 'Dashboard' });

describe('dashboard', () => {
  it('lets a card never widen its column: tracks are minmax(0, 1fr) all the way down', async () => {
    // A long goal title once made a card wider than its cell, so it was clipped at the right edge.
    dashboard({ widgets: ['goals'] });
    server.use(
      http.get(`${API}/goals`, () =>
        HttpResponse.json({ items: [], total: 0, page: 1, pageSize: 4, scopeTotals: {} }),
      ),
    );
    await renderApp('/');
    const item = within(await screen.findByRole('list', { name: 'Dashboard' })).getAllByRole(
      'listitem',
    )[0]!;
    expect(item).toHaveClass('min-w-0', 'grid-cols-[minmax(0,1fr)]');
    expect(item.firstElementChild).toHaveClass('min-w-0', 'grid-cols-[minmax(0,1fr)]');
  });

  it('shows only the widgets the person may use, and no editing without the right', async () => {
    dashboard({ widgets: ['roles', 'notifications', 'organization'] }, {});
    await renderApp('/');
    const list = widgetList();
    expect(
      await within(list).findByRole('heading', { name: 'Latest notifications' }),
    ).toBeInTheDocument();
    expect(within(list).queryByRole('heading', { name: 'Roles' })).not.toBeInTheDocument();
    expect(within(list).queryByRole('heading', { name: 'Organization' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Customize' })).not.toBeInTheDocument();
    expect(await screen.findByText('No notifications.')).toBeInTheDocument();
  });

  it('shows data in the widgets', async () => {
    dashboard({ widgets: ['roles', 'organization'], canEdit: true });
    await renderApp('/');
    const list = widgetList();
    expect(await within(list).findByText('2 people')).toBeInTheDocument();
    expect(within(list).getByText('Departments').closest('li')).toHaveTextContent('2');
    expect(within(list).getAllByRole('link', { name: 'View all' })).toHaveLength(2);
  });

  it('a figure card shows the value, a note, its progress and day columns, and links to its page', async () => {
    dashboard({ widgets: ['stat_hours'] }, { 'time.log': 'own' });
    server.use(
      http.get(`${API}/time/week`, () =>
        HttpResponse.json({
          weekStart: '2026-10-26',
          employee: { id: 'e1', firstName: 'Maria', lastName: 'K' },
          status: null,
          timesheetId: null,
          entries: [],
          days: [
            { date: '2026-10-26', minutes: 480 },
            { date: '2026-10-27', minutes: 450 },
            { date: '2026-10-28', minutes: 0 },
          ],
          totalMinutes: 930,
          billableMinutes: 600,
          canSubmit: true,
        }),
      ),
    );
    await renderApp('/');
    const card = await screen.findByRole('link', { name: /My hours this week/ });
    expect(card).toHaveAttribute('href', '/time');
    expect(await within(card).findByText('15:30')).toBeInTheDocument();
    expect(within(card).getByText('65 % billable')).toBeInTheDocument();
    // three weekdays of 8 hours, all in the past
    expect(within(card).getByText('15:30 of 24:00')).toBeInTheDocument();
    expect(within(card).getByText('24:00 expected by now')).toBeInTheDocument();
    expect(card.querySelectorAll('[data-state]')).toHaveLength(3);
    expect(within(card).getByRole('list', { name: 'Hours per day' }).children).toHaveLength(3);
  });

  it('shows placeholder cards while the layout loads, then the widgets', async () => {
    dashboard({ widgets: ['notifications'] });
    let release = () => {};
    server.use(
      http.get(
        `${API}/dashboard/layout`,
        () =>
          new Promise<Response>(
            (resolve) =>
              (release = () =>
                resolve(
                  HttpResponse.json({
                    widgets: ['notifications'],
                    isDefault: false,
                    canEdit: false,
                  }),
                )),
          ),
      ),
    );
    const pending = renderApp('/');
    const status = await within(await screen.findByRole('main')).findByRole('status');
    expect(status).toHaveTextContent('Loading…');
    expect(status.querySelectorAll('.skeleton').length).toBeGreaterThan(8);
    release();
    await pending;
    expect(
      await within(widgetList()).findByRole('heading', { name: 'Latest notifications' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
  });

  it('says so when nothing is on the dashboard', async () => {
    dashboard({ widgets: [] }, {});
    await renderApp('/');
    expect(await screen.findByText('Nothing to show here yet.')).toBeInTheDocument();
  });

  it('shows an error when the layout cannot be loaded', async () => {
    dashboard({}, {});
    server.use(http.get(`${API}/dashboard/layout`, () => errorResponse('INTERNAL', 500)));
    await renderApp('/');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('lets an administrator move, remove and add widgets and save', async () => {
    const state = dashboard({ widgets: ['roles', 'organization', 'notifications'], canEdit: true });
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Customize' }));
    expect(screen.getByRole('button', { name: 'Move Roles up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Latest notifications down' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Move Roles down' }));
    await user.click(screen.getByRole('button', { name: 'Remove Latest notifications' }));
    await user.click(screen.getByRole('button', { name: 'Add People' }));
    await user.click(screen.getByRole('button', { name: 'Save layout' }));
    await waitFor(() =>
      expect(state.puts).toEqual([
        // the stored layout had no widths: every widget keeps its default
        { widgets: ['organization', 'roles', 'employees'], spans: [1, 1, 1] },
      ]),
    );
    expect(screen.queryByRole('button', { name: 'Save layout' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Customize' })).toBeInTheDocument();
  });

  it('cancel keeps the stored layout', async () => {
    const state = dashboard({ widgets: ['roles', 'organization'], canEdit: true });
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Customize' }));
    await user.click(screen.getByRole('button', { name: 'Remove Roles' }));
    expect(within(widgetList()).queryByRole('heading', { name: 'Roles' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await within(widgetList()).findByRole('heading', { name: 'Roles' })).toBeInTheDocument();
    expect(state.puts).toEqual([]);
  });

  it('reset goes back to the default', async () => {
    const state = dashboard({ widgets: ['roles'], canEdit: true });
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Customize' }));
    await user.click(screen.getByRole('button', { name: 'Reset to default' }));
    await waitFor(() => expect(state.deletes).toBe(1));
    expect(
      await within(widgetList()).findByRole('heading', { name: 'Latest notifications' }),
    ).toBeInTheDocument();
    expect(within(widgetList()).queryByRole('heading', { name: 'Roles' })).not.toBeInTheDocument();
  });

  it('while editing, a widget the administrator cannot use is a placeholder, not hidden', async () => {
    dashboard({ widgets: ['roles'], canEdit: true }, { 'admin.tenant.settings': 'all' });
    await renderApp('/');
    expect(within(widgetList()).queryByRole('heading', { name: 'Roles' })).not.toBeInTheDocument();
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Customize' }));
    expect(within(widgetList()).getByRole('heading', { name: 'Roles' })).toBeInTheDocument();
    expect(screen.getByText(/You do not have access to this widget/)).toBeInTheDocument();
  });

  it('when every widget is placed, the add list says so', async () => {
    const { DASHBOARD_WIDGETS } = await import('@intime/contracts');
    dashboard(
      { widgets: [...DASHBOARD_WIDGETS], canEdit: true },
      { 'admin.tenant.settings': 'all' },
    );
    await renderApp('/');
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Customize' }));
    expect(screen.getByText('Every widget is already on the dashboard.')).toBeInTheDocument();
  });

  it('shows the server answer when saving fails', async () => {
    dashboard({ widgets: ['roles'], canEdit: true });
    server.use(http.put(`${API}/dashboard/layout`, () => errorResponse('FORBIDDEN', 403)));
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Customize' }));
    await user.click(screen.getByRole('button', { name: 'Save layout' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save layout' })).toBeInTheDocument();
  });
});

/** A desktop screen: every `min-width` query matches, so the grid has 3 columns. */
function wideScreen() {
  const original = window.matchMedia;
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query.includes('min-width'),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  return () => {
    window.matchMedia = original;
  };
}

describe('dashboard grid (docs/adr/0044-dashboard-grid.md)', () => {
  let restore: (() => void) | undefined;
  afterEach(() => {
    restore?.();
    restore = undefined;
  });
  const button = (name: string) => screen.getByRole('button', { name });

  it('moves widgets in four directions as the grid shows them, and saves the widths', async () => {
    restore = wideScreen();
    // rows at 4 columns: [Roles Organization Notifications(1/2)] [People]
    const state = dashboard({
      widgets: ['roles', 'organization', 'notifications', 'employees'],
      spans: [1, 1, 2, 1],
      canEdit: true,
    });
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Customize' }));

    expect(button('Move Roles left')).toBeDisabled();
    expect(button('Move Roles up')).toBeDisabled();
    expect(button('Move Roles right')).toBeEnabled();
    expect(button('Move Roles down')).toBeEnabled();
    expect(button('Move Latest notifications right')).toBeDisabled();
    expect(button('Move People up')).toBeEnabled();
    for (const way of ['left', 'right', 'down'])
      expect(button(`Move People ${way}`)).toBeDisabled();

    // People goes up into the first column: [People Roles Organization] [Notifications] (a half no longer fits)
    await user.click(button('Move People up'));
    expect(button('Move People up')).toBeDisabled();
    expect(button('Move Latest notifications up')).toBeEnabled();
    // Organization goes left of Roles
    await user.click(button('Move Organization left'));

    const width = within(screen.getByRole('group', { name: 'Width of Latest notifications' }));
    expect(width.getByRole('button', { name: 'Half' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(width.getByRole('button', { name: 'Full width' }));
    expect(width.getByRole('button', { name: 'Full width' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(width.getByRole('button', { name: 'Half' })).toHaveAttribute('aria-pressed', 'false');
    // the preview follows at once
    const notifications = within(widgetList())
      .getByRole('heading', { name: 'Latest notifications' })
      .closest('li')!;
    expect(notifications).toHaveClass('xl:col-span-4');

    await user.click(button('Save layout'));
    await waitFor(() =>
      expect(state.puts).toEqual([
        {
          widgets: ['employees', 'organization', 'roles', 'notifications'],
          spans: [1, 1, 1, 4],
        },
      ]),
    );
  });

  it('a removed widget takes its width along; an added one starts at its default', async () => {
    restore = wideScreen();
    const state = dashboard({
      widgets: ['roles', 'organization'],
      spans: [3, 2],
      canEdit: true,
    });
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Customize' }));
    await user.click(button('Remove Roles'));
    await user.click(button('Add People'));
    await user.click(button('Save layout'));
    await waitFor(() =>
      expect(state.puts).toEqual([{ widgets: ['organization', 'employees'], spans: [2, 1] }]),
    );
  });

  it('shows a widget at its stored width, and its rows in columns when it is wide', async () => {
    restore = wideScreen();
    dashboard({ widgets: ['roles', 'organization'], spans: [2, 1] });
    await renderApp('/');
    const roles = within(widgetList()).getByRole('heading', { name: 'Roles' }).closest('li')!;
    expect(roles).toHaveClass('sm:col-span-2');
    expect(await within(roles).findByText('Admin')).toBeInTheDocument();
    expect(within(roles).getByRole('list')).toHaveClass('grid-cols-2');
    const organization = within(widgetList())
      .getByRole('heading', { name: 'Organization' })
      .closest('li')!;
    expect(organization).not.toHaveClass('sm:col-span-2');
  });

  it('on a phone everything is one column: up and down only, rows stay a single list', async () => {
    const state = dashboard({
      widgets: ['roles', 'organization'],
      spans: [3, 1],
      canEdit: true,
    });
    await renderApp('/');
    const roles = within(widgetList()).getByRole('heading', { name: 'Roles' }).closest('li')!;
    expect(await within(roles).findByText('Admin')).toBeInTheDocument();
    expect(within(roles).getByRole('list')).not.toHaveClass('grid-cols-3');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Customize' }));
    expect(button('Move Organization left')).toBeDisabled();
    expect(button('Move Organization right')).toBeDisabled();
    await user.click(button('Move Organization up'));
    await user.click(button('Save layout'));
    await waitFor(() =>
      expect(state.puts).toEqual([{ widgets: ['organization', 'roles'], spans: [1, 3] }]),
    );
  });

  it('is translated (de, bg)', async () => {
    const { initTestI18n } = await import('@/tests/i18n');
    for (const [language, width, third, left] of [
      ['de', 'Breite von Rollen', 'Ein Viertel', 'Rollen nach links'],
      ['bg', 'Ширина на Роли', 'Една четвърт', 'Роли наляво'],
    ] as const) {
      await initTestI18n(language);
      dashboard({ widgets: ['roles'], canEdit: true });
      const view = await renderApp('/');
      const user = userEvent.setup();
      await user.click(await screen.findByRole('button', { name: /Anpassen|Персонализ/ }));
      const group = within(screen.getByRole('group', { name: width }));
      expect(group.getByRole('button', { name: third })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: left })).toBeDisabled();
      view.unmount();
    }
  });
});
