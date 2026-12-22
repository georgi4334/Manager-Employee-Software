import { describe, expect, it } from 'vitest';
import { databaseHost, demoSeedRefusal } from './demo-seed.guard.js';

const local = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://intime_app:x@localhost:5433/intime',
  SYSTEM_DATABASE_URL: 'postgresql://intime_system:x@127.0.0.1:5433/intime',
};

describe('demo seed guard', () => {
  it('allows a local development database', () => {
    expect(demoSeedRefusal(local)).toBeNull();
    expect(demoSeedRefusal({ ...local, NODE_ENV: 'test' })).toBeNull();
  });

  it('refuses production and an unset NODE_ENV (which the config would treat as development)', () => {
    expect(demoSeedRefusal({ ...local, NODE_ENV: 'production' })).toBe('not_development');
    expect(demoSeedRefusal({ ...local, NODE_ENV: undefined })).toBe('not_development');
    // allowRemote never lifts this one
    expect(demoSeedRefusal({ ...local, NODE_ENV: 'production' }, true)).toBe('not_development');
  });

  it('refuses a hosted database unless asked to allow it', () => {
    const neon = {
      ...local,
      DATABASE_URL: 'postgresql://u:p@ep-cool-1.eu-central-1.aws.neon.tech/db',
    };
    expect(demoSeedRefusal(neon)).toBe('remote_database');
    expect(
      demoSeedRefusal({ ...local, SYSTEM_DATABASE_URL: 'postgresql://u:p@db.example.eu/x' }),
    ).toBe('remote_database');
    expect(demoSeedRefusal(neon, true)).toBeNull();
  });

  it('treats a missing or unreadable URL as not local', () => {
    expect(demoSeedRefusal({ ...local, DATABASE_URL: undefined })).toBe('remote_database');
    expect(demoSeedRefusal({ ...local, DATABASE_URL: 'not a url' })).toBe('remote_database');
    expect(databaseHost('postgresql://u:p@LocalHost:5432/x')).toBe('localhost');
  });
});
