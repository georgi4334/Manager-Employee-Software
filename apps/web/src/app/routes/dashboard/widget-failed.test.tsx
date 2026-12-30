import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API, server, signedInHandlers, userWithRole } from '@/testing/server';
import { renderApp } from '@/testing/utils';

const broken = vi.hoisted(() => ({ value: true }));
vi.mock('./widgets/skills-card', () => ({
  SkillsCard: () => {
    if (broken.value) throw new Error('secret detail of the failure');
    return <p>Skills work again</p>;
  },
}));

beforeEach(() => {
  broken.value = true;
  // React reports every error a boundary catches; expected here
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  server.use(
    http.get(`${API}/dashboard/layout`, () =>
      HttpResponse.json({
        widgets: ['skills', 'notifications'],
        spans: [1, 1],
        isDefault: false,
        canEdit: false,
      }),
    ),
    http.get(`${API}/notifications`, () =>
      HttpResponse.json({ items: [], unreadCount: 0, nextCursor: null }),
    ),
    ...signedInHandlers(userWithRole('admin')),
  );
});
afterEach(() => vi.restoreAllMocks());

describe('a widget that breaks', () => {
  it('says so in its place, never shows the error, and leaves the others alone', async () => {
    await renderApp('/');
    const failed = await screen.findByRole('alert');
    expect(within(failed).getByRole('heading', { name: 'My skills' })).toBeInTheDocument();
    expect(failed).toHaveTextContent('This widget could not be shown.');
    expect(screen.queryByText(/secret detail/)).not.toBeInTheDocument();
    const main = within(screen.getByRole('main'));
    expect(main.getByRole('heading', { name: 'Latest notifications' })).toBeInTheDocument();
    expect(main.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
  });

  it('comes back with "Try again" once the cause is gone', async () => {
    await renderApp('/');
    const failed = within(await screen.findByRole('alert'));
    broken.value = false;
    await userEvent.setup().click(failed.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Skills work again')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
