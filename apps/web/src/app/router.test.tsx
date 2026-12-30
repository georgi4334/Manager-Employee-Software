import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType } from 'react';
import {
  createMemoryRouter,
  Link,
  matchRoutes,
  Outlet,
  RouterProvider,
  type RouteObject,
} from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PageError, PageLoading, RouteProgress } from '@/app/layout/page-states';
import { NAV_ITEMS } from '@/app/navigation/nav';
import { AppError } from '@/components/errors/app-error';
import { paths } from '@/config/paths';
import { page, preloadOnIntent } from './page-loading';
import { routes } from './router';

const reload = vi.hoisted(() => vi.fn());
// The browser's own reload cannot run here; whether and when it may happen stays real.
vi.mock('@/lib/reload', async (original) => ({
  ...(await original<object>()),
  reloadPage: reload,
  reloadItself: () => {
    sessionStorage.setItem('intime.reloadedAt', String(Date.now()));
    reload();
  },
}));

const Boom = () => {
  throw new Error('secret detail of the failure');
};

/** The frame of the app in small: a menu around the page, which has its own boundary. */
function renderFrame(target: RouteObject, start = '/home') {
  const router = createMemoryRouter(
    [
      {
        ErrorBoundary: AppError,
        children: [
          {
            path: '/',
            Component: () => (
              <>
                <RouteProgress />
                <nav>
                  <Link to="/home">Home</Link>
                  <Link to="/target">Target</Link>
                </nav>
                <main>
                  <Outlet />
                </main>
              </>
            ),
            children: [
              {
                ErrorBoundary: PageError,
                HydrateFallback: PageLoading,
                children: [{ path: 'home', Component: () => <h1>Home page</h1> }, target],
              },
            ],
          },
        ],
      },
    ],
    { initialEntries: [start] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

beforeEach(() => {
  // React reports every error a boundary catches; expected here
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  reload.mockReset();
  sessionStorage.clear();
});

describe('the pages of the app', () => {
  const pageOf = (address: string) => matchRoutes(routes, address)?.at(-1)?.route.path;

  it('has a page for every entry of the menu', () => {
    for (const { path } of NAV_ITEMS) expect(pageOf(path)).toBe(path);
  });

  it('has a page for every address in `paths`', () => {
    const all = Object.values(paths).flatMap((entry) =>
      'path' in entry ? [entry] : Object.values(entry),
    );
    expect(all.length).toBeGreaterThan(30);
    for (const { path, getHref } of all as { path: string; getHref: (id: never) => string }[]) {
      expect(pageOf(path.includes(':id') ? getHref('some-id' as never) : path)).toBe(path);
    }
  });

  it('shows "not found" for anything else', () => {
    expect(pageOf('/no/such/page')).toBe('*');
  });
});

describe('a page that loads its script', () => {
  const Target = () => <h1>Target page</h1>;

  it('keeps the old page and shows a line until the script is there', async () => {
    let arrive: (page: { default: ComponentType }) => void = () => {};
    renderFrame(page({ path: 'target' }, () => new Promise((done) => (arrive = done))));
    await userEvent.setup().click(screen.getByRole('link', { name: 'Target' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Loading…');
    expect(screen.getByRole('heading', { name: 'Home page' })).toBeInTheDocument();
    arrive({ default: Target });
    expect(await screen.findByRole('heading', { name: 'Target page' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
  });

  it('shows placeholders inside the menu when it is the first page', async () => {
    let arrive: (page: { default: ComponentType }) => void = () => {};
    const load = () => new Promise<{ default: ComponentType }>((done) => (arrive = done));
    renderFrame(page({ path: 'target' }, load), '/target');
    expect(screen.getByRole('navigation')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    arrive({ default: Target });
    expect(await screen.findByRole('heading', { name: 'Target page' })).toBeInTheDocument();
  });

  it('reloads by itself once when the script is gone, then says so', async () => {
    const gone = () => Promise.reject(new TypeError('Failed to fetch'));
    const user = userEvent.setup();
    renderFrame(page({ path: 'target' }, gone));
    await user.click(screen.getByRole('link', { name: 'Target' }));
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Home' }));
    await user.click(screen.getByRole('link', { name: 'Target' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This page could not be loaded');
    expect(reload).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Reload the page' }));
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('does not reload by itself without a connection: the open app would be lost', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    renderFrame(page({ path: 'target' }, () => Promise.reject(new TypeError('offline'))));
    await userEvent.setup().click(screen.getByRole('link', { name: 'Target' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This page could not be loaded');
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('a page that breaks', () => {
  it('leaves the menu usable, never shows the error, and the next page works', async () => {
    const user = userEvent.setup();
    renderFrame({ path: 'target', Component: Boom });
    await user.click(screen.getByRole('link', { name: 'Target' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
    expect(screen.queryByText(/secret detail/)).not.toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
    await user.click(screen.getByRole('link', { name: 'Home' }));
    expect(await screen.findByRole('heading', { name: 'Home page' })).toBeInTheDocument();
  });

  it('takes the whole screen only when the frame itself breaks', () => {
    const router = createMemoryRouter([{ path: '/', ErrorBoundary: AppError, Component: Boom }]);
    render(<RouterProvider router={router} />);
    expect(screen.getByRole('main')).toHaveTextContent('Something went wrong');
  });
});

describe('preloadOnIntent', () => {
  const load = vi.fn(() => Promise.resolve({ default: () => null }));
  const pages = [page({ path: '/goals' }, load), { path: '/plain', element: null }];

  function links() {
    render(
      <>
        <a href="/goals?scope=team">
          <span>Goals</span>
        </a>
        <a href="https://elsewhere.example/goals">Elsewhere</a>
        <a href="/plain">Plain</a>
      </>,
    );
    return preloadOnIntent(pages);
  }
  beforeEach(() => load.mockClear());

  it('loads a page once when the pointer or the focus reaches a link to it', () => {
    const stop = links();
    fireEvent.pointerOver(screen.getByText('Goals'));
    fireEvent.focusIn(screen.getByRole('link', { name: 'Goals' }));
    expect(load).toHaveBeenCalledTimes(1);
    stop();
  });

  it('ignores other sites and pages without a script, and stops when told to', () => {
    const stop = links();
    fireEvent.pointerOver(screen.getByRole('link', { name: 'Elsewhere' }));
    fireEvent.pointerOver(screen.getByRole('link', { name: 'Plain' }));
    expect(load).not.toHaveBeenCalled();
    stop();
    fireEvent.pointerOver(screen.getByText('Goals'));
    expect(load).not.toHaveBeenCalled();
  });

  it('stays quiet when loading in advance fails', async () => {
    const failing = vi.fn(() => Promise.reject(new Error('offline')));
    const stop = preloadOnIntent([page({ path: '/goals' }, failing)]);
    render(<a href="/goals">Goals</a>);
    fireEvent.pointerOver(screen.getByRole('link', { name: 'Goals' }));
    await Promise.resolve();
    expect(failing).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
    stop();
  });
});
