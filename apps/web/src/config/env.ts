import { z } from 'zod';

// Zod tests whether it may generate code; our security policy (public/_headers) forbids that and would log a violation
// for every visitor. This file is the first to validate anything, so the switch stands here.
z.config({ jitless: true });

const schema = z.object({
  /** Origin of the API; empty means the page's own origin, which forwards /api (the usual setup). */
  VITE_API_BASE_URL: z
    .union([z.literal(''), z.url({ protocol: /^https?$/ })])
    .default('')
    .transform((url) => url.replace(/\/+$/, '')),
});

export function parseEnv(raw: Record<string, unknown>) {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`The web app is not configured correctly:\n${z.prettifyError(parsed.error)}`);
  }
  return { apiBaseUrl: parsed.data.VITE_API_BASE_URL };
}

/** Settings baked in at build time, checked when the app starts. Public by nature: never put a secret here. */
export const env = parseEnv(import.meta.env);
