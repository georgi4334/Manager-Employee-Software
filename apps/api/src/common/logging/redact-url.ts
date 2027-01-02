const SENSITIVE_PARAMS = new Set([
  'token',
  'code',
  'state',
  'password',
  'id_token',
  'access_token',
]);

/** Addresses whose path holds the secret: the calendar link (docs/adr/0054-calendar-link.md). Routes ignore capitals. */
const SECRET_PATH = /(\/calendar\/feed\/)[^?#]+/i;

/**
 * Masks secrets before a URL is logged: query parameter values (e.g. the Google callback's ?code=) and the address of a
 * calendar link.
 */
export function redactUrl(address: string): string {
  const url = address.replace(SECRET_PATH, '$1[redacted]');
  const queryStart = url.indexOf('?');
  if (queryStart === -1) return url;
  const params = new URLSearchParams(url.slice(queryStart + 1));
  let changed = false;
  for (const key of new Set(params.keys())) {
    if (SENSITIVE_PARAMS.has(key.toLowerCase())) {
      params.set(key, '[redacted]');
      changed = true;
    }
  }
  return changed ? `${url.slice(0, queryStart)}?${params.toString()}` : url;
}
