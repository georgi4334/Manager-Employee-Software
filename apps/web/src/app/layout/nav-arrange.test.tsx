import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { NAV_ORDER_STORAGE_KEY, reloadNavOrderState } from '@/shared/stores/nav-order.store';
import { initTestI18n } from '@/tests/i18n';
import { server, signedInHandlers, userWithPermissions, userWithRole } from '@/tests/server';
import { renderApp } from '@/tests/utils';

const menu = () => screen.getByRole('navigation', { name: 'Main navigation' });

/** The headed groups of the desktop menu, top to bottom. */
const groupOrder = () =>
  within(menu())
    .getAllByRole('list')
    .map((list) => list.getAttribute('aria-labelledby'))
    .filter((id): id is string => !!id)
    .map((id) => document.getElementById(id)!.textContent);

describe('arranging the menu groups', () => {
  it('moves groups up and down, keeps the order, and resets it', async () => {
    server.use(...signedInHandlers(userWithRole('admin')));
    await renderApp('/');
    const user = userEvent.setup();
    expect(groupOrder()).toEqual([
      'My workday',
      'Work',
      'People',
      'Growth',
      'Insights',
      'Administration',
    ]);
    expect(within(menu()).queryByRole('button', { name: 'Move People up' })).toBeNull();

    const arrange = within(menu()).getByRole('button', { name: 'Arrange menu' });
    expect(arrange).toHaveAttribute('aria-expanded', 'false');
    await user.click(arrange);
    // the arranging bar takes the focus, the trigger is replaced by move arrows
    expect(within(menu()).getByRole('group', { name: 'Arranging the menu' })).toBeInTheDocument();
    expect(within(menu()).getByRole('button', { name: 'Done' })).toHaveFocus();
    expect(within(menu()).queryByRole('button', { name: 'Arrange menu' })).toBeNull();
    const reset = within(menu()).getByRole('button', { name: 'Reset to default' });
    expect(reset).toHaveAttribute('aria-disabled', 'true');
    // the ends cannot move further; Administration has no move buttons
    expect(within(menu()).getByRole('button', { name: 'Move My workday up' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(within(menu()).getByRole('button', { name: 'Move Insights down' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(within(menu()).queryByRole('button', { name: /Move Administration/ })).toBeNull();

    await user.click(within(menu()).getByRole('button', { name: 'Move People up' }));
    await user.click(within(menu()).getByRole('button', { name: 'Move People up' }));
    expect(groupOrder()).toEqual([
      'People',
      'My workday',
      'Work',
      'Growth',
      'Insights',
      'Administration',
    ]);
    expect(screen.getByText('People is now in position 1 of 5')).toHaveAttribute(
      'aria-live',
      'polite',
    );
    // at the top now: pressing again changes nothing and keeps the focus on the button
    const up = within(menu()).getByRole('button', { name: 'Move People up' });
    expect(up).toHaveAttribute('aria-disabled', 'true');
    expect(up).toHaveFocus();
    await user.click(up);
    expect(groupOrder()[0]).toBe('People');
    expect(JSON.parse(window.localStorage.getItem(NAV_ORDER_STORAGE_KEY)!)).toEqual([
      'people',
      'workday',
      'work',
      'growth',
      'insights',
    ]);

    await user.click(within(menu()).getByRole('button', { name: 'Move Insights up' }));
    expect(groupOrder().slice(3)).toEqual(['Insights', 'Growth', 'Administration']);

    expect(reset).not.toHaveAttribute('aria-disabled');
    await user.click(reset);
    expect(groupOrder()).toEqual([
      'My workday',
      'Work',
      'People',
      'Growth',
      'Insights',
      'Administration',
    ]);
    expect(window.localStorage.getItem(NAV_ORDER_STORAGE_KEY)).toBeNull();
    expect(screen.getByText('The menu is back in its default order')).toBeInTheDocument();

    await user.click(within(menu()).getByRole('button', { name: 'Done' }));
    expect(within(menu()).queryByRole('button', { name: /^Move / })).toBeNull();
    expect(within(menu()).getByRole('button', { name: 'Arrange menu' })).toHaveFocus();
    expect(within(menu()).queryByRole('group', { name: 'Arranging the menu' })).toBeNull();
  });

  it('opens with the stored order and ignores a broken value', async () => {
    server.use(...signedInHandlers(userWithRole('admin')));
    window.localStorage.setItem(NAV_ORDER_STORAGE_KEY, '["insights","growth"]');
    reloadNavOrderState();
    const view = await renderApp('/');
    expect(groupOrder()).toEqual([
      'Insights',
      'Growth',
      'My workday',
      'Work',
      'People',
      'Administration',
    ]);
    view.unmount();

    window.localStorage.setItem(NAV_ORDER_STORAGE_KEY, '{not json');
    reloadNavOrderState();
    await renderApp('/');
    expect(groupOrder()[0]).toBe('My workday');
  });

  it('moves past groups the person cannot see', async () => {
    server.use(
      ...signedInHandlers(
        userWithPermissions({ 'leave.request': 'own', 'goal.view': 'own', 'task.view': 'own' }),
      ),
    );
    await renderApp('/');
    const user = userEvent.setup();
    expect(groupOrder()).toEqual(['My workday', 'Work', 'Growth']);
    await user.click(within(menu()).getByRole('button', { name: 'Arrange menu' }));
    await user.click(within(menu()).getByRole('button', { name: 'Move Growth up' }));
    expect(groupOrder()).toEqual(['My workday', 'Growth', 'Work']);
    expect(screen.getByText('Growth is now in position 2 of 3')).toBeInTheDocument();
    expect(within(menu()).getByRole('button', { name: 'Move Work down' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('is not offered on the icon rail, and collapsing ends arranging', async () => {
    server.use(...signedInHandlers(userWithRole('admin')));
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(within(menu()).getByRole('button', { name: 'Arrange menu' }));
    await user.click(screen.getByRole('button', { name: 'Collapse menu' }));
    expect(within(menu()).queryByRole('button', { name: /Move|Arrange|Reset/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Expand menu' }));
    expect(within(menu()).queryByRole('button', { name: /^Move / })).toBeNull();
  });

  it('ends when the profile drawer collapses the menu, and leaves the focus in the drawer', async () => {
    server.use(...signedInHandlers(userWithRole('admin')));
    await renderApp('/');
    const user = userEvent.setup();
    await user.click(within(menu()).getByRole('button', { name: 'Arrange menu' }));
    await user.click(screen.getByRole('button', { name: 'Profile and settings' }));
    const drawer = within(await screen.findByRole('dialog', { name: /@/ }));
    const compact = drawer.getByRole('switch', { name: /Compact side menu/ });
    await user.click(compact);
    await user.click(compact);
    expect(compact).toHaveAttribute('aria-checked', 'false');
    expect(compact).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
    expect(within(menu()).queryByRole('button', { name: /^Move / })).toBeNull();
  });

  it('is not offered with a single group', async () => {
    server.use(...signedInHandlers(userWithPermissions({ 'leave.request': 'own' })));
    await renderApp('/');
    expect(within(menu()).queryByRole('button', { name: 'Arrange menu' })).toBeNull();
  });

  it.each([
    ['de', 'Menü anordnen', 'Menschen nach oben'],
    ['bg', 'Подреди менюто', 'Премести Хора нагоре'],
  ] as const)('is translated (%s)', async (language, arrange, moveUp) => {
    await initTestI18n(language);
    server.use(...signedInHandlers(userWithRole('admin')));
    await renderApp('/');
    await userEvent.setup().click(screen.getByRole('button', { name: arrange }));
    expect(screen.getByRole('button', { name: moveUp })).toBeInTheDocument();
  });
});

describe('side menu focus', () => {
  it('uses the side menu focus ring (an inner glow instead of the app-wide outline)', async () => {
    await renderApp('/');
    expect(menu().closest('aside')).toHaveClass('sidebar-focus');
  });
});
