import { taskActivityListSchema, taskSchema } from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { DEMO_TALKS, seedDemoComments } from '../src/modules/tenants/demo-seed.comments.js';
import { testDbUrls } from './db-urls.js';
import {
  acme,
  api,
  asTenant,
  dan,
  eve,
  globex,
  hr,
  made,
  mia,
  setUpProjects,
  staffed,
  system,
  today,
} from './support/projects-workspace.js';

const seed = () => asTenant(acme.tenantId, (tx) => seedDemoComments(tx));

describe.skipIf(!testDbUrls())('demo seed: comments on tasks (real database)', () => {
  setUpProjects();

  const demoTask = async (projectId: string, title: string, body: object = {}) => {
    const res = await hr.agent
      .post(`${api}/projects/${projectId}/tasks`)
      .send({ title, assigneeEmployeeId: dan.employeeId, ...body });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return taskSchema.parse(res.body);
  };
  const open = async (id: string) => ({
    task: taskSchema.parse((await hr.agent.get(`${api}/tasks/${id}`)).body),
    items: taskActivityListSchema.parse((await hr.agent.get(`${api}/tasks/${id}/activity`)).body)
      .items,
  });

  it('adds nothing without the demo tasks', async () => {
    expect(await seed()).toBe(0);
  });

  it('fills the talks with real people, in order, ending in the status of the task', async () => {
    const project = await made(hr, { leadEmployeeId: mia.employeeId, status: 'active' });
    for (const who of [dan, eve]) {
      await staffed(hr, project.id, {
        employeeId: who.employeeId,
        allocationPct: 20,
        fromDate: today,
      });
    }
    const [going, review, done] = DEMO_TALKS;
    const first = await demoTask(project.id, going!.title, { status: 'in_progress' });
    const moved = await demoTask(project.id, review!.title, { status: 'todo' }); // not where the talk ends
    const own = await demoTask(project.id, done!.title, {
      status: 'done',
      assigneeEmployeeId: mia.employeeId, // she leads the project: nobody to talk to
    });
    expect(await seed()).toBe(going!.steps.length + review!.steps.filter((s) => s.text).length);

    const talk = await open(first.id);
    expect(talk.task.description).toBe(going!.description);
    const entries = [...talk.items].reverse();
    expect(entries.map((entry) => entry.author!.firstName)).toEqual([
      'mia',
      'dan',
      'dan',
      'mia',
      'eve',
      'dan',
    ]);
    const times = entries.map((entry) => entry.createdAt);
    expect(times).toEqual([...times].sort());
    expect(entries[1]).toMatchObject({
      kind: 'status',
      fromStatus: 'todo',
      toStatus: 'in_progress',
    });
    expect(entries[5]).toMatchObject({ mentions: [{ firstName: 'eve' }, { firstName: 'mia' }] });
    expect(JSON.stringify(entries)).not.toMatch(/\{(assignee|lead|colleague)\}/);

    expect((await open(moved.id)).items.every((item) => item.kind === 'comment')).toBe(true);
    expect((await open(own.id)).items).toEqual([]);
  });

  it('adds nothing on a second run, tells nobody, and stays in its workspace', async () => {
    expect(await seed()).toBe(0);
    expect(
      await system.outboxEvent.count({
        where: { tenantId: acme.tenantId, type: { in: ['task.commented', 'task.mentioned'] } },
      }),
    ).toBe(0);
    expect(await system.taskActivity.count({ where: { tenantId: globex.tenantId } })).toBe(0);
  });
});
