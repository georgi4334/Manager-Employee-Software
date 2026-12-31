import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { MIGRATIONS_STEP, chooseRollback, loadReleases, runningCommit } from './plan-rollback.mjs';

const commit = (letter) => letter.repeat(40);
const [A, B, C] = ['a', 'b', 'c'].map(commit);
const release = (sha, finished = true) => ({
  commit: sha,
  finished,
  title: sha[0],
  at: '2027-01-01',
});

describe('the release to go back to', () => {
  const back = (releases, running) => {
    const { from, to } = chooseRollback(releases, running);
    return [from.commit, to.commit];
  };

  it('is the one before the running one', () => {
    assert.deepEqual(back([release(C), release(B), release(A)], C), [C, B]);
  });

  it('is the last finished one when the running release stopped half way', () => {
    assert.deepEqual(back([release(C, false), release(B), release(A)], C), [C, B]);
  });

  it('is not the same commit released twice', () => {
    assert.deepEqual(back([release(C, false), release(C), release(B)], C), [C, B]);
  });

  it('is found without an answer of the API, which may be why somebody goes back', () => {
    assert.deepEqual(back([release(C), release(B)], null), [C, B]);
  });

  it('is never two back: not after a rollback, and not when the newest release never went live', () => {
    assert.throws(() => back([release(C), release(B), release(A)], B), /bbbbbbb is running/);
    assert.throws(() => back([release(C, false), release(B), release(A)], B), /never went live/);
  });

  it('does not exist before the second release', () => {
    assert.throws(() => back([], null), /Nothing has been released/);
    assert.throws(() => back([release(A)], A), /no release before aaaaaaa/);
    assert.throws(() => back([release(B), release(A, false)], B), /no release before/);
  });
});

const run = (id, sha, conclusion, message = `Change ${sha[0]}`) => ({
  id,
  head_sha: sha,
  conclusion,
  created_at: '2027-01-02T10:00:00Z',
  head_commit: { message },
});
const job = (conclusion, migrations) => ({
  conclusion,
  steps: migrations ? [{ name: MIGRATIONS_STEP, conclusion: migrations }] : [],
});

describe('the releases GitHub knows', () => {
  const load = async (runs, jobs = {}) => {
    const asked = [];
    const releases = await loadReleases(async (address) => {
      asked.push(address);
      const id = /runs\/(\d+)\/jobs/.exec(address)?.[1];
      return id ? { jobs: jobs[id] } : { workflow_runs: runs };
    });
    return { releases: releases.map((r) => [r.commit, r.finished]), asked, all: releases };
  };

  it('are the finished runs and those that stopped after the database', async () => {
    const { releases } = await load([run(3, C, 'failure'), run(2, B, 'success')], {
      3: [job('failure', 'success')],
    });
    assert.deepEqual(releases, [
      [C, false],
      [B, true],
    ]);
  });

  it('are not the runs that were skipped, declined or refused before the database', async () => {
    const runs = [
      run(6, C, 'skipped'),
      run(5, C, 'failure'),
      run(4, C, 'failure'),
      run(2, B, 'success'),
      run(1, A, 'success'),
    ];
    const { releases, asked } = await load(runs, {
      5: [job('failure')],
      4: [job('failure', 'skipped')],
    });
    assert.deepEqual(releases, [
      [B, true],
      [A, true],
    ]);
    assert.equal(asked.length, 3);
  });

  it('count when an earlier attempt of a repeated run went live', async () => {
    const { releases } = await load([run(3, C, 'failure'), run(2, B, 'success')], {
      3: [job('failure'), job('success', 'success')],
    });
    assert.deepEqual(releases[0], [C, true]);
  });

  it('are named after their pull request', async () => {
    const merge = 'Merge pull request #60 from x/dev\n\nSafer releases\n\nMore text';
    const { all } = await load([run(2, B, 'success', merge), run(1, A, 'success', 'fix: a\n\nb')]);
    assert.deepEqual(
      all.map((r) => r.title),
      ['Safer releases', 'fix: a'],
    );
  });
});

