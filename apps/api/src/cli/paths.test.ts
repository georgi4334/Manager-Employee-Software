import path from 'node:path';
import { isInRepository, typedPath } from './paths.js';

const root = path.resolve(import.meta.dirname, '../../../..');

describe('paths of the commands', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('are seen from the folder the command was typed in', () => {
    vi.stubEnv('INIT_CWD', root);
    expect(typedPath('key.txt')).toBe(path.join(root, 'key.txt'));
    expect(typedPath(path.join(root, '..', 'key.txt'))).toBe(path.resolve(root, '../key.txt'));
  });

  it('tell the repository from everything else', () => {
    expect(isInRepository(path.join(root, 'key.txt'))).toBe(true);
    expect(isInRepository(path.join(root, 'apps/api/key.txt'))).toBe(true);
    expect(isInRepository(path.resolve(root, '../key.txt'))).toBe(false);
    expect(isInRepository(`${root}-keys/key.txt`)).toBe(false);
    expect(isInRepository(path.resolve(path.parse(root).root, 'key.txt'))).toBe(false);
  });
});
