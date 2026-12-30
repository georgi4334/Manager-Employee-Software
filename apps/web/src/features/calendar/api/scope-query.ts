import type { SeriesScopeQuery } from '@intime/contracts';

/** `all` is the server's default, so it is not sent. */
export const scopeQuery = (scope: SeriesScopeQuery | undefined): string =>
  scope && scope.mode !== 'all'
    ? `?${new URLSearchParams({ mode: scope.mode, occurrence: scope.occurrence ?? '' })}`
    : '';
