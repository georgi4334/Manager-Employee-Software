import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint, RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import rule, {
  checkImport,
  cyclesIn,
  locate,
  type Location,
  type ModuleMap,
} from '../eslint/module-boundaries.mjs';
import { ALLOWED_CYCLES, MODULES } from '../eslint/modules.mjs';

const API = fileURLToPath(new URL('..', import.meta.url));
const SRC = path.join(API, 'src');
const at = (file: string) => path.join(SRC, file);

describe('module-boundaries rule', () => {
  const modules: ModuleMap = {
    leave: { uses: ['notifications'], exposes: ['leave-requests.service'] },
    notifications: { uses: [], exposes: ['outbox.service'] },
    time: { uses: ['leave'], exposes: [] },
  };
  const options = [{ srcRoot: SRC, modules }];
  const tester = new RuleTester({ languageOptions: { parser: tseslint.parser } });
  const error = (messageId: string, data: Record<string, string>) => ({ messageId, data });

  tester.run('module-boundaries', rule, {
    valid: [
      {
        name: 'a used module through a file it exposes',
        filename: at('modules/time/time.service.ts'),
        code: "import { LeaveRequestsService } from '../leave/leave-requests.service.js';",
        options,
      },
      {
        name: 'a used module through its Nest module file',
        filename: at('modules/time/time.module.ts'),
        code: "import { LeaveModule } from '../leave/leave.module.js';",
        options,
      },
      {
        name: 'anything inside its own module, nested folders included',
        filename: at('modules/notifications/delivery/worker.ts'),
        code: "import { EVENTS } from '../events.js';\nimport { send } from './mail.js';",
        options,
      },
      {
        name: 'the shared layers and packages',
        filename: at('modules/time/time.service.ts'),
        code: "import { AppException } from '../../common/errors/app-exception.js';\nimport { z } from 'zod';",
        options,
      },
      {
        name: 'an entry point and a command use public files of any module',
        filename: at('cli/seed.ts'),
        code: "import { LeaveRequestsService } from '../modules/leave/leave-requests.service.js';\nimport { TimeModule } from '../modules/time/time.module.js';",
        options,
      },
      {
        name: 'files outside src are not checked',
        filename: path.join(API, 'test/leave-requests.int.test.ts'),
        code: "import { countDays } from '../src/modules/leave/leave-days.js';",
        options,
      },
    ],
    invalid: [
      {
        name: 'an internal file of another module',
        filename: at('modules/time/time.service.ts'),
        code: "import { countDays } from '../leave/leave-days.js';",
        options,
        errors: [error('internal', { module: 'leave', file: 'leave-days' })],
      },
      {
        name: 'a controller of another module',
        filename: at('modules/time/time.service.ts'),
        code: "import { LeaveController } from '../leave/leave.controller.js';",
        options,
        errors: [error('internal', { module: 'leave', file: 'leave.controller' })],
      },
      {
        name: 'a nested file of another module',
        filename: at('modules/leave/leave-requests.service.ts'),
        code: "import { OutboxWorker } from '../notifications/delivery/worker.js';",
        options,
        errors: [error('internal', { module: 'notifications', file: 'delivery/worker' })],
      },
      {
        name: 'a module it does not declare, even through an exposed file',
        filename: at('modules/notifications/outbox.service.ts'),
        code: "import { LeaveRequestsService } from '../leave/leave-requests.service.js';",
        options,
        errors: [error('undeclared', { from: 'notifications', to: 'leave' })],
      },
      {
        name: 'a module it does not declare, through its Nest module file',
        filename: at('modules/leave/leave.module.ts'),
        code: "import { TimeModule } from '../time/time.module.js';",
        options,
        errors: [error('undeclared', { from: 'leave', to: 'time' })],
      },
      {
        name: 'common importing a module',
        filename: at('common/auth/auth.guard.ts'),
        code: "import { LeaveModule } from '../../modules/leave/leave.module.js';",
        options,
        errors: [error('layer', { layer: 'common' })],
      },
      {
        name: 'infrastructure importing a module, type-only',
        filename: at('infrastructure/tenancy/tenant-db.service.ts'),
        code: "import type { Outbox } from '../../modules/notifications/outbox.service.js';",
        options,
        errors: [error('layer', { layer: 'infrastructure' })],
      },
      {
        name: 'a module that is not in the map',
        filename: at('modules/time/time.service.ts'),
        code: "import { PayrollService } from '../payroll/payroll.service.js';",
        options,
        errors: [error('unknownModule', { module: 'payroll' })],
      },
      {
        name: 'a module that is not in the map importing another',
        filename: at('modules/payroll/payroll.service.ts'),
        code: "import { LeaveRequestsService } from '../leave/leave-requests.service.js';",
        options,
        errors: [error('unknownModule', { module: 'payroll' })],
      },
      {
        name: 'an entry point importing an internal file',
        filename: at('cli/seed.ts'),
        code: "import { countDays } from '../modules/leave/leave-days.js';",
        options,
        errors: [error('internal', { module: 'leave', file: 'leave-days' })],
      },
      {
        name: 're-exports, dynamic imports and type imports count too',
        filename: at('modules/time/time.shared.ts'),
        code: [
          "export { countDays } from '../leave/leave-days.js';",
          "export * from '../leave/leave-rules.js';",
          "const days = await import('../leave/leave-days.js');",
          "import type { DayRow } from '../leave/leave-days.js';",
          "type Rules = import('../leave/leave-rules.js').Rules;",
        ].join('\n'),
        options,
        errors: [
          error('internal', { module: 'leave', file: 'leave-days' }),
          error('internal', { module: 'leave', file: 'leave-rules' }),
          error('internal', { module: 'leave', file: 'leave-days' }),
          error('internal', { module: 'leave', file: 'leave-days' }),
          error('internal', { module: 'leave', file: 'leave-rules' }),
        ],
      },
    ],
  });

  it('finds the cycles of a map', () => {
    expect(
      cyclesIn({
        a: { uses: ['b'], exposes: [] },
        b: { uses: ['c'], exposes: [] },
        c: { uses: ['a'], exposes: [] },
        d: { uses: ['a', 'e'], exposes: [] },
        e: { uses: ['d'], exposes: [] },
        f: { uses: [], exposes: [] },
      }),
    ).toEqual([
      ['a', 'b', 'c'],
      ['d', 'e'],
    ]);
    expect(cyclesIn({ a: { uses: ['b'], exposes: [] }, b: { uses: [], exposes: [] } })).toEqual([]);
  });
});

