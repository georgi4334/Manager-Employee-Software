import {
  checklistItemState,
  checklistReminderDue,
  templateRequestSchema,
  type ChecklistItemState,
} from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { DEMO_CHECKLISTS, DEMO_TEMPLATES, demoChecklistSteps } from './demo-seed.checklists.js';

const today = '2026-12-30';
const templateOf = (name: string) => DEMO_TEMPLATES.find((t) => t.name === name)!;
const stepsOf = (plan: (typeof DEMO_CHECKLISTS)[number]) =>
  demoChecklistSteps(plan, templateOf(plan.template).steps, today);

describe('demo seed: checklists', () => {
  it('has templates the API itself would accept, with one default per kind', () => {
    for (const { steps, ...template } of DEMO_TEMPLATES) {
      expect(templateRequestSchema.safeParse({ ...template, items: steps }).error).toBeUndefined();
    }
    const defaults = DEMO_TEMPLATES.filter((t) => t.isDefault).map((t) => t.kind);
    expect([...defaults].sort()).toEqual(['offboarding', 'onboarding']);
  });

  it('plans one checklist per person, each from a template that exists', () => {
    expect(new Set(DEMO_CHECKLISTS.map((c) => c.person)).size).toBe(DEMO_CHECKLISTS.length);
    for (const plan of DEMO_CHECKLISTS) expect(templateOf(plan.template)).toBeDefined();
  });

  it('counts due dates from the first or last day and never ticks a step today or later', () => {
    const steps = demoChecklistSteps(
      { anchor: 2, done: 2 },
      [
        { title: 'Early', responsible: 'hr', offsetDays: -5 },
        { title: 'Done ahead of its date', responsible: 'manager', offsetDays: 3 },
        { title: 'Open', responsible: 'employee', offsetDays: 3 },
      ],
      today,
    );
    expect(steps.map((s) => [s.position, s.dueDate, s.doneOn])).toEqual([
      [0, '2026-12-27', '2026-12-27'],
      [1, '2027-01-04', '2026-12-29'],
      [2, '2027-01-04', null],
    ]);
  });

  it('ticks every step of a finished checklist', () => {
    const finished = DEMO_CHECKLISTS.filter((c) => c.done === 'all');
    expect(finished.length).toBeGreaterThan(0);
    for (const plan of finished) expect(stepsOf(plan).every((s) => s.doneOn)).toBe(true);
  });

  it('shows every state among the open checklists, and one without anything late', () => {
    const open = DEMO_CHECKLISTS.filter((c) => c.done !== 'all' && !c.cancelled).map((plan) =>
      stepsOf(plan).map((s) =>
        checklistItemState({ dueDate: s.dueDate, done: s.doneOn !== null }, today),
      ),
    );
    expect(new Set(open.flat())).toEqual(
      new Set<ChecklistItemState>(['done', 'overdue', 'due_soon', 'open']),
    );
    expect(open.some((states) => !states.includes('overdue'))).toBe(true);
  });

  it('has steps the reminder sweep would otherwise announce, so the seed must mark them', () => {
    const due = DEMO_CHECKLISTS.flatMap(stepsOf).filter((s) =>
      checklistReminderDue({ dueDate: s.dueDate, done: s.doneOn !== null }, today),
    );
    expect(due.length).toBeGreaterThan(0);
  });
});
