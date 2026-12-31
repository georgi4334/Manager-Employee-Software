import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { afterEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { waitForRelease } from './wait-for-release.mjs';

const OLD = 'a'.repeat(40);
const NEW = 'b'.repeat(40);
/** For the tests that must give up; the others have plenty of time and do not use it. */
const SOON = { timeoutMs: 300 };
const api = (release, status = 200) => ({
  status,
  body: JSON.stringify({ status: 'ok', release }),
});

let server;
afterEach(() => server?.close());

/** A server that gives these answers one after the other and then repeats the last one. */
async function serve(...answers) {
  let asked = 0;
  server = createServer((_request, response) => {
    const answer = answers[Math.min(asked, answers.length - 1)];
    asked += 1;
    if (answer === 'hang up') return void response.destroy();
    response.writeHead(answer.status).end(answer.body);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}/health/ready`, asked: () => asked };
}

async function wait(url, options = {}) {
  const lines = [];
  const log = (line) => lines.push(line);
  await waitForRelease({ url, commit: NEW, timeoutMs: 10_000, everyMs: 5, log, ...options });
  return lines;
}

describe('waiting for a release', () => {
  it('goes on when the new version answers', async () => {
    const { url, asked } = await serve(api(NEW));
    assert.deepEqual(await wait(url), ['/health/ready runs bbbbbbb']);
    assert.equal(asked(), 1);
  });

  it('waits while the old version answers, the server is away or not ready', async () => {
    const { url, asked } = await serve(
      api(OLD),
      api(OLD),
      'hang up',
      { status: 503, body: '{}' },
      api(NEW),
    );
    assert.deepEqual(await wait(url), [
      '/health/ready still runs aaaaaaa, waiting for bbbbbbb',
      '/health/ready does not answer, waiting for bbbbbbb',
      '/health/ready answers 503, waiting for bbbbbbb',
      '/health/ready runs bbbbbbb',
    ]);
    assert.equal(asked(), 5);
  });

  it('fails when the old version keeps answering', async () => {
    const { url, asked } = await serve(api(OLD));
    await assert.rejects(wait(url, SOON), /still runs aaaaaaa: bbbbbbb did not go live in time/);
    assert.ok(asked() > 3);
  });

  it('fails when nothing answers, and when an answer never comes', async () => {
    const { url } = await serve('hang up');
    await assert.rejects(wait(url, SOON), /does not answer/);
    server.close();
    server = createServer(() => undefined);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const silent = `http://127.0.0.1:${server.address().port}/`;
    await assert.rejects(wait(silent, { requestMs: 20, timeoutMs: 60 }), /does not answer/);
    server.closeAllConnections();
  });

  it('does not take the commit from a server that says it is not ready', async () => {
    const { url } = await serve(api(NEW, 503));
    await assert.rejects(wait(url, SOON), /answers 503/);
  });

  it('reads the plain text of the web app, but no page', async () => {
    const page = { status: 200, body: `<!doctype html><title>${NEW}</title>` };
    const { url } = await serve(page, { status: 200, body: `${NEW}\n` });
    assert.deepEqual(await wait(url), [
      '/health/ready names no release, waiting for bbbbbbb',
      '/health/ready runs bbbbbbb',
    ]);
  });

  it('never repeats what a server says in the public log', async () => {
    const { url } = await serve(api('secret'), api(null), api(NEW));
    assert.ok(!(await wait(url)).join('\n').includes('secret'));
  });

  it('refuses a wrong setting at once', async () => {
    const { url, asked } = await serve(api(NEW));
    await assert.rejects(wait('/health/ready'), /Invalid URL/);
    await assert.rejects(wait(url, { commit: '' }), /40 characters/);
    await assert.rejects(wait(url, { commit: NEW.slice(0, 7) }), /40 characters/);
    await assert.rejects(wait(url, { timeoutMs: Number('') }), /more than zero/);
    await assert.rejects(wait(url, { timeoutMs: Number.NaN }), /more than zero/);
    assert.equal(asked(), 0);
  });

  it('tells the pipeline through its exit code', async () => {
    const { url } = await serve(api(OLD), api(NEW));
    const run = (...args) =>
      new Promise((resolve) => {
        const script = fileURLToPath(new URL('./wait-for-release.mjs', import.meta.url));
        spawn(process.execPath, [script, ...args]).on('close', resolve);
      });
    assert.equal(await run(url, NEW, '0.0001'), 1);
    assert.equal(await run(url, NEW, '1'), 0);
    assert.equal(await run(), 1);
  });
});
