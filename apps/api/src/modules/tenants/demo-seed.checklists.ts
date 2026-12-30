import {
  addDays,
  checklistDueDate,
  zonedToUtc,
  type ChecklistKind,
  type ChecklistResponsible,
  type DateString,
} from '@intime/contracts';
import { dateIn } from '../../infrastructure/prisma/db-values.js';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';

interface DemoStep {
  title: string;
  description?: string;
  responsible: ChecklistResponsible;
  offsetDays: number;
}

interface DemoTemplate {
  name: string;
  kind: ChecklistKind;
  isDefault: boolean;
  steps: DemoStep[];
}

export const DEMO_TEMPLATES: readonly DemoTemplate[] = [
  {
    name: 'New employee',
    kind: 'onboarding',
    isDefault: true,
    steps: [
      {
        title: 'Prepare laptop and accounts',
        description: 'Email, calendar, chat and the tools of the team.',
        responsible: 'hr',
        offsetDays: -5,
      },
      { title: 'Return the signed contract', responsible: 'employee', offsetDays: -3 },
      { title: 'Set up the desk and access badge', responsible: 'hr', offsetDays: -1 },
      { title: 'Welcome meeting with the team', responsible: 'manager', offsetDays: 0 },
      {
        title: 'Read the employee handbook',
        description: 'Working hours, leave, expenses and who to ask.',
        responsible: 'employee',
        offsetDays: 3,
      },
      {
        title: 'Complete the data protection training',
        responsible: 'employee',
        offsetDays: 7,
      },
      { title: 'Agree on goals for the first 90 days', responsible: 'manager', offsetDays: 10 },
      { title: 'Check in after the first month', responsible: 'manager', offsetDays: 30 },
      { title: 'Probation review', responsible: 'hr', offsetDays: 90 },
    ],
  },
  {
    name: 'Remote employee',
    kind: 'onboarding',
    isDefault: false,
    steps: [
      { title: 'Ship laptop and headset', responsible: 'hr', offsetDays: -7 },
      { title: 'Set up VPN and two-factor sign-in', responsible: 'employee', offsetDays: 0 },
      { title: 'Video call with the team', responsible: 'manager', offsetDays: 1 },
      {
        title: 'Fill in the home workplace check',
        description: 'Desk, chair, light and a stable connection.',
        responsible: 'employee',
        offsetDays: 5,
      },
      { title: 'Plan the first visit to the office', responsible: 'manager', offsetDays: 20 },
    ],
  },
  {
    name: 'Leaving the company',
    kind: 'offboarding',
    isDefault: true,
    steps: [
      { title: 'Confirm the last working day in writing', responsible: 'hr', offsetDays: -20 },
      { title: 'Write the handover plan', responsible: 'employee', offsetDays: -14 },
      {
        title: 'Hand over open tasks and projects',
        description: 'Agree with the manager who takes over what.',
        responsible: 'employee',
        offsetDays: -5,
      },
      { title: 'Exit interview', responsible: 'hr', offsetDays: -3 },
      { title: 'Farewell with the team', responsible: 'manager', offsetDays: -1 },
      { title: 'Return laptop, badge and keys', responsible: 'employee', offsetDays: 0 },
      { title: 'Close accounts and mailbox', responsible: 'hr', offsetDays: 1 },
      { title: 'Send the final documents', responsible: 'hr', offsetDays: 14 },
    ],
  },
];

interface DemoChecklist {
  /** Position in the list of people other than the administrator. */
  person: number;
  template: string;
  /** The first or last working day, in days from today. */
  anchor: number;
  /** How many steps are done, from the first one on. */
  done: number | 'all';
  cancelled?: boolean;
}

/** Every look of the page: late, due soon, just started, nearly finished, done and cancelled. */
export const DEMO_CHECKLISTS: readonly DemoChecklist[] = [
  { person: 0, template: 'New employee', anchor: -8, done: 4 },
  { person: 1, template: 'Remote employee', anchor: 4, done: 1 },
  { person: 2, template: 'New employee', anchor: -75, done: 8 },
  { person: 3, template: 'New employee', anchor: -120, done: 'all' },
  { person: 4, template: 'New employee', anchor: 0, done: 3 },
  { person: 6, template: 'Leaving the company', anchor: -10, done: 2, cancelled: true },
  { person: 7, template: 'Leaving the company', anchor: 16, done: 1 },
  { person: 8, template: 'Leaving the company', anchor: 2, done: 3 },
  { person: 9, template: 'Remote employee', anchor: -45, done: 'all' },
];

