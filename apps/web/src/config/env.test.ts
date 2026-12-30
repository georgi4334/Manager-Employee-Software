import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

describe('parseEnv', () => {
  it('uses the own origin when nothing is set', () => {
    expect(parseEnv({})).toEqual({ apiBaseUrl: '' });
    expect(parseEnv({ VITE_API_BASE_URL: '' })).toEqual({ apiBaseUrl: '' });
  });

  it('takes the address of the API without the slash at the end', () => {
    expect(parseEnv({ VITE_API_BASE_URL: 'https://api.example.eu/' })).toEqual({
      apiBaseUrl: 'https://api.example.eu',
    });
  });

  it.each(['api.example.eu', 'javascript:alert(1)', 'ftp://example.eu'])(
    'refuses %s and names the setting',
    (value) => {
      expect(() => parseEnv({ VITE_API_BASE_URL: value })).toThrow(/VITE_API_BASE_URL/);
    },
  );
});