describe('the workflow', () => {
  const read = (file) =>
    readFileSync(new URL(`../../.github/workflows/${file}`, import.meta.url), 'utf8');

  it('still calls its step the way this script looks for it', () => {
    assert.ok(read('deploy.yml').includes(`- name: ${MIGRATIONS_STEP}`));
  });

  it('never touches the database on the way back', () => {
    assert.ok(!/MIGRATION|db:/.test(read('rollback.yml')));
  });
});

describe('the plan', () => {
  const servers = [];
  afterEach(() => {
    for (const server of servers.splice(0)) {
      server.closeAllConnections();
      server.close();
    }
  });
  const serve = async (answer) => {
    const server = createServer((request, response) => {
      const body = answer(request);
      if (body === undefined) return void response.destroy();
      response.end(typeof body === 'string' ? body : JSON.stringify(body));
    });
    servers.push(server);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    return `http://127.0.0.1:${server.address().port}`;
  };

  it('reads the running commit, and takes nothing else for one', async () => {
    assert.equal(await runningCommit(await serve(() => ({ status: 'ok', release: B }))), B);
    assert.equal(await runningCommit(await serve(() => ({ status: 'ok', release: null }))), null);
    assert.equal(await runningCommit(await serve(() => '<html></html>')), null);
    assert.equal(await runningCommit(await serve(() => undefined)), null);
  });

  async function plan(runs, running) {
    const folder = mkdtempSync(path.join(tmpdir(), 'rollback-'));
    const [output, summary] = ['output', 'summary'].map((name) => path.join(folder, name));
    writeFileSync(output, '');
    writeFileSync(summary, '');
    let authorization;
    const github = await serve((request) => {
      authorization = request.headers.authorization;
      return { workflow_runs: runs };
    });
    const api = await serve(() => (running ? { release: running } : undefined));
    const script = fileURLToPath(new URL('./plan-rollback.mjs', import.meta.url));
    const child = spawn(process.execPath, [script], {
      env: {
        ...process.env,
        GITHUB_API_URL: github,
        GITHUB_REPOSITORY: 'x/y',
        GH_TOKEN: 'the-token',
        API_ORIGIN: api,
        GITHUB_OUTPUT: output,
        GITHUB_STEP_SUMMARY: summary,
      },
    });
    let log = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => (log += data));
    const code = await new Promise((resolve) => child.on('close', resolve));
    const result = {
      code,
      log,
      output: readFileSync(output, 'utf8'),
      summary: readFileSync(summary, 'utf8'),
    };
    rmSync(folder, { recursive: true });
    return { ...result, authorization };
  }

  it('says what it will do and hands over the commit', async () => {
    const result = await plan([run(2, B, 'success'), run(1, A, 'success')], B);
    assert.equal(result.code, 0);
    assert.equal(result.output, `commit=${A}\n`);
    assert.match(result.summary, /Running now: bbbbbbb "Change b" \(2027-01-02\)/);
    assert.match(result.summary, /Going back to: aaaaaaa "Change a"/);
    assert.equal(result.authorization, 'Bearer the-token');
    assert.ok(!result.log.includes('the-token'));
  });

  it('says so when it had to guess what is running', async () => {
    const result = await plan([run(2, B, 'success'), run(1, A, 'success')], null);
    assert.equal(result.output, `commit=${A}\n`);
    assert.match(result.summary, /the API does not answer/);
  });

  it('hands over nothing when it must not go back', async () => {
    const result = await plan([run(2, B, 'success'), run(1, A, 'success')], A);
    assert.equal(result.code, 1);
    assert.equal(result.output, '');
    assert.match(result.log, /::error::aaaaaaa is running, not the newest release bbbbbbb/);
  });
});
