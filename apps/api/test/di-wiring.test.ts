import { readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PARAMTYPES_METADATA, SELF_DECLARED_DEPS_METADATA } from '@nestjs/common/constants';
import { ModulesContainer } from '@nestjs/core';
import type { InstanceWrapper } from '@nestjs/core/injector/instance-wrapper.js';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MODULES } from '../eslint/modules.mjs';
import { EmployeeLifecycle } from '../src/common/lifecycle/employee-lifecycle.js';
import { WorkspaceLifecycle } from '../src/common/lifecycle/workspace-lifecycle.js';
import { SweepRegistry } from '../src/modules/notifications/sweep.js';
import { createTestApp } from './helpers.js';

const modulesDir = path.resolve(import.meta.dirname, '../src/modules');

/** Each Nest module class of `src/modules/<name>/*.module.ts`, with its folder. */
async function featureModules(): Promise<Map<unknown, string>> {
  const classes = new Map<unknown, string>();
  for (const name of readdirSync(modulesDir)) {
    for (const file of readdirSync(path.join(modulesDir, name))) {
      if (!file.endsWith('.module.ts')) continue;
      const exported = (await import(
        pathToFileURL(path.join(modulesDir, name, file)).href
      )) as Record<string, unknown>;
      for (const value of Object.values(exported)) {
        if (typeof value === 'function') classes.set(value, name);
      }
    }
  }
  return classes;
}

/** What a provider or controller asks the injector for: constructor parameters, `@Inject` tokens, factory inputs. */
function dependencies(wrapper: InstanceWrapper): unknown[] {
  if (wrapper.inject) {
    return wrapper.inject.map((dep) =>
      typeof dep === 'object' && dep !== null && 'token' in dep ? dep.token : dep,
    );
  }
  const type = wrapper.metatype;
  if (typeof type !== 'function' || wrapper.isFactory) return [];
  const params = [...((Reflect.getMetadata(PARAMTYPES_METADATA, type) as unknown[]) ?? [])];
  const declared =
    (Reflect.getMetadata(SELF_DECLARED_DEPS_METADATA, type) as
      { index: number; param: unknown }[] | undefined) ?? [];
  for (const { index, param } of declared) params[index] = param;
  return params;
}

/**
 * The module map (docs/adr/0047-module-boundaries.md) at runtime: lint sees imports in the source, this sees what Nest
 * wires. A global module, a token or a factory can reach another module without a file import that lint would flag.
 */
describe('dependency injection matches the module map', () => {
  let app: NestExpressApplication;
  let folders: Map<unknown, string>;
  const wired: { name: string; imports: string[]; injects: string[]; global: boolean }[] = [];

  beforeAll(async () => {
    app = await createTestApp({ prisma: { $queryRaw: vi.fn(), $disconnect: vi.fn() } });
    folders = await featureModules();
    const container = app.get(ModulesContainer);

    // Which feature module provides a token.
    const owner = new Map<unknown, string>();
    for (const module of container.values()) {
      const name = folders.get(module.metatype);
      if (!name) continue;
      for (const token of module.providers.keys()) {
        if (token !== module.metatype) owner.set(token, name);
      }
    }
    for (const module of container.values()) {
      const name = folders.get(module.metatype);
      if (!name) continue;
      // Nest adds the global modules to every module's imports; what is used from them shows up in `injects`.
      const imports = [...module.imports]
        .filter((imported) => !imported.isGlobal)
        .map((imported) => folders.get(imported.metatype))
        .filter((other): other is string => other !== undefined && other !== name);
      const injects = [...module.providers.values(), ...module.controllers.values()]
        .flatMap(dependencies)
        .map((token) => owner.get(token))
        .filter((other): other is string => other !== undefined && other !== name);
      wired.push({ name, imports, injects, global: module.isGlobal });
    }
  });

  afterAll(async () => {
    await app.close();
  });

  it('wires every module folder into the application', () => {
    expect([...new Set(wired.map((m) => m.name))].sort()).toEqual(Object.keys(MODULES).sort());
  });

  it("imports and injects only modules from the module's uses", () => {
    const problems: string[] = [];
    for (const { name, imports, injects } of wired) {
      const uses: readonly string[] = MODULES[name]?.uses ?? [];
      for (const other of new Set(imports)) {
        if (!uses.includes(other)) problems.push(`${name} imports the Nest module of ${other}`);
      }
      for (const other of new Set(injects)) {
        if (!uses.includes(other)) problems.push(`${name} injects a provider of ${other}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('keeps the global modules to the known few, since they skip the imports list', () => {
    const globals = [...new Set(wired.filter((m) => m.global).map((m) => m.name))].sort();
    expect(globals).toEqual(['audit', 'notifications', 'roles']);
  });

  it('runs the registrations: every sweep step, sweep job and employee hook is there', () => {
    const sweep = app.get(SweepRegistry);
    expect(sweep.list().map((step) => step.name)).toEqual(
      expect.arrayContaining([
        'autoCheckouts',
        'attendance',
        'timers',
        'events',
        'checklists',
        'meetingSeries',
        'meetings',
        'signIns',
        'requests',
        'plannedDays',
      ]),
    );
    expect(sweep.list()).toHaveLength(10);
    // Attendance closes auto check-outs before it reminds about open records (ADR 0009).
    const names = sweep.list().map((step) => step.name);
    expect(names.indexOf('autoCheckouts')).toBeLessThan(names.indexOf('attendance'));
    expect(sweep.listJobs().map((job) => job.name)).toEqual(['erased', 'backups']);
    expect([...app.get(EmployeeLifecycle).names()].sort()).toEqual([
      'calendar-link',
      'checklists',
      'goals',
      'leave',
      'one-on-ones',
      'projects',
      'requests',
      'team-week',
      'time',
    ]);
    expect(app.get(WorkspaceLifecycle).names()).toEqual(['one-on-ones']);
  });
});
