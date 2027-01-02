import { describe, expect, it } from 'vitest';
import {
  BUILT_IN_REQUEST_KINDS,
  MAX_REQUEST_TEXT,
  createRequestKindSchema,
  createRequestSchema,
  decideRequestSchema,
  isOpenRequest,
  REQUEST_KIND_KEYS,
  REQUEST_STATUSES,
  requestKeepLimit,
  requestKindLabelSchema,
  updateRequestKindSchema,
} from './requests.js';

const ID = '0192f5a0-0000-7000-8000-00000000000a';

describe('simple requests', () => {
  it('knows which requests are still open', () => {
    expect(REQUEST_STATUSES.filter(isOpenRequest)).toEqual(['waiting', 'approved']);
  });

  it('lets a response name every built-in kind and nothing else', () => {
    for (const key of REQUEST_KIND_KEYS) {
      expect(requestKindLabelSchema.safeParse({ id: ID, key, name: null }).success).toBe(true);
    }
    expect(requestKindLabelSchema.safeParse({ id: ID, key: 'money', name: null }).success).toBe(
      false,
    );
    expect(BUILT_IN_REQUEST_KINDS.certificate.handler).toBe('hr');
  });

  it('needs a kind and a text within the limit', () => {
    expect(createRequestSchema.parse({ kindId: ID, body: '  A monitor ' }).body).toBe('A monitor');
    const ok = (body: unknown, kindId: unknown = ID) =>
      createRequestSchema.safeParse({ kindId, body }).success;
    expect(ok('x'.repeat(MAX_REQUEST_TEXT))).toBe(true);
    expect(ok('x'.repeat(MAX_REQUEST_TEXT + 1))).toBe(false);
    expect(ok('   ')).toBe(false);
    expect(ok('A monitor', 'nope')).toBe(false);
    expect(createRequestSchema.safeParse({ kindId: ID, body: 'x', status: 'done' }).success).toBe(
      false,
    );
  });

  it('needs an answer to decline, and none to approve', () => {
    expect(decideRequestSchema.parse({ decision: 'approved' }).answer).toBeNull();
    expect(decideRequestSchema.parse({ decision: 'approved', answer: '  ' }).answer).toBeNull();
    expect(decideRequestSchema.parse({ decision: 'declined', answer: ' No ' }).answer).toBe('No');
    for (const answer of [undefined, null, '', '   ']) {
      const result = decideRequestSchema.safeParse({ decision: 'declined', answer });
      expect(result.error?.issues[0]).toMatchObject({ path: ['answer'], message: 'required' });
    }
    expect(decideRequestSchema.safeParse({ decision: 'done' }).success).toBe(false);
  });

  it('names a person exactly when the kind goes to one', () => {
    const kind = (body: object) => createRequestKindSchema.safeParse({ name: 'Parking', ...body });
    expect(kind({ handler: 'hr' }).data?.handlerEmployeeId).toBeNull();
    expect(kind({ handler: 'person', handlerEmployeeId: ID }).success).toBe(true);
    expect(kind({ handler: 'person' }).success).toBe(false);
    expect(kind({ handler: 'manager', handlerEmployeeId: ID }).success).toBe(false);
    expect(kind({ handler: 'hr', name: ' ' }).success).toBe(false);
    expect(
      updateRequestKindSchema.parse({ name: ' ', isActive: true, handler: 'hr' }).name,
    ).toBeNull();
  });

  it('keeps finished requests for 12 months, also around a leap day', () => {
    const limit = (now: string) => requestKeepLimit(new Date(now)).toISOString();
    expect(limit('2027-01-02T10:00:00.000Z')).toBe('2026-01-02T10:00:00.000Z');
    expect(limit('2028-02-29T10:00:00.000Z')).toBe('2027-02-28T10:00:00.000Z');
    expect(limit('2027-12-31T00:00:00.000Z')).toBe('2026-12-31T00:00:00.000Z');
  });
});
