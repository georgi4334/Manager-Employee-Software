import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AwsV4Signer } from 'aws4fetch';
import { BackupStore, BackupStoreError } from './backup-store.js';

const NAME = 'intime-2027-01-04.jsonl.gz.age';
const CONTENT = Buffer.from('encrypted bytes');
const KEYS = { accessKeyId: 'id', secretAccessKey: 'storage-secret' };

/** A small S3 stand-in on a real socket, so the request is the one a storage would see. */
describe('BackupStore', () => {
  let folder: string;
  let server: Server;
  let store: BackupStore;
  let endpoint: string;
  const seen: { request: IncomingMessage; body: Buffer }[] = [];
  let answers: { status: number; body?: string }[] = [];
  const file = { path: '', bytes: CONTENT.length, sha256: '' };

  beforeAll(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'intime-test-'));
    file.path = path.join(folder, 'backup');
    file.sha256 = createHash('sha256').update(CONTENT).digest('hex');
    await writeFile(file.path, CONTENT);
    server = createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on('data', (chunk: Buffer) => chunks.push(chunk));
      request.on('end', () => {
        seen.push({ request, body: Buffer.concat(chunks) });
        const { status, body } = answers.shift() ?? { status: 200 };
        response.writeHead(status, status === 307 ? { location: '/elsewhere' } : {}).end(body);
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    store = new BackupStore({
      endpoint,
      bucket: 'backups',
      region: 'auto',
      recipient: '',
      ...KEYS,
    });
  });
  afterAll(async () => {
    server.close();
    await rm(folder, { recursive: true, force: true });
  });
  beforeEach(() => {
    seen.length = 0;
    answers = [];
  });

  it('uploads the file once, signed, with its checksum and length', async () => {
    expect(await store.put(NAME, file)).toBe('stored');
    const { request, body } = seen[0]!;
    expect(request.method).toBe('PUT');
    expect(request.url).toBe(`/backups/${NAME}`);
    expect(body.equals(CONTENT)).toBe(true);
    expect(request.headers).toMatchObject({
      'content-length': String(CONTENT.length),
      'if-none-match': '*',
      'x-amz-content-sha256': file.sha256,
    });
    expect(JSON.stringify(request.headers)).not.toContain('storage-secret');

    // The same signature comes out for exactly these headers: the condition and the checksum are covered by it.
    const authorization = request.headers['authorization']!;
    expect(authorization).toMatch(
      /SignedHeaders=host;if-none-match;x-amz-content-sha256;x-amz-date/,
    );
    const again = await new AwsV4Signer({
      method: 'PUT',
      url: `${endpoint}/backups/${NAME}`,
      headers: { 'if-none-match': '*', 'x-amz-content-sha256': file.sha256 },
      datetime: String(request.headers['x-amz-date']),
      service: 's3',
      region: 'auto',
      ...KEYS,
    }).sign();
    expect(authorization).toBe(again.headers.get('authorization'));
  });

  it.each([
    [200, true],
    [404, false],
  ])('knows from HTTP %i whether a backup is there', async (status, there) => {
    answers = [{ status }];
    expect(await store.has(NAME)).toBe(there);
    expect(seen[0]!.request.method).toBe('HEAD');
  });

  it.each([412, 409])('leaves a stored backup alone (HTTP %i)', async (status) => {
    answers = [{ status }, { status: 200 }];
    expect(await store.put(NAME, file)).toBe('exists');
  });

  it('fails on a conflict when there is no backup after all', async () => {
    answers = [{ status: 409, body: '<Error><Code>Conflict</Code></Error>' }, { status: 404 }];
    await expect(store.put(NAME, file)).rejects.toThrow(/HTTP 409 Conflict/);
  });

  it('says how the storage refused, with a code and without its text', async () => {
    const body = '<Error><Code>AccessDenied</Code><Message>key id-123 is wrong</Message></Error>';
    answers = [{ status: 403, body }];
    const refusal = store.put(NAME, file);
    await expect(refusal).rejects.toThrow(BackupStoreError);
    await expect(refusal).rejects.toMatchObject({
      code: 'HTTP_403',
      message: expect.stringMatching(/AccessDenied$/),
    });
    answers = [{ status: 403 }];
    await expect(store.has(NAME)).rejects.toMatchObject({ code: 'HTTP_403' });
  });

  it('does not follow a redirect with the signature', async () => {
    answers = [{ status: 307 }];
    await expect(store.put(NAME, file)).rejects.toThrow();
    expect(seen).toHaveLength(1);
  });
});
