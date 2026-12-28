import type { QueryClient } from '@tanstack/react-query';
import { render, screen, waitFor, within, type RenderResult } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { RouterProvider } from 'react-router';
import { Providers, createQueryClient } from '@/app/providers';
import { createTestRouter } from '@/app/router';

export interface RenderAppOptions {
  client?: QueryClient;
  /** Router entries; the last one is the current page. Use to give a page "history" (state.from). */
  entries?: (string | { pathname: string; state?: unknown })[];
}

/** Renders the whole app at a path and waits until the first requests (who is signed in) are done. */
export async function renderApp(
  path = '/',
  { client = createQueryClient(), entries }: RenderAppOptions = {},
): Promise<RenderResult & { client: QueryClient; router: ReturnType<typeof createTestRouter> }> {
  const router = createTestRouter(entries ?? [path]);
  const result = render(
    <Providers client={client}>
      <RouterProvider router={router} />
    </Providers>,
  );
  await waitFor(() => expect(client.isFetching()).toBe(0));
  return { ...result, client, router };
}

/** Keeps a mocked request unanswered (`await request.held` in its handler) until the test lets it go. */
export function holdRequest() {
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  return { held, release: () => release() };
}

/** While the open dialog is sending, neither its buttons nor Escape close it. */
export async function expectDialogLocked(user: UserEvent, leave?: string) {
  const dialog = screen.getByRole('dialog');
  await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Close' })).toBeDisabled());
  if (leave) expect(within(dialog).getByRole('button', { name: leave })).toBeDisabled();
  await user.keyboard('{Escape}');
  expect(dialog).toBeInTheDocument();
}

/** Opens the profile drawer of the header and returns queries scoped to it. */
export async function openAccountMenu(user = userEvent.setup()) {
  await user.click(screen.getByRole('button', { name: 'Profile and settings' }));
  return within(await screen.findByRole('dialog', { name: /@/ }));
}
