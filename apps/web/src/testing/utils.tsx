import type { QueryClient } from '@tanstack/react-query';
import { render, screen, waitFor, within, type RenderResult } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router';
import { AppProvider } from '@/app/provider';
import { routes } from '@/app/router';
import { createQueryClient } from '@/lib/react-query';

/** The app's routes with every page loaded, so that opening one is instant and no test waits for a script. */
async function loaded({ lazy, children, ...route }: RouteObject): Promise<RouteObject> {
  const page = typeof lazy === 'function' ? await lazy() : {};
  const inside = children && (await Promise.all(children.map(loaded)));
  return { ...route, ...page, children: inside } as RouteObject;
}
const pages = await Promise.all(routes.map(loaded));

export interface RenderAppOptions {
  client?: QueryClient;
  /** Router entries; the last one is the current page. Use to give a page "history" (state.from). */
  entries?: (string | { pathname: string; state?: unknown })[];
}

/** Renders the whole app at a path and waits until the first requests (who is signed in) are done. */
export async function renderApp(
  path = '/',
  { client = createQueryClient(), entries }: RenderAppOptions = {},
): Promise<RenderResult & { client: QueryClient; router: ReturnType<typeof createMemoryRouter> }> {
  const router = createMemoryRouter(pages, { initialEntries: entries ?? [path] });
  const result = render(
    <AppProvider client={client}>
      <RouterProvider router={router} />
    </AppProvider>,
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
