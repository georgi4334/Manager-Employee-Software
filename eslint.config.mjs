import path from 'node:path';
import js from '@eslint/js';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import { importX } from 'eslint-plugin-import-x';
import jestDom from 'eslint-plugin-jest-dom';
import reactHooks from 'eslint-plugin-react-hooks';
import testingLibrary from 'eslint-plugin-testing-library';
import tseslint from 'typescript-eslint';
import moduleBoundaries from './apps/api/eslint/module-boundaries.mjs';
import { MODULES } from './apps/api/eslint/modules.mjs';
import architecture from './apps/web/eslint/architecture.mjs';

export default tseslint.config(
  {
    ignores: [
      '**/generated/**',
      '**/dist/**',
      '**/coverage/**',
      '**/node_modules/**',
      '**/.turbo/**',
      'e2e/.run/**',
      'e2e/test-results/**',
      'e2e/playwright-report/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      // Allows leaving fields out of an object: const { secret, ...rest } = value;
      '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true }],
    },
  },
  {
    // Plain Node scripts (no TypeScript): they run in Node, so its globals exist.
    files: ['**/scripts/**/*.mjs'],
    languageOptions: {
      globals: {
        AbortSignal: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        process: 'readonly',
        URL: 'readonly',
      },
    },
  },
  {
    // NestJS injects by constructor parameter type, so those imports must stay value imports.
    // With project info the type-imports rule understands emitDecoratorMetadata and leaves them alone.
    files: ['apps/api/**/*.ts'],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    // The system connection sees every tenant; only provisioning, auth and infrastructure may use it.
    files: ['apps/api/src/**/*.ts'],
    ignores: [
      'apps/api/src/infrastructure/**',
      'apps/api/src/modules/tenants/**',
      'apps/api/src/modules/auth/**',
      'apps/api/src/modules/notifications/delivery/**',
      // Erasure needs rights the application role deliberately lacks (ADR 0011).
      'apps/api/src/modules/privacy/erasure.service.ts',
      // Lists the workspaces for the automatic retention run; everything else goes through TenantDb and ErasureService.
      'apps/api/src/modules/privacy/retention.runner.ts',
      // Reads the whole database for the encrypted backup, in a read-only transaction (ADR 0048).
      'apps/api/src/modules/backup/backup-export.ts',
      // Finds whose calendar an address is before any tenant is known, as the sign-in does (ADR 0054).
      'apps/api/src/modules/calendar-link/link-lookup.service.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/system-prisma.service*'],
              message:
                'SystemPrismaService bypasses tenant isolation. Use TenantDb (docs/adr/0001-multi-tenancy-rls.md).',
            },
          ],
        },
      ],
    },
  },
  {
    // Modules import each other only through what they expose and declare (docs/adr/0047-module-boundaries.md).
    files: ['apps/api/src/**/*.ts'],
    plugins: { intime: { rules: { 'module-boundaries': moduleBoundaries } } },
    rules: {
      'intime/module-boundaries': [
        'error',
        { srcRoot: path.join(import.meta.dirname, 'apps/api/src'), modules: MODULES },
      ],
    },
  },
  {
    files: ['apps/web/src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.recommended.rules },
  },
  {
    // The structure of the web app: shared → features → app (docs/adr/0049-frontend-architecture.md).
    files: ['apps/web/src/**/*.{ts,tsx}'],
    plugins: {
      'intime-web': { rules: { architecture } },
      'import-x': importX,
    },
    settings: {
      'import-x/resolver-next': [
        createTypeScriptImportResolver({
          project: path.join(import.meta.dirname, 'apps/web/tsconfig.json'),
        }),
      ],
    },
    rules: {
      'intime-web/architecture': [
        'error',
        { srcRoot: path.join(import.meta.dirname, 'apps/web/src') },
      ],
      'import-x/no-cycle': 'error',
      'import-x/no-duplicates': ['error', { 'prefer-inline': true }],
      'import-x/order': [
        'error',
        {
          groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index', 'object'],
          pathGroups: [{ pattern: '@/**', group: 'internal' }],
          pathGroupsExcludedImportTypes: ['builtin'],
          'newlines-between': 'never',
          alphabetize: { order: 'asc', caseInsensitive: true },
        },
      ],
    },
  },
  {
    // Tests look for what a person sees, not for how the page is built.
    files: ['apps/web/src/**/*.test.{ts,tsx}'],
    ...testingLibrary.configs['flat/react'],
    // Only Testing Library's own functions are checked: helpers such as renderApp and openAccountMenu return their own shape.
    settings: { 'testing-library/custom-renders': 'off', 'testing-library/custom-queries': 'off' },
    rules: {
      ...testingLibrary.configs['flat/react'].rules,
      // Order, nesting and decoration (aria-hidden charts, tiles, drag targets) have no role or label to ask for.
      'testing-library/no-node-access': 'off',
      'testing-library/no-container': 'off',
      // Our helpers return within(...) of a drawer or a card, which this rule takes for a render result.
      'testing-library/prefer-screen-queries': 'off',
    },
  },
  {
    files: ['apps/web/src/**/*.test.{ts,tsx}'],
    ...jestDom.configs['flat/recommended'],
  },
  {
    // Colors live in styles/tokens.css only; components use token utilities (bg-primary, ...).
    files: ['apps/web/src/**/*.{ts,tsx}'],
    ignores: ['apps/web/src/**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[value=/#[0-9a-fA-F]{3,8}\\b/]',
          message:
            'Hard-coded hex colors are not allowed. Use a design token from styles/tokens.css.',
        },
        {
          selector:
            'Literal[value=/\\b(bg|text|border|ring|fill|stroke|from|via|to|outline|divide|shadow)-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|black|white)(-\\d{2,3})?\\b/]',
          message:
            'Tailwind palette colors are not allowed. Use a semantic token (bg-primary, text-muted-foreground, ...).',
        },
        {
          selector: 'Literal[value=/-\\[(#|rgb|hsl|oklch)/]',
          message: 'Arbitrary color values are not allowed. Use a design token.',
        },
        {
          selector: 'JSXAttribute[name.name="dangerouslySetInnerHTML"]',
          message: 'Text from people is rendered as text, never as HTML (docs/adr/0049).',
        },
        {
          selector:
            ':matches(JSXAttribute[name.name="to"], CallExpression[callee.name="navigate"]) :matches(Literal[value=/^\\u002F/], TemplateElement[value.raw=/^\\u002F/])',
          message: 'Pages link through `paths` (config/paths.ts), never by a typed address.',
        },
        {
          selector: 'MemberExpression[object.property.name="env"][property.name=/^VITE_/]',
          message: 'Build settings are read through `env` (config/env.ts), which checks them.',
        },
      ],
    },
  },
);
