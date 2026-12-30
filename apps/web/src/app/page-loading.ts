import type { ComponentType } from 'react';
import { matchRoutes, type RouteObject } from 'react-router';

/** The script of a page did not arrive: no connection, or a release replaced the files while the app was open. */
export class PageLoadError extends Error {
  override name = 'PageLoadError';
}

/** A page of the app: its own script, loaded when somebody goes there. */
export const page = (
  { path }: { path: string },
  load: () => Promise<{ default: ComponentType }>,
): RouteObject => ({
  path,
  lazy: async () => {
    try {
      return { Component: (await load()).default };
    } catch (cause) {
      throw new PageLoadError('The script of a page could not be loaded', { cause });
    }
  },
});

/** Loads the pages of an address in advance. A failure is no news: going there says so. */
function preload(routes: RouteObject[], pathname: string): void {
  for (const { route } of matchRoutes(routes, pathname) ?? []) {
    if (typeof route.lazy === 'function') route.lazy().catch(() => undefined);
  }
}

/** Starts loading a page when the pointer or the focus reaches a link to it. Returns how to stop. */
export function preloadOnIntent(routes: RouteObject[]): () => void {
  let last = window.location.pathname;
  const onIntent = ({ target }: Event) => {
    const link = target instanceof Element ? target.closest<HTMLAnchorElement>('a[href]') : null;
    if (!link || link.origin !== window.location.origin || link.pathname === last) return;
    last = link.pathname;
    preload(routes, last);
  };
  document.addEventListener('pointerover', onIntent);
  document.addEventListener('focusin', onIntent);
  return () => {
    document.removeEventListener('pointerover', onIntent);
    document.removeEventListener('focusin', onIntent);
  };
}
