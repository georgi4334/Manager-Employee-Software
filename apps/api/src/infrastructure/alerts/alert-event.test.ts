import { alertKey, buildAlertEvent, stackFrames, type AlertInput } from './alert-event.js';

const NOW = new Date('2027-01-04T08:30:00Z');
const RELEASE = { environment: 'production', release: '4def67c' };
const build = (input: Partial<AlertInput> & { error: unknown }) =>
  buildAlertEvent({ text: 'A sweep job failed', ...input }, RELEASE, NOW, 'f'.repeat(32));

/** An error as Postgres words it: with the values of the row. */
function databaseError(): Error {
  const error = new Error(
    'duplicate key: Key (email)=(maria.petrova@acme.eu) already exists.\n    at Maria Petrova (salary 4200)',
  );
  error.name = 'PrismaClientKnownRequestError';
  return Object.assign(error, { code: 'P2002', meta: { email: 'maria.petrova@acme.eu' } });
}

describe('buildAlertEvent', () => {
  it('says what failed and where, with the release', () => {
    const event = build({
      error: databaseError(),
      logger: 'RemindersService',
      fields: { job: 'backups', requestId: 'a1b2c3d4-e5f6', route: 'GET /api/v1/employees/:id' },
    });
    expect(event).toMatchObject({
      event_id: 'f'.repeat(32),
      timestamp: NOW.getTime() / 1000,
      platform: 'node',
      level: 'error',
      logger: 'RemindersService',
      environment: 'production',
      release: '4def67c',
      tags: {
        code: 'P2002',
        job: 'backups',
        request_id: 'a1b2c3d4-e5f6',
        route: 'GET /api/v1/employees/:id',
      },
    });
    const [error] = event.exception.values;
    expect(error).toMatchObject({
      type: 'PrismaClientKnownRequestError',
      value: 'A sweep job failed',
    });
    const last = error!.stacktrace!.frames.at(-1)!;
    expect(last.filename).toBe('apps/api/src/infrastructure/alerts/alert-event.test.ts');
    expect(last.in_app).toBe(true);
    expect(last.lineno).toBeGreaterThan(0);
  });

  it('never repeats a message, a value or an id of a person or workspace', () => {
    const text = JSON.stringify(
      build({
        error: Object.assign(databaseError(), { cause: databaseError() }),
        logger: 'Maria Petrova',
        fields: {
          tenantId: '7d1f0a52-0000-4000-8000-000000000001',
          userId: '7d1f0a52-0000-4000-8000-000000000002',
          employeeId: '7d1f0a52-0000-4000-8000-000000000003',
          email: 'maria.petrova@acme.eu',
          url: '/api/v1/employees?q=Maria',
          requestId: 'maria.petrova@acme.eu',
          route: 'GET /api/v1/employees?q=Maria',
          step: 'Maria Petrova',
          req: { body: { name: 'Maria' } },
        },
      }),
    );
    expect(text).not.toMatch(/maria|petrova|acme|salary|4200|7d1f0a52|duplicate/i);
  });

  it('shows the root cause first and finds the code further down', () => {
    const cause = Object.assign(new Error('connect 10.0.0.1'), { code: 'ECONNREFUSED' });
    const event = build({ error: new Error('outer', { cause: new TypeError('x', { cause }) }) });
    expect(event.exception.values.map((v) => [v.type, v.value])).toEqual([
      ['Error', 'ECONNREFUSED'],
      ['TypeError', ''],
      ['Error', 'A sweep job failed'],
    ]);
    expect(event.tags['code']).toBe('ECONNREFUSED');
    expect(JSON.stringify(event)).not.toContain('10.0.0.1');
  });

  it('stops at a cause that points back at itself', () => {
    const error = new Error('loop');
    error.cause = error;
    expect(build({ error }).exception.values).toHaveLength(4);
  });

  it.each([['a text'], [null], [42], [{ name: 'has spaces', code: 'not a code' }]])(
    'copes with something thrown that is not an error: %j',
    (error) => {
      const event = build({ error });
      expect(event.exception.values).toEqual([{ type: 'Error', value: 'A sweep job failed' }]);
      expect(event.tags).toEqual({});
    },
  );
});

describe('stackFrames', () => {
  const withStack = (message: string, ...lines: string[]) =>
    Object.assign(new Error(message), {
      stack: `Error: ${message}\n${lines.map((l) => `    at ${l}`).join('\n')}`,
    });

  it('keeps our files, packages and Node, without the machine they are on', () => {
    const error = withStack(
      'x',
      'EmployeesService.list (file:///opt/render/project/src/apps/api/dist/modules/employees/employees.service.js:10:5)',
      'async C:\\Users\\someone\\repo\\apps\\api\\src\\main.ts:7:3',
      'run (/opt/render/project/src/node_modules/.pnpm/pg@8/node_modules/pg/lib/client.js:1:2)',
      'process.processTicks (node:internal/process/task_queues:104:5)',
    );
    expect(stackFrames(error).reverse()).toEqual([
      {
        filename: 'apps/api/dist/modules/employees/employees.service.js',
        function: 'EmployeesService.list',
        lineno: 10,
        colno: 5,
        in_app: true,
      },
      { filename: 'apps/api/src/main.ts', lineno: 7, colno: 3, in_app: true },
      {
        filename: 'node_modules/pg/lib/client.js',
        function: 'run',
        lineno: 1,
        colno: 2,
        in_app: false,
      },
      {
        filename: 'node:internal/process/task_queues',
        function: 'process.processTicks',
        lineno: 104,
        colno: 5,
        in_app: false,
      },
    ]);
  });

  it('drops places outside the project and lines that belong to the message', () => {
    const error = withStack(
      'first\n    at Maria (/x/apps/api/src/maria.ts:1:1)',
      'read (/home/maria/private/notes.js:3:1)',
      'eval (eval at run (/x/apps/api/src/a.ts:1:1), <anonymous>:1:1)',
      'Maria P. ünsafe (/x/apps/api/src/a.ts:2:2)',
    );
    expect(stackFrames(error)).toEqual([
      { filename: 'apps/api/src/a.ts', lineno: 2, colno: 2, in_app: true },
    ]);
  });

  it('has none for an error without a stack', () => {
    expect(stackFrames(Object.assign(new Error('x'), { stack: undefined }))).toEqual([]);
    expect(stackFrames('x')).toEqual([]);
  });
});

describe('alertKey', () => {
  it('is the same for the same error at the same place, whatever its message', () => {
    const at = (message: string) => build({ error: new RangeError(message) });
    const [first, second] = ['a', 'b'].map(at);
    expect(alertKey(first!)).toBe(alertKey(second!));
    expect(alertKey(build({ error: new RangeError('a'), text: 'Another text' }))).not.toBe(
      alertKey(first!),
    );
  });
});
