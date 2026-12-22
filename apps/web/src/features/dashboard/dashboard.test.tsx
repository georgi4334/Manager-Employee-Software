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
    // let the goals request answer here: a late one would be counted against the next test
    expect(await screen.findByText('No open goals.')).toBeInTheDocument();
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
    await user.click(screen.getByRole('button', { name: 'Move Latest notifications' }));
    expect(screen.getByRole('button', { name: 'Move Latest notifications down' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Move Roles' }));
    expect(screen.getByRole('button', { name: 'Move Roles up' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Move Roles down' }));
    await user.click(screen.getByRole('button', { name: 'Remove Latest notifications' }));
    await user.click(screen.getByRole('button', { name: 'Add widget' }));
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
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Customize' }));
    // no tile at the end of the grid, and the picker says so
    expect(screen.queryByRole('button', { name: /^Add a widget/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add widget' }));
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
  /** An arrow of a widget's move pad; opens the pad first when it is closed. */
  const arrow = async (user: ReturnType<typeof userEvent.setup>, name: string, way: string) => {
    if (!screen.queryByRole('button', { name: `Move ${name} ${way}` }))
      await user.click(button(`Move ${name}`));
    return button(`Move ${name} ${way}`);
  };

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

    expect(await arrow(user, 'Roles', 'left')).toBeDisabled();
    expect(button('Move Roles up')).toBeDisabled();
    expect(button('Move Roles right')).toBeEnabled();
    expect(button('Move Roles down')).toBeEnabled();
    expect(await arrow(user, 'Latest notifications', 'right')).toBeDisabled();
    expect(await arrow(user, 'People', 'up')).toBeEnabled();
    for (const way of ['left', 'right', 'down'])
      expect(button(`Move People ${way}`)).toBeDisabled();

    // People goes up into the first column: [People Roles Organization] [Notifications] (a half no longer fits)
    await user.click(button('Move People up'));
    // the pad stays open, and focus moves to an arrow that still works
    expect(button('Move People up')).toBeDisabled();
    expect(button('Move People right')).toHaveFocus();
    expect(screen.getByText('People: position 1 of 4')).toBeInTheDocument();
    expect(await arrow(user, 'Latest notifications', 'up')).toBeEnabled();
    // Organization goes left of Roles
    await user.click(await arrow(user, 'Organization', 'left'));

    await user.click(button('Width of Latest notifications: Half'));
    const menu = within(screen.getByRole('menu', { name: 'Width of Latest notifications' }));
    expect(menu.getByRole('menuitemradio', { name: 'Half' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(menu.getByRole('menuitemradio', { name: 'Half' })).toHaveFocus();
    await user.click(menu.getByRole('menuitemradio', { name: 'Full width' }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button('Width of Latest notifications: Full width')).toHaveFocus();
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

  it('names each widget on its one-row toolbar; the width menu works from the keyboard', async () => {
    restore = wideScreen();
    dashboard({ widgets: ['roles', 'organization'], spans: [1, 2], canEdit: true });
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Customize' }));
    const toolbar = document.querySelector('[data-toolbar="roles"]')!;
    expect(toolbar).toHaveClass('flex-nowrap');
    expect(toolbar).toHaveTextContent('Roles');
    expect(
      toolbar.querySelector('[data-span="1"]')!.querySelectorAll('[data-filled]'),
    ).toHaveLength(1);

    const trigger = button('Width of Roles: Quarter');
    trigger.focus();
    await user.keyboard('{ArrowDown}');
    const menu = within(screen.getByRole('menu', { name: 'Width of Roles' }));
    expect(menu.getByRole('menuitemradio', { name: 'Quarter' })).toHaveFocus();
    await user.keyboard('{End}');
    expect(menu.getByRole('menuitemradio', { name: 'Full width' })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(menu.getByRole('menuitemradio', { name: 'Quarter' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('arrow keys in an open move pad move the widget', async () => {
    restore = wideScreen();
    const state = dashboard({ widgets: ['roles', 'organization'], spans: [1, 1], canEdit: true });
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Customize' }));
    await user.click(button('Move Organization'));
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByText('Organization: position 1 of 2')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('group', { name: 'Move Organization' })).not.toBeInTheDocument();
    expect(button('Move Organization')).toHaveFocus();
    await user.click(button('Save layout'));
    await waitFor(() =>
      expect(state.puts).toEqual([{ widgets: ['organization', 'roles'], spans: [1, 1] }]),
    );
  });

  it('a removal can be undone: the widget comes back at its place and width', async () => {
    restore = wideScreen();
    const state = dashboard({
      widgets: ['roles', 'organization', 'notifications'],
      spans: [1, 3, 2],
      canEdit: true,
    });
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Customize' }));
    await user.click(button('Remove Organization'));
    const toast = screen.getByRole('status');
    expect(toast).toHaveTextContent('Organization');
    expect(toast).toHaveTextContent('Removed. Nothing is saved until you press Save layout.');
    expect(within(toast).getByRole('button', { name: 'Undo' })).toHaveFocus();
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    expect(screen.queryByText(/Nothing is saved until/)).not.toBeInTheDocument();
    expect(button('Remove Organization')).toHaveFocus();

    // removed again and saved: the toast goes with the edit mode
    await user.click(button('Remove Organization'));
    await user.click(button('Save layout'));
    await waitFor(() =>
      expect(state.puts).toEqual([{ widgets: ['roles', 'notifications'], spans: [1, 2] }]),
    );
    expect(screen.queryByText(/Nothing is saved until/)).not.toBeInTheDocument();
  });

  it('undo puts the widget back into the layout as it is now, keeping later moves', async () => {
    restore = wideScreen();
    const state = dashboard({
      widgets: ['roles', 'organization', 'notifications'],
      spans: [1, 3, 2],
      canEdit: true,
    });
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Customize' }));
    await user.click(button('Remove Organization'));
    // a move after the removal: Notifications goes up next to Roles... then left of it
    await user.click(await arrow(user, 'Latest notifications', 'left'));
    await user.click(within(screen.getByRole('status')).getByRole('button', { name: 'Undo' }));
    await user.click(button('Save layout'));
    await waitFor(() =>
      expect(state.puts).toEqual([
        { widgets: ['notifications', 'organization', 'roles'], spans: [2, 3, 1] },
      ]),
    );
  });

  it('adding the removed widget again ends the undo, so it is never there twice', async () => {
    restore = wideScreen();
    const state = dashboard({ widgets: ['roles', 'organization'], spans: [1, 1], canEdit: true });
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Customize' }));
    await user.click(button('Remove Organization'));
    await user.click(button('Add widget'));
    await user.click(screen.getByRole('button', { name: 'Add Organization' }));
    expect(screen.queryByText(/Nothing is saved until/)).not.toBeInTheDocument();
    await user.click(button('Save layout'));
    await waitFor(() =>
      expect(state.puts).toEqual([{ widgets: ['roles', 'organization'], spans: [1, 1] }]),
    );
  });

  it('adds from a grouped, searchable picker and lands on the new widget', async () => {
    restore = wideScreen();
    const state = dashboard(
      { widgets: ['roles'], spans: [1], canEdit: true },
      { 'admin.tenant.settings': 'all', 'admin.role.view': 'all' },
    );
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Customize' }));
    // the tile at the end of the grid opens the same picker
    await user.click(screen.getByRole('button', { name: /^Add a widget/ }));
    const dialog = within(screen.getByRole('dialog', { name: 'Add a widget' }));
    expect(dialog.getByRole('heading', { name: 'Figures' })).toBeInTheDocument();
    expect(dialog.getByRole('heading', { name: 'Charts' })).toBeInTheDocument();
    expect(dialog.queryByRole('button', { name: 'Add Roles' })).not.toBeInTheDocument();
    // widgets the administrator cannot use still can be placed, and say so
    expect(dialog.getByRole('button', { name: 'Add In today' })).toHaveTextContent(
      'hidden for you',
    );
    await user.type(dialog.getByRole('searchbox', { name: 'Search widgets' }), 'peop');
    const found = dialog.getAllByRole('button', { name: /^Add / });
    expect(found.length).toBeLessThan(5);
    for (const item of found) expect(item).toHaveAccessibleName(/peop/i);
    await user.click(dialog.getByRole('button', { name: 'Add People' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // focus lands on the new widget's toolbar
    expect(button('Width of People: Quarter')).toHaveFocus();
    await user.click(button('Add widget'));
    await user.type(screen.getByRole('searchbox', { name: 'Search widgets' }), 'zzz');
    expect(screen.getByText('No widget matches “zzz”.')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(button('Save layout'));
    await waitFor(() =>
      expect(state.puts).toEqual([{ widgets: ['roles', 'employees'], spans: [1, 1] }]),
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
    await user.click(button('Add widget'));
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
    await user.click(button('Move Organization'));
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
    for (const [language, width, third, pad, left] of [
      ['de', 'Breite von Rollen', 'Ein Viertel', 'Rollen verschieben', 'Rollen nach links'],
      ['bg', 'Ширина на Роли', 'Една четвърт', 'Преместване на Роли', 'Роли наляво'],
    ] as const) {
      await initTestI18n(language);
      dashboard({ widgets: ['roles'], canEdit: true });
      const view = await renderApp('/');
      const user = userEvent.setup();
      await user.click(await screen.findByRole('button', { name: /Anpassen|Персонализ/ }));
      await user.click(screen.getByRole('button', { name: `${width}: ${third}` }));
      const menu = within(screen.getByRole('menu', { name: width }));
      expect(menu.getByRole('menuitemradio', { name: third })).toBeChecked();
      await user.click(screen.getByRole('button', { name: pad }));
      expect(screen.getByRole('button', { name: left })).toBeDisabled();
      view.unmount();
    }
  });
});
