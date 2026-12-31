import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, it } from 'node:test';

// The rule set of main on GitHub asks for these jobs by name (docs/adr/0050-safer-releases.md, "Who may release").
const REQUIRED = ['verify', 'previous-release', 'e2e'];

const folder = new URL('../../.github/workflows/', import.meta.url);
const read = (file) => readFileSync(new URL(file, folder), 'utf8').replaceAll('\r\n', '\n');
const jobsOf = (text) =>
  [...text.slice(text.indexOf('\njobs:\n')).matchAll(/^ {2}([\w-]+):$/gm)].map((match) => match[1]);

describe('the checks main asks for', () => {
  it('are all jobs of CI, under their own name', () => {
    const ci = read('ci.yml');
    const jobs = jobsOf(ci);
    for (const name of REQUIRED) assert.ok(jobs.includes(name), `CI has no job "${name}"`);
    // A job with a "name:" reports under that name, and main would wait for the old one forever.
    assert.doesNotMatch(ci.slice(ci.indexOf('\njobs:\n')), /^ {4}name:/m);
  });

  it('cannot be passed by a push to dev, where a skipped job would count as passed', () => {
    const push = /^ {2}push:\n {4}branches: (.+)$/m.exec(read('ci.yml'));
    assert.equal(push?.[1], '[main]');
  });

  it('are not the name of a job in another workflow', () => {
    for (const file of readdirSync(folder)) {
      if (file === 'ci.yml') continue;
      const same = jobsOf(read(file)).filter((job) => REQUIRED.includes(job));
      assert.deepEqual(same, [], file);
    }
  });
});
