import { generateIdentity, generateX25519Identity, identityToRecipient } from 'age-encryption';
import { ageRecipientProblem, backupEndpointProblem } from './backup-settings.js';

describe('backupEndpointProblem', () => {
  it.each([
    ['R2 in the EU', 'https://0123abc.eu.r2.cloudflarestorage.com'],
    ['another storage', 'https://s3.eu-central-1.example.com/'],
  ])('accepts %s', (_label, value) => {
    expect(backupEndpointProblem(value, true)).toBeNull();
  });

  it.each([
    ['R2 without the EU jurisdiction', 'https://0123abc.r2.cloudflarestorage.com', /EU address/],
    ['the bucket in the address', 'https://0123abc.eu.r2.cloudflarestorage.com/b', /bucket/],
    ['plain http', 'http://storage.example.com', /https/],
    ['a user in the address', 'https://user:pw@storage.example.com', /https/],
    ['garbage', 'storage', /https/],
  ])('refuses %s', (_label, value, message) => {
    expect(backupEndpointProblem(value, true)).toMatch(message);
  });

  it('allows a local storage over http, but not in production', () => {
    expect(backupEndpointProblem('http://localhost:9000', false)).toBeNull();
    expect(backupEndpointProblem('http://localhost:9000', true)).toMatch(/https/);
  });
});

describe('ageRecipientProblem', () => {
  it('accepts both kinds of public key', async () => {
    for (const identity of [await generateIdentity(), await generateX25519Identity()]) {
      expect(ageRecipientProblem(await identityToRecipient(identity))).toBeNull();
    }
  });

  it('warns about the private key without repeating it', async () => {
    const identity = await generateIdentity();
    const problem = ageRecipientProblem(` ${identity}`);
    expect(problem).toMatch(/private key/);
    expect(problem).not.toContain(identity);
  });

  it('refuses a mistyped key', async () => {
    const recipient = await identityToRecipient(await generateX25519Identity());
    const typo = recipient.slice(0, -1) + (recipient.endsWith('q') ? 'p' : 'q');
    expect(ageRecipientProblem(typo)).toMatch(/public age key/);
    expect(ageRecipientProblem('age1')).toMatch(/public age key/);
  });
});
