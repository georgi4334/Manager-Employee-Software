import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { Readable, Transform, pipeline as connect } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebStream } from 'node:stream/web';
import { StringDecoder } from 'node:string_decoder';
import { createGunzip, createGzip } from 'node:zlib';
import { Decrypter, Encrypter } from 'age-encryption';
import { BackupFileError } from './backup-format.js';

/** Every write to gzip costs a trip to another thread, so rows go in blocks and not one by one. */
const BLOCK_CHARS = 64 * 1024;

export interface PackedFile {
  path: string;
  bytes: number;
  /** Hex, of the encrypted file: signed into the upload. */
  sha256: string;
}

// Node's web streams and the global ones are the same thing with two type declarations.
const toWeb = (stream: Readable) => Readable.toWeb(stream) as unknown as ReadableStream<Uint8Array>;
const fromWeb = (stream: ReadableStream<Uint8Array>) =>
  Readable.fromWeb(stream as unknown as WebStream<Uint8Array>);

/** Lines → gzip → age → file. Only encrypted bytes reach the disk; the caller removes the file. */
export async function packLines(
  lines: AsyncIterable<string>,
  recipient: string,
  path: string,
): Promise<PackedFile> {
  const encrypter = new Encrypter();
  encrypter.addRecipient(recipient);

  // What went wrong while reading: the streams behind it only know that something did.
  let failure: { error: unknown } | undefined;
  async function* text(): AsyncGenerator<string> {
    try {
      let block = '';
      for await (const line of lines) {
        block += `${line}\n`;
        if (block.length < BLOCK_CHARS) continue;
        yield block;
        block = '';
      }
      if (block) yield block;
    } catch (error) {
      failure = { error };
      throw error;
    }
  }

  const hash = createHash('sha256');
  let bytes = 0;
  const measure = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      hash.update(chunk);
      bytes += chunk.length;
      done(null, chunk);
    },
  });
  const gzip = createGzip();
  try {
    // An error on this side ends `gzip`, and with it the pipeline below.
    connect(Readable.from(text()), gzip, () => undefined);
    const encrypted = await encrypter.encrypt(toWeb(gzip));
    await pipeline(fromWeb(encrypted), measure, createWriteStream(path));
  } catch (error) {
    throw failure ? failure.error : error;
  }
  return { path, bytes, sha256: hash.digest('hex') };
}

async function* splitLines(chunks: AsyncIterable<Buffer>): AsyncGenerator<string> {
  const decoder = new StringDecoder('utf8');
  let rest = '';
  for await (const chunk of chunks) {
    const lines = (rest + decoder.write(chunk)).split('\n');
    rest = lines.pop()!;
    yield* lines;
  }
  rest += decoder.end();
  if (rest) yield rest;
}

/** The other way round. A wrong key, a damaged and a cut-off file all fail; nothing is guessed. */
export async function* unpackLines(path: string, identity: string): AsyncGenerator<string> {
  const decrypter = new Decrypter();
  try {
    decrypter.addIdentity(identity);
  } catch {
    throw new BackupFileError('This is not a private age key (AGE-SECRET-KEY-…)');
  }
  const source = createReadStream(path);
  const gunzip = createGunzip();
  try {
    let decrypted: ReadableStream<Uint8Array>;
    try {
      decrypted = await decrypter.decrypt(toWeb(source));
    } catch (error) {
      if (source.errored) throw error;
      throw new BackupFileError('The key does not open this file, or it is not an age file');
    }
    // Any error on the way ends `gunzip` with it, which the loop throws.
    connect(fromWeb(decrypted), gunzip, () => undefined);
    try {
      yield* splitLines(gunzip);
    } catch (error) {
      throw new BackupFileError('The file is damaged or incomplete', { cause: error });
    }
  } finally {
    source.destroy();
    gunzip.destroy();
  }
}