/** The steps of a demo checklist with their due dates and the day each was ticked (never today or later). */
export function demoChecklistSteps(
  plan: Pick<DemoChecklist, 'anchor' | 'done'>,
  steps: readonly DemoStep[],
  today: DateString,
) {
  const anchor = addDays(today, plan.anchor);
  const yesterday = addDays(today, -1);
  const done = plan.done === 'all' ? steps.length : plan.done;
  return steps.map((step, position) => {
    const dueDate = checklistDueDate(anchor, step.offsetDays);
    const doneOn = position < done ? (dueDate < yesterday ? dueDate : yesterday) : null;
    return { ...step, position, dueDate, doneOn };
  });
}

/**
 * Templates and checklists for the demo workspace. A template or checklist of the same name is left alone, a default
 * template of the workspace stays the default, and nobody gets a second open checklist of one kind.
 */
export async function seedDemoChecklists(
  tx: TenantTx,
  options: {
    today: DateString;
    zone: string;
    people: readonly { id: string; managerId: string | null }[];
    /** Ticks the steps of the HR group; the other people get the checklists. */
    admin: string | undefined;
  },
): Promise<{ templates: number; checklists: number }> {
  const { today, zone, people, admin } = options;
  const now = new Date();
  const at = (date: DateString, time: string) => zonedToUtc(date, time, zone) ?? now;
  const result = { templates: 0, checklists: 0 };

  const templates = await tx.checklistTemplate.findMany({
    select: { name: true, kind: true, isDefault: true },
  });
  for (const template of DEMO_TEMPLATES) {
    const same = templates.filter((t) => t.kind === template.kind);
    if (same.some((t) => t.name === template.name)) continue;
    const { id: templateId } = await tx.checklistTemplate.create({
      data: {
        name: template.name,
        kind: template.kind,
        isDefault: template.isDefault && !same.some((t) => t.isDefault),
      },
      select: { id: true },
    });
    await tx.checklistTemplateItem.createMany({
      data: template.steps.map((step, position) => ({ ...step, templateId, position })),
    });
    result.templates++;
  }

  const others = people.filter((p) => p.id !== admin);
  const existing = await tx.checklist.findMany({
    select: { employeeId: true, kind: true, name: true, status: true },
  });
  for (const plan of DEMO_CHECKLISTS) {
    const person = others[plan.person];
    const template = DEMO_TEMPLATES.find((t) => t.name === plan.template);
    if (!person || !template) continue;
    const taken = existing.some(
      (c) =>
        c.employeeId === person.id &&
        c.kind === template.kind &&
        (c.name === template.name || c.status === 'open'),
    );
    if (taken) continue;
    const manager = people.some((p) => p.id === person.managerId) ? person.managerId : null;
    const assignee = { employee: person.id, manager, hr: null };
    const steps = demoChecklistSteps(plan, template.steps, today);
    const complete = steps.every((step) => step.doneOn !== null);
    const status = plan.cancelled ? 'cancelled' : complete ? 'done' : 'open';
    const lastDone = steps.reduce<DateString>(
      (d, s) => (s.doneOn && s.doneOn > d ? s.doneOn : d),
      '',
    );
    const anchor = addDays(today, plan.anchor);
    const { id: checklistId } = await tx.checklist.create({
      data: {
        employeeId: person.id,
        kind: template.kind,
        name: template.name,
        anchorDate: dateIn(anchor),
        status,
        completedAt: status === 'done' ? at(lastDone, '10:00') : null,
        cancelledAt: status === 'cancelled' ? at(addDays(today, -1), '15:00') : null,
        createdAt: at(addDays(anchor, -21), '09:00'),
      },
      select: { id: true },
    });
    await tx.checklistItem.createMany({
      data: steps.map((step) => ({
        checklistId,
        title: step.title,
        description: step.description,
        responsible: step.responsible,
        assigneeEmployeeId: assignee[step.responsible],
        dueDate: dateIn(step.dueDate),
        doneAt: step.doneOn ? at(step.doneOn, '10:00') : null,
        doneByEmployeeId: step.doneOn ? (assignee[step.responsible] ?? admin ?? null) : null,
        // Made-up steps remind nobody: the hourly sweep takes them as already announced.
        remindedAt: step.doneOn ? null : now,
        position: step.position,
      })),
    });
    result.checklists++;
  }
  return result;
}
