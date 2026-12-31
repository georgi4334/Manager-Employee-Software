// Asks an address again and again until it says that it runs one exact commit (docs/adr/0050-safer-releases.md).
// The API answers JSON with `release` (/health/ready), the web app the bare commit (/release.txt).
//
//   node scripts/release/wait-for-release.mjs <address> <commit> <minutes>
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const COMMIT = /^[0-9a-f]{40}$/;

/** The commit an answer names, or null. A page that does not exist answers with the web app's HTML: also null. */
function commitIn(body) {
  try {
    const release = JSON.parse(body)?.release;
    if (typeof release === 'string') return release;
  } catch {
    // Not JSON: the web app's plain text.
  }
  const text = body.trim();
  return COMMIT.test(text) ? text : null;
}

/** What the address says now, in words for the log. The log is public, so an answer is never repeated in it. */
async function ask(url, commit, requestMs) {
  try {
    const response = await fetch(url, {
      headers: { 'cache-control': 'no-cache' },
      signal: AbortSignal.timeout(requestMs),
    });
    const release = commitIn(await response.text());
    if (!response.ok) return `answers ${response.status}`;
    if (release === commit) return null;
    return release && COMMIT.test(release)
      ? `still runs ${release.slice(0, 7)}`
      : 'names no release';
  } catch {
    return 'does not answer';
  }
}

/** Resolves when the address runs `commit`, rejects when it does not within `timeoutMs`. */
export async function waitForRelease({
  url,
  commit,
  timeoutMs,
  everyMs = 10_000,
  requestMs = 60_000,
  log = console.log,
}) {
  // A typing mistake in the settings must fail at once, not after half an hour.
  const address = new URL(url);
  if (!COMMIT.test(commit)) throw new Error('The commit must be its full 40 characters');
  if (!(timeoutMs > 0)) throw new Error('The time to wait must be more than zero');

  const end = Date.now() + timeoutMs;
  let last;
  for (;;) {
    const state = await ask(address, commit, requestMs);
    if (state === null) {
      log(`${address.pathname} runs ${commit.slice(0, 7)}`);
      return;
    }
    if (state !== last) log(`${address.pathname} ${state}, waiting for ${commit.slice(0, 7)}`);
    last = state;
    if (Date.now() + everyMs > end) {
      throw new Error(
        `${address.pathname} ${state}: ${commit.slice(0, 7)} did not go live in time`,
      );
    }
    await sleep(everyMs);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [url, commit, minutes] = process.argv.slice(2);
  try {
    await waitForRelease({ url, commit, timeoutMs: Number(minutes) * 60_000 });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
