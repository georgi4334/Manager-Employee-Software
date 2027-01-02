import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest';
import { reloadNavOrderState } from '@/app/navigation/nav-order.store';
import { reloadReminderState, useReminderStore } from '@/features/attendance/stores/reminder-store';
import { reloadSidebarState } from '@/stores/sidebar.store';
import { initTestI18n } from './i18n';
import { API, server, signedInHandlers, unhandledRequests } from './server';

// The default 1 s for findBy/waitFor is too short when the whole monorepo's tests share the CPU (CI, `pnpm test`);
// paging tests timed out now and then. A longer wait only slows tests that would otherwise fail.
configure({ asyncUtilTimeout: 3000 });

// jsdom cannot scroll. New browsers answer with a promise; an effect that hands it on as its clean-up crashes the page.
Element.prototype.scrollIntoView = () => Promise.resolve();

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  // An API call nobody answers fails as a network error and would quietly test the error state instead.
  server.events.on('request:unhandled', ({ request }) => {
    if (request.url.startsWith(API)) {
      const url = new URL(request.url);
      unhandledRequests.push(`${request.method} ${url.pathname}${url.search}`);
    }
  });
});
afterAll(() => server.close());

beforeEach(async () => {
  server.use(...signedInHandlers());
  await initTestI18n('en');
});

afterEach(() => {
  const missed = unhandledRequests.splice(0);
  server.resetHandlers();
  cleanup();
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
  reloadSidebarState();
  reloadNavOrderState();
  reloadReminderState();
  useReminderStore.setState({ due: null });
  if (missed.length > 0) {
    throw new Error(
      `API calls without a handler (add one to the test or testing/server.ts):\n${missed.join('\n')}`,
    );
  }
});

export function mockMatchMedia(prefersDark: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('dark') ? prefersDark : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
}

mockMatchMedia(false);
