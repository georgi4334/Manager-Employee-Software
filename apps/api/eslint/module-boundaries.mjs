import path from 'node:path';

/*
 * Module boundaries of the API (docs/adr/0047-module-boundaries.md). A file in src/modules/<a> may import a file of
 * src/modules/<b> only when <a> lists <b> in `uses` and the file is public: a Nest module file (`*.module`) at the
 * root of <b>, or one of the files <b> lists in `exposes`. The shared layers never import a module. Entry points
 * (src/*.ts, src/cli) may import the public files of any module.
 */

const SHARED_LAYERS = new Set(['common', 'infrastructure', 'config', 'generated']);
const EXTENSION = /\.[cm]?[jt]sx?$/;

const entryOf = (modules, name) =>
  name !== null && Object.hasOwn(modules, name) ? modules[name] : undefined;

/** Where a file sits under src: its layer (the first folder, '' for the entry files), its module and the path inside. */
export function locate(srcRoot, file) {
  const rel = path.relative(srcRoot, file).split(path.sep).join('/');
  if (rel === '' || rel === '..' || rel.startsWith('../') || path.isAbsolute(rel)) return null;
  const parts = rel.replace(EXTENSION, '').split('/');
  if (parts.length === 1) return { layer: '', module: null, file: parts[0] };
  if (parts[0] !== 'modules') {
    return { layer: parts[0], module: null, file: parts.slice(1).join('/') };
  }
  if (parts.length === 2) return { layer: 'modules', module: null, file: parts[1] };
  return { layer: 'modules', module: parts[1], file: parts.slice(2).join('/') };
}

/** A Nest module file at the root of the module, or a file the module exposes. */
export function isPublic(entry, file) {
  return (!file.includes('/') && file.endsWith('.module')) || entry.exposes.includes(file);
}

/** Why `from` may not import `to` (both from `locate`), or null when it may. */
export function checkImport(modules, from, to) {
  if (!from || !to || to.layer !== 'modules') return null;
  if (from.layer === 'modules' && from.module !== null && from.module === to.module) return null;
  if (SHARED_LAYERS.has(from.layer)) return { messageId: 'layer', data: { layer: from.layer } };
  const target = entryOf(modules, to.module);
  if (!target) return { messageId: 'unknownModule', data: { module: to.module ?? to.file } };
  if (from.layer === 'modules') {
    const own = entryOf(modules, from.module);
    if (!own) return { messageId: 'unknownModule', data: { module: from.module ?? from.file } };
    if (!own.uses.includes(to.module)) {
      return { messageId: 'undeclared', data: { from: from.module, to: to.module } };
    }
  }
  if (!isPublic(target, to.file)) {
    return { messageId: 'internal', data: { module: to.module, file: to.file } };
  }
  return null;
}

function reachableFrom(modules, start) {
  const found = new Set();
  const queue = [...(entryOf(modules, start)?.uses ?? [])];
  while (queue.length > 0) {
    const next = queue.pop();
    if (found.has(next)) continue;
    found.add(next);
    queue.push(...(entryOf(modules, next)?.uses ?? []));
  }
  return found;
}

/** The groups of modules that depend on each other in a circle, through `uses` (each group sorted). */
export function cyclesIn(modules) {
  const names = Object.keys(modules);
  const reach = new Map(names.map((name) => [name, reachableFrom(modules, name)]));
  const placed = new Set();
  const groups = [];
  for (const name of names) {
    if (placed.has(name)) continue;
    const group = names.filter(
      (other) => other === name || (reach.get(name).has(other) && reach.get(other).has(name)),
    );
    for (const member of group) placed.add(member);
    if (group.length > 1) groups.push(group.sort());
  }
  return groups.sort((a, b) => a[0].localeCompare(b[0]));
}

const NAME_LIST = { type: 'array', items: { type: 'string' }, uniqueItems: true };

export default {
  meta: {
    type: 'problem',
    docs: {
      description: 'Modules import each other only through their public files and declared uses.',
    },
    schema: {
      type: 'array',
      minItems: 1,
      maxItems: 1,
      items: {
        type: 'object',
        properties: {
          srcRoot: { type: 'string' },
          modules: {
            type: 'object',
            additionalProperties: {
              type: 'object',
              properties: { uses: NAME_LIST, exposes: NAME_LIST },
              required: ['uses', 'exposes'],
              additionalProperties: false,
            },
          },
        },
        required: ['srcRoot', 'modules'],
        additionalProperties: false,
      },
    },
    messages: {
      layer:
        '{{layer}}/ is shared by every module and must not import from modules/. Move the code into the module, or move what it needs out of it.',
      unknownModule: "'{{module}}' is not a module listed in apps/api/eslint/modules.mjs.",
      undeclared:
        'The {{from}} module does not list {{to}} in its `uses` (apps/api/eslint/modules.mjs). Add it if the dependency is intended; it must not close a new cycle.',
      internal:
        "'{{file}}' is internal to the {{module}} module. Use a file it exposes, or add '{{file}}' to its `exposes` in apps/api/eslint/modules.mjs.",
    },
  },
  create(context) {
    const [{ srcRoot, modules }] = context.options;
    const from = locate(srcRoot, context.filename);
    if (!from) return {};
    const check = (source) => {
      if (source?.type !== 'Literal' || typeof source.value !== 'string') return;
      if (!source.value.startsWith('.')) return;
      const to = locate(srcRoot, path.resolve(path.dirname(context.filename), source.value));
      const problem = checkImport(modules, from, to);
      if (problem) context.report({ node: source, ...problem });
    };
    return {
      ImportDeclaration: (node) => check(node.source),
      ExportNamedDeclaration: (node) => check(node.source),
      ExportAllDeclaration: (node) => check(node.source),
      ImportExpression: (node) => check(node.source),
      // type X = import('../other/file.js').X
      TSImportType: (node) => check(node.source),
    };
  },
};
