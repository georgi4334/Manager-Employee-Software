// Finds the release to go back to and says it before anybody approves (docs/adr/0050-safer-releases.md). Only one
// release back: CI tested that version with today's database, and no older one.
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const COMMIT = /^[0-9a-f]{40}$/;
/** Its name in deploy.yml: a run that got this far may have changed the database. */
export const MIGRATIONS_STEP = 'Apply database migrations';
const short = (commit) => commit.slice(0, 7);

/**
 * `releases`: the runs of Deploy that reached the database, newest first; `finished` when everything went live.
 * `running`: the commit the API names, or null when it does not answer.
 */
export function chooseRollback(releases, running) {
  const [newest] = releases;
  if (!newest) throw new Error('Nothing has been released yet.');
  if (running && running !== newest.commit) {
    throw new Error(
      `${short(running)} is running, not the newest release ${short(newest.commit)}. That one never went live, or it was ` +
        'rolled back already. No older version was tested with the present database, so go forward with a fix instead.',
    );
  }
  const to = releases.find((release) => release.finished && release.commit !== newest.commit);
  if (!to) throw new Error(`There is no release before ${short(newest.commit)}.`);
  return { from: newest, to };
}

function titleOf(message = '') {
  const [first = '', second] = message.split('\n').filter((line) => line.trim());
  return first.startsWith('Merge pull request') && second ? second : first;
}

/** The releases as GitHub knows them. A run that was refused or declined before the database is no release. */
export async function loadReleases(get) {
  const { workflow_runs: runs } = await get(
    'actions/workflows/deploy.yml/runs?branch=main&status=completed&per_page=100',
  );
  const releases = [];
  for (const run of runs) {
    if (run.conclusion === 'skipped') continue;
    let finished = run.conclusion === 'success';
    if (!finished) {
      // A repeated run shows its last attempt only, but an earlier one may have gone further.
      const { jobs } = await get(`actions/runs/${run.id}/jobs?filter=all&per_page=100`);
      const steps = jobs.flatMap((job) => job.steps ?? []);
      const reached = steps.some(
        (step) => step.name === MIGRATIONS_STEP && step.conclusion !== 'skipped',
      );
      if (!reached) continue;
      finished = jobs.some((job) => job.conclusion === 'success');
    }
    const title = titleOf(run.head_commit?.message);
    releases.push({ commit: run.head_sha, finished, title, at: run.created_at });
    if (finished && run.head_sha !== releases[0].commit) break;
  }
  return releases;
}

/** What the API runs. It asks twice, because a sleeping API needs up to a minute; null when it does not answer. */
export async function runningCommit(origin, requestMs = 60_000) {
  const address = new URL('/health/live', origin);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(address, { signal: AbortSignal.timeout(requestMs) });
      const { release } = await response.json();
      if (COMMIT.test(release)) return release;
    } catch {
      // Not there, or not our answer: the version may be broken, which is why somebody wants to go back.
    }
  }
  return null;
}

async function main() {
  const { GITHUB_API_URL, GITHUB_REPOSITORY, GH_TOKEN, API_ORIGIN } = process.env;
  const get = async (path) => {
    const response = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/${path}`, {
      headers: { authorization: `Bearer ${GH_TOKEN}`, accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error(`GitHub answered ${response.status}.`);
    return response.json();
  };

  const running = await runningCommit(API_ORIGIN);
  const { from, to } = chooseRollback(await loadReleases(get), running);
  if (!COMMIT.test(to.commit)) throw new Error('GitHub named no commit.');
  const line = (release) =>
    `${short(release.commit)} "${release.title}" (${release.at.slice(0, 10)})`;
  const text = [
    `Running now: ${line(from)}${running ? '' : ' - the API does not answer, so this is the newest release'}`,
    `Going back to: ${line(to)}`,
    'The database stays as it is.',
  ];
  console.log(text.join('\n'));
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Roll back\n\n- ${text.join('\n- ')}\n`);
  appendFileSync(process.env.GITHUB_OUTPUT, `commit=${to.commit}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.log(`::error::${error.message}`);
    process.exitCode = 1;
  });
}
