import path from 'node:path';

/*
 * The structure of the web app (docs/adr/0049-frontend-architecture.md): shared code → features → app. Shared folders
 * import neither features nor app, a feature imports neither app nor another feature, and only the app puts them
 * together. New folders under features/ are covered without listing them.
 */

export const SHARED = [
  'api',
  'components',
  'config',
  'hooks',
  'i18n',
  'lib',
  'stores',
  'styles',
  'types',
  'utils',
];
const EXTENSION = /\.[cm]?[jt]sx?$/;
const TEST = /\.test\.[jt]sx?$/;

/** A path under src with forward slashes, or null outside of it. */
export function relativeToSrc(srcRoot, file) {
  const rel = path.relative(srcRoot, file).split(path.sep).join('/');
  return rel === '' || rel.startsWith('../') || path.isAbsolute(rel) ? null : rel;
}

/** Where a file belongs: `shared`, `features` (with its name), `app`, `testing` or `entry` (main.tsx). */
export function locate(rel) {
  const [layer, name] = rel.split('/');
  if (!rel.includes('/')) return { layer: 'entry', name: null };
  if (layer === 'features') return { layer, name };
  if (layer === 'app' || layer === 'testing') return { layer, name: null };
  return { layer: SHARED.includes(layer) ? 'shared' : 'unknown', name: layer };
}

/** Files that belong together: imports inside are relative, imports from outside start with `@/`. */
export function unitOf(rel) {
  const parts = rel.split('/');
  if (parts[0] === 'features') return parts.slice(0, 2).join('/');
  if (parts[0] === 'app') {
    if (parts[1] === 'routes' && parts.length > 3) return parts.slice(0, 3).join('/');
    return parts.length > 2 ? parts.slice(0, 2).join('/') : 'app';
  }
  return path.posix.dirname(rel);
}

/** How `from` writes an import of `to` (both paths under src, `to` without extension). */
export function specifierFor(from, to) {
  if (unitOf(from) !== unitOf(to)) return `@/${to}`;
  const rel = path.posix.relative(path.posix.dirname(from), to);
  return rel.startsWith('.') ? rel : `./${rel}`;
}

/** Why `from` may not import `to` (paths under src), or null when it may. */
export function checkImport(from, to) {
  const a = locate(from);
  const b = locate(to);
  if (b.layer === 'testing') {
    return a.layer === 'testing' || TEST.test(from) ? null : { messageId: 'testing' };
  }
  if (a.layer === 'shared' && (b.layer === 'features' || b.layer === 'app')) {
    return { messageId: 'shared', data: { folder: a.name, layer: b.layer } };
  }
  if (a.layer === 'features' && b.layer === 'app') return { messageId: 'upward' };
  if (a.layer === 'features' && b.layer === 'features' && a.name !== b.name) {
    return { messageId: 'crossFeature', data: { from: a.name, to: b.name } };
  }
  return null;
}

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** The first folder or file name on a path that is not kebab-case (`x.store.ts`, `x.test.tsx`: each part), or null. */
export const badName = (rel) =>
  rel
    .replace(EXTENSION, '')
    .split('/')
    .find((name) => !name.split('.').every((part) => KEBAB.test(part))) ?? null;

/** Requests are declared in an `api/` folder; `lib/` holds the client itself and the signed-in user. */
export const mayRequest = (rel) =>
  /(^|\/)api\//.test(rel) || rel.startsWith('lib/') || TEST.test(rel);

export default {
  meta: {
    type: 'problem',
    fixable: 'code',
    docs: { description: 'Shared code → features → app, and no feature imports another.' },
    schema: [
      {
        type: 'object',
        properties: { srcRoot: { type: 'string' } },
        required: ['srcRoot'],
        additionalProperties: false,
      },
    ],
    messages: {
      shared:
        '{{folder}}/ is shared code and must not import from {{layer}}/. Move the code there, or move what it needs here.',
      upward:
        'A feature must not import from app/. Pass it in from the route, or move the shared part to a shared folder.',
      crossFeature:
        'The {{from}} feature must not import from the {{to}} feature. Put them together in app/, or move what both need to a shared folder (api/, components/, hooks/, lib/, utils/).',
      testing: 'Only tests import from testing/.',
      unknown: "src/{{folder}}/ is not a folder of the web app's structure (docs/adr/0049).",
      name: "'{{name}}' must be kebab-case, like every folder and file of the web app.",
      specifier: "Write this import as '{{expected}}'.",
      barrel: 'No re-exports: import from the file that has the code.',
      request:
        'apiRequest belongs in an api/ folder: one file per request with its fetcher, query options and hook.',
    },
  },
  create(context) {
    const [{ srcRoot }] = context.options;
    const from = relativeToSrc(srcRoot, context.filename);
    if (!from) return {};
    const check = (source) => {
      if (source?.type !== 'Literal' || typeof source.value !== 'string') return;
      const alias = source.value.startsWith('@/');
      if (!alias && !source.value.startsWith('.')) return;
      const target = alias
        ? path.join(srcRoot, source.value.slice(2))
        : path.resolve(path.dirname(context.filename), source.value);
      const to = relativeToSrc(srcRoot, target);
      if (!to) return;
      const problem = checkImport(from, to);
      if (problem) {
        context.report({ node: source, ...problem });
        return;
      }
      const expected = specifierFor(from, to);
      if (expected !== source.value) {
        context.report({
          node: source,
          messageId: 'specifier',
          data: { expected },
          fix: (fixer) => fixer.replaceText(source, `'${expected}'`),
        });
      }
    };
    return {
      Program(node) {
        const { layer, name } = locate(from.replace(EXTENSION, ''));
        if (layer === 'unknown') {
          context.report({ node, messageId: 'unknown', data: { folder: name } });
        }
        const bad = badName(from);
        if (bad) context.report({ node, messageId: 'name', data: { name: bad } });
      },
      ImportDeclaration(node) {
        check(node.source);
        if (mayRequest(from) || node.source.value !== '@/lib/api-client') return;
        const used = node.specifiers.find((s) => s.imported?.name === 'apiRequest');
        if (used) context.report({ node: used, messageId: 'request' });
      },
      ExportNamedDeclaration(node) {
        if (node.source) context.report({ node, messageId: 'barrel' });
      },
      ExportAllDeclaration: (node) => context.report({ node, messageId: 'barrel' }),
      ImportExpression: (node) => check(node.source),
      TSImportType: (node) => check(node.source),
    };
  },
};
