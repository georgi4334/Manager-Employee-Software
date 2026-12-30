import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { Decrypter, generateIdentity, identityToRecipient } from 'age-encryption';
import { packLines, unpackLines } from './backup-file.js';
import { BackupFileError } from './backup-format.js';

/** Enough noise for several encrypted chunks of 64 KiB, with letters of more than one byte at every offset. */
const LINES = Array.from({ length: 20_000 }, (_, i) =>
  JSON.stringify({ i, name: 'Иванка Müller 🌿'.repeat(i % 3), noise: Math.sin(i) }),
);

describe('backup files', () => {
  let folder: string;
  let file: string;
  let identity: string;
  let recipient: string;

  beforeAll(async () => {
    identity = await generateIdentity();
    recipient = await identityToRecipient(identity);
  });
  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'intime-test-'));
    file = path.join(folder, 'backup');
  });
  afterEach(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  async function* source(lines: string[]) {
    yield* lines;
  }
  const unpack = async (key = identity) => {
    const lines: string[] = [];
    for await (const line of unpackLines(file, key)) lines.push(line);
    return lines;
  };

  it('come back line by line, and hold nothing readable', async () => {
    const packed = await packLines(source(LINES), recipient, file);
    const bytes = await readFile(file);
    expect(packed).toEqual({
      path: file,
      bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    });
    expect(bytes.length).toBeGreaterThan(3 * 64 * 1024);
    expect(bytes.includes('noise')).toBe(false);
    expect(await unpack()).toEqual(LINES);
  });

  it('are ordinary gzip inside ordinary age', async () => {
    await packLines(source(['one', 'two']), recipient, file);
    const decrypter = new Decrypter();
    decrypter.addIdentity(identity);
    const plain = gunzipSync(await decrypter.decrypt(await readFile(file)));
    expect(plain.toString()).toBe('one\ntwo\n');
  });

  it('do not open with another key', async () => {
    await packLines(source(LINES), recipient, file);
    await expect(unpack(await generateIdentity())).rejects.toThrow(/key does not open/);
    await expect(unpack('AGE-SECRET-KEY-1NONSENSE')).rejects.toThrow(/not a private age key/);
  });

  it('are refused when they were cut off, at a chunk border too', async () => {
    const { bytes } = await packLines(source(LINES), recipient, file);
    await truncate(file, bytes - 1);
    await expect(unpack()).rejects.toThrow(BackupFileError);
    // The payload is chunks of 64 KiB plus a tag of 16 bytes, after a header and a nonce.
    const text = await readFile(file, 'latin1');
    const payload = text.indexOf('\n', text.indexOf('\n---') + 1) + 1 + 16;
    await truncate(file, payload + 2 * (64 * 1024 + 16));
    await expect(unpack()).rejects.toThrow(/damaged or incomplete/);
  });

  it('are refused when a byte changed', async () => {
    const { bytes } = await packLines(source(LINES), recipient, file);
    const content = await readFile(file);
    const at = Math.floor(bytes / 2);
    content[at] = content[at]! ^ 1;
    await writeFile(file, content);
    await expect(unpack()).rejects.toThrow(/damaged or incomplete/);
  });

  it('are refused when they are something else', async () => {
    await writeFile(file, 'hello');
    await expect(unpack()).rejects.toThrow(/not an age file/);
  });

  it('give the reason why reading the database failed, not a broken pipe', async () => {
    async function* failing() {
      yield* LINES;
      throw new Error('The backup would miss rows of: employee');
    }
    await expect(packLines(failing(), recipient, file)).rejects.toThrow(/would miss rows/);
  });

  it('fail when the disk refuses the file', async () => {
    const nowhere = path.join(folder, 'missing', 'backup');
    await expect(packLines(source(LINES), recipient, nowhere)).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });

  it('fail when the file to read is not there', async () => {
    await expect(unpack()).rejects.toMatchObject({ code: 'ENOENT' });
  });
});
