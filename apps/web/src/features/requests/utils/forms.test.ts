import {
  createRequestKindSchema,
  createRequestSchema,
  decideRequestSchema,
  updateRequestKindSchema,
  type RequestKind,
} from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import {
  answerFormSchema,
  kindFormSchema,
  kindValues,
  requestFormSchema,
  toCreateKind,
  toCreateRequest,
  toUpdateKind,
  type KindFormValues,
} from './forms';

const ID = '0192f5a0-0000-7000-8000-00000000000a';
const issues = (r: {
  success: boolean;
  error?: { issues: { message: string; path: PropertyKey[] }[] };
}) => (r.success ? [] : (r.error?.issues.map((i) => `${i.path.join('.')}:${i.message}`) ?? []));

describe('new request form', () => {
  it('sends trimmed text the API accepts', () => {
    const values = { kindId: ID, body: '  A monitor ' };
    expect(requestFormSchema.safeParse(values).success).toBe(true);
    expect(toCreateRequest(values)).toEqual({ kindId: ID, body: 'A monitor' });
    expect(createRequestSchema.safeParse(toCreateRequest(values)).success).toBe(true);
  });

  it.each([
    ['nothing picked', { kindId: '' }, ['kindId:required']],
    ['only spaces', { body: '   ' }, ['body:required']],
    ['a long text', { body: 'x'.repeat(501) }, ['body:tooLong']],
  ])('refuses %s, as the API does', (_label, change, expected) => {
    const values = { kindId: ID, body: 'A monitor', ...change };
    expect(issues(requestFormSchema.safeParse(values))).toEqual(expected);
    expect(createRequestSchema.safeParse(toCreateRequest(values)).success).toBe(false);
  });

  it('allows exactly 500 characters, as the API does', () => {
    const values = { kindId: ID, body: 'x'.repeat(500) };
    expect(requestFormSchema.safeParse(values).success).toBe(true);
    expect(createRequestSchema.safeParse(toCreateRequest(values)).success).toBe(true);
  });
});

describe('answer form', () => {
  it.each([
    ['approved', '', true],
    ['approved', 'On Monday', true],
    ['approved', 'x'.repeat(501), false],
    ['declined', 'No budget', true],
    ['declined', '  ', false],
    ['declined', 'x'.repeat(501), false],
  ] as const)('%s with “%.10s”: valid %s, as the API says', (decision, answer, valid) => {
    expect(answerFormSchema(decision).safeParse({ answer }).success).toBe(valid);
    expect(decideRequestSchema.safeParse({ decision, answer: answer.trim() || null }).success).toBe(
      valid,
    );
  });
});

describe('kind form', () => {
  const base: KindFormValues = { ...kindValues(), name: ' Parking ' };
  const kind: RequestKind = {
    id: ID,
    key: 'access',
    name: null,
    handler: 'person',
    handlerEmployee: { id: ID, firstName: 'Dan', lastName: 'Dev' },
    isActive: true,
  };

  it('starts with the manager, or with what the kind has now', () => {
    expect(kindValues()).toEqual({ name: '', handler: 'manager', handlerEmployeeId: '' });
    expect(kindValues(kind)).toEqual({ name: '', handler: 'person', handlerEmployeeId: ID });
  });

  it('sends the person only when the kind goes to one', () => {
    expect(toCreateKind({ ...base, handlerEmployeeId: ID })).toEqual({
      name: 'Parking',
      handler: 'manager',
      handlerEmployeeId: null,
    });
    const named = toCreateKind({ ...base, handler: 'person', handlerEmployeeId: ID });
    expect(named.handlerEmployeeId).toBe(ID);
    expect(createRequestKindSchema.safeParse(named).success).toBe(true);
  });

  it('a built-in kind goes back to its translated name when the name is empty', () => {
    const body = toUpdateKind({ ...base, name: ' ' }, false);
    expect(body).toMatchObject({ name: null, isActive: false });
    expect(updateRequestKindSchema.safeParse(body).success).toBe(true);
    expect(kindFormSchema(false).safeParse({ ...base, name: ' ' }).success).toBe(true);
  });

  it.each([
    ['no name', { name: ' ' }, ['name:required']],
    ['a long name', { name: 'x'.repeat(61) }, ['name:tooLong']],
    ['nobody chosen', { handler: 'person' as const }, ['handlerEmployeeId:required']],
  ])('refuses %s, as the API does', (_label, change, expected) => {
    const values = { ...base, ...change };
    expect(issues(kindFormSchema(true).safeParse(values))).toEqual(expected);
    expect(createRequestKindSchema.safeParse(toCreateKind(values)).success).toBe(false);
  });
});
