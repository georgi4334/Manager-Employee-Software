import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { ESLint, RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import rule, {
  SHARED,
  badName,
  checkImport,
  locate,
  mayRequest,
  specifierFor,
} from './architecture.mjs';

const WEB = path.resolve(__dirname, '..');
const SRC = path.join(WEB, 'src');
const at = (file: string) => path.join(SRC, file);

describe('the architecture rule', () => {
  const options = [{ srcRoot: SRC }];
  const tester = new RuleTester({ languageOptions: { parser: tseslint.parser } });

  tester.run('architecture', rule, {
    valid: [
      {
        name: 'a feature uses shared code and its own files',
        filename: at('features/goals/components/goal-card.tsx'),
        code: "import { cn } from '@/utils/cn';\nimport { useGoals } from '../api/get-goals';",
        options,
      },
      {
        name: 'a route puts several features together',
        filename: at('app/routes/employees/employee.tsx'),
        code: "import { a } from '@/features/checklists/components/checklists-card';\nimport { b } from '@/features/privacy/components/employee-data-panel';",
        options,
      },
      {
        name: 'a request in an api folder calls the API',
        filename: at('features/goals/api/get-goals.ts'),
        code: "import { apiRequest } from '@/lib/api-client';",
        options,
      },
      {
        name: 'other parts of the client may be used anywhere',
        filename: at('app/routes/auth/login.tsx'),
        code: "import { apiUrl } from '@/lib/api-client';",
        options,
      },
      {
        name: 'tests use the test helpers',
        filename: at('features/goals/utils/forms.test.ts'),
        code: "import { server } from '@/testing/server';",
        options,
      },
      {
        name: 'packages are not checked',
        filename: at('utils/cn.ts'),
        code: "import { clsx } from 'clsx';",
        options,
      },
    ],
    invalid: [
      {
        name: 'a feature imports another feature',
        filename: at('features/goals/components/goal-form.tsx'),
        code: "import { x } from '@/features/employees/api/get-employee';",
        options,
        errors: [{ messageId: 'crossFeature', data: { from: 'goals', to: 'employees' } }],
      },
      {
        name: 'a relative path does not get around it',
        filename: at('features/goals/components/goal-form.tsx'),
        code: "import { x } from '../../employees/api/get-employee';",
        options,
        errors: [{ messageId: 'crossFeature' }],
      },
      {
        name: 'neither does a dynamic import or an import type',
        filename: at('features/goals/components/goal-form.tsx'),
        code: "const a = () => import('@/features/tasks/api/get-tasks');\ntype T = import('@/features/tasks/api/keys').Keys;",
        options,
        errors: [{ messageId: 'crossFeature' }, { messageId: 'crossFeature' }],
      },
      {
        name: 'a feature imports the app',
        filename: at('features/goals/components/goal-form.tsx'),
        code: "import { nav } from '@/app/navigation/nav';",
        options,
        errors: [{ messageId: 'upward' }],
      },
      {
        name: 'shared code imports a feature or the app',
        filename: at('components/ui/button.tsx'),
        code: "import { a } from '@/features/goals/api/keys';\nimport { b } from '@/app/router';",
        options,
        errors: [
          { messageId: 'shared', data: { folder: 'components', layer: 'features' } },
          { messageId: 'shared', data: { folder: 'components', layer: 'app' } },
        ],
      },
      {
        name: 'code that ships imports the test helpers',
        filename: at('app/routes/goals/goals.tsx'),
        code: "import { server } from '@/testing/server';",
        options,
        errors: [{ messageId: 'testing' }],
      },
      {
        name: 'a component calls the API itself',
        filename: at('features/goals/components/goal-card.tsx'),
        code: "import { apiRequest } from '@/lib/api-client';",
        options,
        errors: [{ messageId: 'request' }],
      },
      {
        name: 'a barrel file',
        filename: at('features/goals/index.ts'),
        code: "export * from './api/keys';\nexport { a } from './api/get-goals';",
        options,
        errors: [{ messageId: 'barrel' }, { messageId: 'barrel' }],
      },
      {
        name: 'a folder outside the structure',
        filename: at('shared/ui/button.tsx'),
        code: 'export const a = 1;',
        options,
        errors: [{ messageId: 'unknown', data: { folder: 'shared' } }],
      },
      {
        name: 'a file or folder in another style',
        filename: at('features/goals/components/GoalCard.tsx'),
        code: 'export const a = 1;',
        options,
        errors: [{ messageId: 'name', data: { name: 'GoalCard' } }],
      },
      {
        name: 'imports are rewritten to the one way to write them',
        filename: at('features/goals/components/goal-card.tsx'),
        code: "import { cn } from '../../../utils/cn';\nimport { goalKeys } from '@/features/goals/api/keys';",
        output: "import { cn } from '@/utils/cn';\nimport { goalKeys } from '../api/keys';",
        options,
        errors: [{ messageId: 'specifier' }, { messageId: 'specifier' }],
      },
    ],
  });
});

describe('its parts', () => {
  it('knows the layer of a file', () => {
    expect(locate('features/goals/api/keys')).toEqual({ layer: 'features', name: 'goals' });
    expect(locate('app/routes/goals/goals')).toEqual({ layer: 'app', name: null });
    expect(locate('main')).toEqual({ layer: 'entry', name: null });
    expect(locate('shared/ui/button').layer).toBe('unknown');
  });

  it('lets the app import everything, and only the app', () => {
    expect(checkImport('app/inbox/use-inbox.ts', 'features/leave/api/keys')).toBeNull();
    expect(checkImport('app/inbox/use-inbox.ts', 'components/ui/card')).toBeNull();
    expect(checkImport('features/leave/x.ts', 'features/leave/y')).toBeNull();
    expect(checkImport('api/leave/keys.ts', 'features/leave/y')).not.toBeNull();
  });

  it('writes relative imports only among files that belong together', () => {
    expect(specifierFor('app/routes/goals/goal.tsx', 'app/routes/goals/parts/x')).toBe('./parts/x');
    expect(specifierFor('app/routes/goals/goal.tsx', 'app/navigation/nav')).toBe(
      '@/app/navigation/nav',
    );
    expect(specifierFor('components/ui/card.tsx', 'components/errors/x')).toBe(
      '@/components/errors/x',
    );
  });

  it('finds the name that is not kebab-case, in folders and files', () => {
    expect(badName('features/one-on-ones/api/get-meetings.ts')).toBeNull();
    expect(badName('stores/nav-order.store.ts')).toBeNull();
    expect(badName('i18n/types.d.ts')).toBeNull();
    expect(badName('app/route-motion.test.ts')).toBeNull();
    expect(badName('features/OneOnOnes/api/keys.ts')).toBe('OneOnOnes');
    expect(badName('hooks/useToday.ts')).toBe('useToday');
    expect(badName('hooks/use_today.ts')).toBe('use_today');
  });

  it('says where requests may live', () => {
    expect(mayRequest('api/leave/get-leave-requests.ts')).toBe(true);
    expect(mayRequest('app/palette/api/search.ts')).toBe(true);
    expect(mayRequest('features/leave/hooks/use-x.ts')).toBe(false);
    // The word "api" in a file name is not a folder.
    expect(mayRequest('features/leave/api-things.ts')).toBe(false);
  });
});

describe('the structure of src', () => {
  it('has only known folders', () => {
    const folders = readdirSync(SRC, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
    expect(folders.filter((f) => !['app', 'features', 'testing', ...SHARED].includes(f))).toEqual(
      [],
    );
  });

  it('keeps code of a feature in its subfolders', () => {
    const allowed = ['api', 'assets', 'components', 'hooks', 'stores', 'types', 'utils'];
    const features = path.join(SRC, 'features');
    const loose = readdirSync(features).flatMap((feature) =>
      readdirSync(path.join(features, feature))
        .filter((entry) => !allowed.includes(entry))
        .map((entry) => `${feature}/${entry}`),
    );
    expect(loose).toEqual([]);
  });

  it('is checked by the root lint config', async () => {
    const root = path.join(WEB, '../..');
    const eslint = new ESLint({ cwd: root });
    const config = (await eslint.calculateConfigForFile(
      at('features/goals/components/goal-card.tsx'),
    )) as { rules: Record<string, unknown[]> };
    expect(existsSync(path.join(root, 'eslint.config.mjs'))).toBe(true);
    expect(config.rules['intime-web/architecture']).toEqual([2, { srcRoot: SRC }]);
    expect(config.rules['import-x/no-cycle']?.[0]).toBe(2);
  }, 30_000); // loads every lint plugin
});
