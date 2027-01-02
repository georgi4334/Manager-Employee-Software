import { mentionToken, type TaskStatus } from '@intime/contracts';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';

type Role = 'assignee' | 'lead' | 'colleague';

interface DemoStep {
  who: Role;
  hoursAgo: number;
  /** A comment; `{assignee}`, `{lead}` and `{colleague}` become mentions. */
  text?: string;
  edited?: boolean;
  /** A move to this status instead. The last one is the status the demo task has. */
  to?: TaskStatus;
}
interface DemoTalk {
  title: string;
  description: string;
  steps: readonly DemoStep[];
}

/** Talks on three of the demo tasks: one that is going on, one in review and one that is done. */
export const DEMO_TALKS: readonly DemoTalk[] = [
  {
    title: 'Design the onboarding screens',
    description:
      'Three screens for new people: welcome, profile and first steps.\n\n' +
      'The texts are ready: https://docs.example.com/onboarding\n' +
      'Please keep it short, most people open it on a phone.',
    steps: [
      { who: 'lead', hoursAgo: 50, text: 'The texts are ready. {assignee}, can you start today?' },
      { who: 'assignee', hoursAgo: 47, to: 'in_progress' },
      {
        who: 'assignee',
        hoursAgo: 46,
        text: 'Yes, I have just started. Should the step with the photo be optional?',
      },
      { who: 'lead', hoursAgo: 45, text: 'Yes, please. Many people do not want to add one.' },
      {
        who: 'colleague',
        hoursAgo: 20,
        text: 'The old app had a similar screen, maybe it helps: https://example.com/old-welcome',
        edited: true,
      },
      {
        who: 'assignee',
        hoursAgo: 3,
        text: 'Thank you {colleague}, it does!\n\n{lead}, two screens are done. The last one follows tomorrow.',
      },
    ],
  },
  {
    title: 'Add search to the product list',
    description: 'People should find a product by its name or its number.',
    steps: [
      { who: 'assignee', hoursAgo: 99, to: 'in_progress' },
      { who: 'assignee', hoursAgo: 52, text: 'It works for names. Numbers are next.' },
      { who: 'assignee', hoursAgo: 27, to: 'review' },
      {
        who: 'lead',
        hoursAgo: 5,
        text: 'Very fast, I like it. {assignee}, can it also find a number without the dashes?',
      },
    ],
  },
  {
    title: 'Load test the checkout',
    description: 'How many orders at the same time before it gets slow?',
    steps: [
      { who: 'assignee', hoursAgo: 200, to: 'in_progress' },
      { who: 'assignee', hoursAgo: 150, text: '400 orders a minute, then the payment page waits.' },
      { who: 'lead', hoursAgo: 148, text: 'That is four times our best day. Good enough for now.' },
      { who: 'assignee', hoursAgo: 147, to: 'done' },
    ],
  },
];

/**
 * Comments and moves for the demo workspace (docs/adr/0053-comments-on-tasks.md). Each talk goes on the first task of that
 * title which somebody else than the project lead has and nobody has written on yet, so a second run adds nothing twice.
 */
export async function seedDemoComments(tx: TenantTx, now = new Date()): Promise<number> {
  let added = 0;
  for (const talk of DEMO_TALKS) {
    const tasks = await tx.task.findMany({
      where: { title: talk.title, assigneeEmployeeId: { not: null } },
      select: {
        id: true,
        status: true,
        description: true,
        assigneeEmployeeId: true,
        project: {
          select: {
            leadEmployeeId: true,
            assignments: {
              where: { employee: { status: 'active' } },
              select: { employeeId: true },
              orderBy: { id: 'asc' },
            },
          },
        },
        _count: { select: { activity: true } },
      },
      orderBy: [{ project: { code: 'asc' } }, { number: 'asc' }],
    });
    if (tasks.some((task) => task._count.activity > 0)) continue;
    const task = tasks.find(
      ({ project, assigneeEmployeeId }) =>
        project.leadEmployeeId !== null && project.leadEmployeeId !== assigneeEmployeeId,
    );
    if (!task) continue;

    const assignee = task.assigneeEmployeeId!;
    const lead = task.project.leadEmployeeId!;
    const colleague = task.project.assignments
      .map((assignment) => assignment.employeeId)
      .find((id) => id !== assignee && id !== lead);
    const people: Record<Role, string> = { assignee, lead, colleague: colleague ?? lead };
    const readable = (text: string) =>
      text.replace(/\{(assignee|lead|colleague)\}/g, (_, role: Role) => mentionToken(people[role]));
    // Somebody may have moved the task by hand: a history that ends elsewhere would be wrong.
    const withMoves = talk.steps.findLast((step) => step.to)?.to === task.status;

    let status: TaskStatus = 'todo';
    for (const step of talk.steps) {
      if (step.to && !withMoves) continue;
      const createdAt = new Date(now.getTime() - step.hoursAgo * 3_600_000);
      await tx.taskActivity.create({
        data: {
          taskId: task.id,
          authorEmployeeId: people[step.who],
          createdAt,
          ...(step.to
            ? { kind: 'status', fromStatus: status, toStatus: step.to }
            : {
                kind: 'comment',
                body: readable(step.text!),
                editedAt: step.edited ? new Date(createdAt.getTime() + 120_000) : null,
              }),
        },
      });
      if (step.to) status = step.to;
      added++;
    }
    if (task.description === null) {
      await tx.task.update({ where: { id: task.id }, data: { description: talk.description } });
    }
  }
  return added;
}