interface Edge {
  file: string;
  from: Location;
  to: Location;
}

const SPECIFIER =
  /\bfrom\s+'(\.[^']*)'|\bimport\s*\(\s*'(\.[^']*)'\s*\)|^\s*import\s+'(\.[^']*)'/gm;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'generated' ? [] : sourceFiles(full);
    return entry.name.endsWith('.ts') ? [full] : [];
  });
}

/** Every relative import in src that reaches a module, as the rule sees it. */
function moduleImports(): Edge[] {
  return sourceFiles(SRC).flatMap((file) => {
    const from = locate(SRC, file);
    if (!from) return [];
    return [...readFileSync(file, 'utf8').matchAll(SPECIFIER)].flatMap((match) => {
      const specifier = match[1] ?? match[2] ?? match[3];
      if (specifier === undefined) return [];
      const to = locate(SRC, path.resolve(path.dirname(file), specifier));
      return to?.layer === 'modules' ? [{ file: path.relative(SRC, file), from, to }] : [];
    });
  });
}

describe('the module map (eslint/modules.mjs)', () => {
  const names = Object.keys(MODULES);
  const edges = moduleImports();

  it('lists every module folder, and nothing else', () => {
    const folders = readdirSync(path.join(SRC, 'modules'), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
    expect([...names].sort()).toEqual(folders.sort());
  });

  it('uses only known modules, never itself', () => {
    for (const [name, entry] of Object.entries(MODULES)) {
      for (const used of entry.uses) {
        expect(names, `${name} uses ${used}`).toContain(used);
        expect(used, `${name} uses itself`).not.toBe(name);
      }
    }
  });

  it('exposes files that exist, never a controller, a test or a Nest module file', () => {
    for (const [name, entry] of Object.entries(MODULES)) {
      for (const file of entry.exposes) {
        expect(existsSync(path.join(SRC, 'modules', name, `${file}.ts`)), `${name}/${file}`).toBe(
          true,
        );
        expect(file, `${name}/${file}`).not.toMatch(/\.(controller|test|module)$/);
      }
    }
  });

  it('has no cycle besides the listed ones, and every listed one is still there', () => {
    const allowed = ALLOWED_CYCLES.map((cycle) => [...cycle.modules].sort()).sort((a, b) =>
      a.join().localeCompare(b.join()),
    );
    expect(cyclesIn(MODULES)).toEqual(allowed);
    for (const cycle of ALLOWED_CYCLES) expect(cycle.why.length).toBeGreaterThan(40);
  });

  it('allows every import the code has', () => {
    const refused = edges
      .map((edge) => ({ file: edge.file, problem: checkImport(MODULES, edge.from, edge.to) }))
      .filter((result) => result.problem !== null);
    expect(refused).toEqual([]);
  });

  it('declares no dependency and exposes no file that nothing imports', () => {
    const used = new Set<string>();
    const reached = new Set<string>();
    for (const { from, to } of edges) {
      if (from.module === to.module) continue;
      if (from.module) used.add(`${from.module} -> ${to.module}`);
      reached.add(`${to.module}/${to.file}`);
    }
    const declared = Object.entries(MODULES).flatMap(([name, entry]) =>
      entry.uses.map((other) => `${name} -> ${other}`),
    );
    const exposed = Object.entries(MODULES).flatMap(([name, entry]) =>
      entry.exposes.map((file) => `${name}/${file}`),
    );
    expect(declared.filter((edge) => !used.has(edge))).toEqual([]);
    expect(exposed.filter((file) => !reached.has(file))).toEqual([]);
  });
});

describe('the lint config', () => {
  it('turns the rule on for the API source, with this map', async () => {
    const eslint = new ESLint({ cwd: path.resolve(API, '../..') });
    const config = await eslint.calculateConfigForFile(at('modules/leave/leave.module.ts'));
    const setting = config?.rules?.['intime/module-boundaries'];
    expect(setting?.[0]).toBe(2);
    expect(setting?.[1]).toEqual({ srcRoot: SRC, modules: MODULES });
  });
});
