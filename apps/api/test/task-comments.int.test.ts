import {
  MAX_COMMENT_TEXT,
  TASK_ACTIVITY_PAGE,
  mentionToken,
  personalDataExportSchema,
  taskActivityListSchema,
  taskCommentSchema,
  taskListSchema,
  taskPeopleSchema,
  taskSchema,
  type Task,
} from '@intime/contracts';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { testDbUrls } from './db-urls.js';
import { UNKNOWN, errorBody, type Member, type Person } from './support/http-workspace.js';
import {
  acme,
  api,
  asTenant,
  dan,
  eve,
  globex,
  gus,
  hr,
  made as makeProject,
  member,
  mia,
  notesOf,
  onboard,
  ron,
  setUpProjects,
  staffed,
  system,
  today,
} from './support/projects-workspace.js';

const at = (who: Person) => mentionToken(who.employeeId);

describe.skipIf(!testDbUrls())('comments on tasks (real database)', () => {
  setUpProjects();

  let project: { id: string; code: string }; // led by mia, with dan and eve
  let task: Task; // dan has it
  let owner: Member; // an administrator without an employee record

  const newTask = async (body: object = {}, projectId = project.id): Promise<Task> => {
    const res = await hr.agent
      .post(`${api}/projects/${projectId}/tasks`)
      .send({ title: 'Secret title', assigneeEmployeeId: dan.employeeId, ...body });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return taskSchema.parse(res.body);
  };
  const post = (who: Member, text: unknown, taskId = task.id) =>
    who.agent.post(`${api}/tasks/${taskId}/comments`).send({ text });
  const said = async (who: Member, text: string, taskId = task.id) => {
    const res = await post(who, text, taskId);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return taskCommentSchema.parse(res.body);
  };
  const change = (who: Member, commentId: string, text: unknown, taskId = task.id) =>
    who.agent.patch(`${api}/tasks/${taskId}/comments/${commentId}`).send({ text });
  const remove = (who: Member, commentId: string, taskId = task.id) =>
    who.agent.delete(`${api}/tasks/${taskId}/comments/${commentId}`);
  const activity = async (who: Member, taskId = task.id, query: object = {}) => {
    const res = await who.agent.get(`${api}/tasks/${taskId}/activity`).query(query);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return taskActivityListSchema.parse(res.body);
  };
  const people = async (who: Member, taskId = task.id) => {
    const res = await who.agent.get(`${api}/tasks/${taskId}/people`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return taskPeopleSchema.parse(res.body).items.map((person) => person.firstName);
  };
  const move = async (who: Member, status: string, taskId = task.id) => {
    const res = await who.agent.patch(`${api}/tasks/${taskId}`).send({ status });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
  };
  const moves = async (taskId = task.id) =>
    (await activity(hr, taskId)).items.flatMap((item) =>
      item.kind === 'status' ? [`${item.fromStatus}>${item.toStatus}`] : [],
    );
  /** What somebody was told about a task, newest first. */
  const told = async (who: Member, taskId = task.id) =>
    (await notesOf(who))
      .filter((note) => note.params.taskId === taskId && note.type !== 'task.assigned')
      .map((note) => note.type);

  beforeAll(async () => {
    project = await makeProject(hr, { leadEmployeeId: mia.employeeId, status: 'active' });
    for (const who of [dan, eve]) {
      await staffed(hr, project.id, {
        employeeId: who.employeeId,
        allocationPct: 20,
        fromDate: today,
      });
    }
    owner = await member(acme, 'owner@acme.eu', 'admin');
  });
  beforeEach(async () => {
    task = await newTask();
  });

  describe('reading and writing', () => {
    it('everybody who sees the task reads and writes; whoever does not finds nothing', async () => {
      const comment = await said(dan, ' Which browser?\n\nMine works. ');
      expect(comment).toMatchObject({
        kind: 'comment',
        text: 'Which browser?\n\nMine works.',
        author: { id: dan.employeeId, firstName: 'dan' },
        editedAt: null,
        mentions: [],
      });
      for (const who of [mia, eve, hr]) await said(who, `From ${who.email}`);
      expect((await activity(eve)).items.map((item) => item.author?.firstName)).toEqual([
        'hrx',
        'eve',
        'mia',
        'dan',
      ]);

      for (const who of [ron, gus, globex.admin]) {
        for (const res of [
          await who.agent.get(`${api}/tasks/${task.id}/activity`),
          await who.agent.get(`${api}/tasks/${task.id}/people`),
          await post(who, 'x'),
          await change(who, comment.id, 'x'),
          await remove(who, comment.id),
        ]) {
          expect([res.status, errorBody(res).code]).toEqual([404, 'NOT_FOUND']);
        }
      }
      expect((await activity(hr)).items).toHaveLength(4);
    });

    it('an account without an employee record reads, but does not write', async () => {
      await said(dan, 'Hello');
      const list = await activity(owner);
      expect(list).toMatchObject({ canComment: false, items: [{ text: 'Hello' }] });
      expect((await activity(eve)).canComment).toBe(true);
      const res = await post(owner, 'x');
      expect([res.status, errorBody(res).code]).toEqual([403, 'FORBIDDEN']);
    });

    it('refuses empty, too long and unknown input, and unknown or malformed ids', async () => {
      for (const text of ['', ' \n ', 'x'.repeat(MAX_COMMENT_TEXT + 1), 7, undefined]) {
        const res = await post(dan, text);
        expect([res.status, errorBody(res).code]).toEqual([400, 'VALIDATION_FAILED']);
      }
      expect((await post(dan, 'x'.repeat(MAX_COMMENT_TEXT))).status).toBe(201);
      expect((await post(dan, 'x', UNKNOWN)).status).toBe(404);
      expect((await post(dan, 'x', 'nope')).status).toBe(400);
      const res = await dan.agent.get(`${api}/tasks/${task.id}/activity`).query({ before: 'nope' });
      expect(res.status).toBe(400);
    });

    it('somebody who is no longer on the project reads nothing any more', async () => {
      const own = await makeProject(hr, { leadEmployeeId: mia.employeeId, status: 'active' });
      const place = await staffed(hr, own.id, {
        employeeId: gus.employeeId,
        allocationPct: 10,
        fromDate: today,
      });
      const other = await newTask({ assigneeEmployeeId: undefined }, own.id);
      await said(gus, 'I am on it', other.id);
      await said(mia, 'Thanks', other.id);
      expect(await told(gus, other.id)).toEqual(['task.commented']);

      const left = await hr.agent.delete(`${api}/projects/${own.id}/assignments/${place.id}`);
      expect(left.status, JSON.stringify(left.body)).toBe(204);
      expect((await gus.agent.get(`${api}/tasks/${other.id}/activity`)).status).toBe(404);
      expect((await post(gus, 'x', other.id)).status).toBe(404);
      // and hears nothing more about it, although they wrote there
      await hr.agent.post(`${api}/notifications/read-all`);
      await gus.agent.post(`${api}/notifications/read-all`);
      await said(mia, 'Anything new?', other.id);
      expect(await told(gus, other.id)).toEqual(['task.commented']);
    });

    it('gives twenty at a time, newest first, and counts comments only', async () => {
      await move(dan, 'in_progress');
      for (let n = 1; n <= TASK_ACTIVITY_PAGE + 2; n++) await said(dan, `Number ${n}`);
      const first = await activity(eve);
      expect(first.items).toHaveLength(TASK_ACTIVITY_PAGE);
      expect(first.items[0]).toMatchObject({ text: `Number ${TASK_ACTIVITY_PAGE + 2}` });
      const rest = await activity(eve, task.id, { before: first.nextCursor });
      expect(rest.nextCursor).toBeNull();
      expect(rest.items.map((item) => (item.kind === 'comment' ? item.text : item.kind))).toEqual([
        'Number 2',
        'Number 1',
        'status',
      ]);

      const list = taskListSchema.parse(
        (await eve.agent.get(`${api}/tasks`).query({ projectId: project.id, pageSize: 200 })).body,
      );
      expect(list.items.find((item) => item.id === task.id)?.commentCount).toBe(
        TASK_ACTIVITY_PAGE + 2,
      );
      expect((await newTask()).commentCount).toBe(0);
    });
  });

  describe('editing and deleting', () => {
    it('only the author changes a comment, and it says so', async () => {
      const comment = await said(dan, 'Frist');
      for (const who of [eve, mia, hr]) {
        const res = await change(who, comment.id, 'x');
        expect([res.status, errorBody(res).code]).toEqual([403, 'FORBIDDEN']);
      }
      const same = taskCommentSchema.parse((await change(dan, comment.id, 'Frist')).body);
      expect(same.editedAt).toBeNull();
      const res = await change(dan, comment.id, 'First');
      expect(res.status).toBe(200);
      const edited = taskCommentSchema.parse(res.body);
      expect(edited).toMatchObject({ text: 'First', createdAt: comment.createdAt });
      expect(edited.editedAt).not.toBeNull();
      expect((await change(dan, comment.id, '  ')).status).toBe(400);
    });

    it('the author, the project lead, HR and Admin delete; nobody else', async () => {
      const ids: string[] = [];
      for (let n = 0; n < 4; n++) ids.push((await said(dan, `Delete ${n}`)).id);
      const flags = async (who: Member) => {
        const item = (await activity(who)).items[0]!;
        return item.kind === 'comment' ? [item.canEdit, item.canDelete] : null;
      };
      expect(await flags(dan)).toEqual([true, true]);
      expect(await flags(eve)).toEqual([false, false]);
      expect(await flags(mia)).toEqual([false, true]);

      const refused = await remove(eve, ids[0]!);
      expect([refused.status, errorBody(refused).code]).toEqual([403, 'FORBIDDEN']);
      for (const [n, who] of [dan, mia, hr, acme.admin].entries()) {
        expect((await remove(who, ids[n]!)).status).toBe(204);
      }
      expect((await activity(hr)).items).toEqual([]);
      expect((await remove(dan, ids[0]!)).status).toBe(404);

      // only what somebody else removed is in the audit log, without a word of it
      const entries = await system.auditLog.findMany({
        where: { tenantId: acme.tenantId, entityId: task.id, action: 'task.comment_removed' },
        orderBy: { createdAt: 'asc' },
      });
      expect(entries.map((entry) => [entry.actorUserId, entry.after])).toEqual(
        [mia, hr, acme.admin].map((who, n) => [
          who.id,
          { commentId: ids[n + 1], projectId: project.id },
        ]),
      );
    });

    it('finds a comment only through its own task, and never a move', async () => {
      const comment = await said(dan, 'Here');
      const other = await newTask();
      expect((await change(dan, comment.id, 'x', other.id)).status).toBe(404);
      expect((await remove(dan, comment.id, other.id)).status).toBe(404);
      await move(dan, 'review');
      const moved = (await activity(dan)).items[0]!;
      expect(moved.kind).toBe('status');
      expect((await change(dan, moved.id, 'x')).status).toBe(404);
      expect((await remove(hr, moved.id)).status).toBe(404);
    });

    it('goes with its task', async () => {
      await said(dan, 'Gone soon');
      await move(dan, 'done');
      expect((await hr.agent.delete(`${api}/tasks/${task.id}`)).status).toBe(204);
      expect(await system.taskActivity.count({ where: { taskId: task.id } })).toBe(0);
    });
  });

  describe('mentions', () => {
    it('offers the people of the task, without the one who asks', async () => {
      expect(await people(dan)).toEqual(['eve', 'mia']);
      expect(await people(mia)).toEqual(['dan', 'eve']);
      await said(hr, 'I have a question'); // who commented can be answered by name
      expect(await people(dan)).toEqual(['eve', 'hrx', 'mia']);
      expect(await people(acme.admin)).toEqual(['dan', 'eve', 'hrx', 'mia']);
    });

    it('stores the person and answers the name they have now', async () => {
      const comment = await said(dan, `Ask ${at(eve)} or ${at(mia)}, ${at(eve)}!`);
      expect(comment.mentions.map((person) => person.firstName)).toEqual(['eve', 'mia']);
      const renamed = await hr.agent
        .patch(`${api}/employees/${eve.employeeId}`)
        .send({ lastName: 'Newname' });
      expect(renamed.status, JSON.stringify(renamed.body)).toBe(200);
      expect((await activity(mia)).items[0]).toMatchObject({
        mentions: [{ lastName: 'Newname' }, { lastName: 'Test' }],
      });
    });

    it('refuses strangers, unknown ids and people of another workspace, and stores nothing', async () => {
      const foreign = await onboard(globex, 'foreigner');
      for (const text of [`${at(gus)}`, mentionToken(UNKNOWN), `${at(eve)} ${at(foreign)}`]) {
        const res = await post(dan, text);
        expect([res.status, errorBody(res).code]).toEqual([400, 'VALIDATION_FAILED']);
        expect(errorBody(res).details).toEqual([
          expect.objectContaining({ path: 'text', code: 'unknown_employee' }),
        ]);
      }
      expect((await activity(dan)).items).toEqual([]);
    });

    it('somebody who wrote there and can no longer see the task is neither offered nor accepted', async () => {
      const own = await makeProject(hr, { leadEmployeeId: mia.employeeId, status: 'active' });
      const place = await staffed(hr, own.id, {
        employeeId: gus.employeeId,
        allocationPct: 10,
        fromDate: today,
      });
      const other = await newTask({ assigneeEmployeeId: undefined }, own.id);
      await said(gus, 'I am on it', other.id);
      expect(await people(mia, other.id)).toEqual(['gus']);
      const left = await hr.agent.delete(`${api}/projects/${own.id}/assignments/${place.id}`);
      expect(left.status, JSON.stringify(left.body)).toBe(204);
      expect(await people(mia, other.id)).toEqual([]);
      expect(errorBody(await post(mia, at(gus), other.id)).details).toEqual([
        expect.objectContaining({ path: 'text', code: 'unknown_employee' }),
      ]);
      // HR sees every task, so they can still be asked
      await said(hr, 'Let me know', other.id);
      expect(await people(mia, other.id)).toEqual(['hrx']);
    });

    it('editing keeps an old mention of somebody who left, and refuses a new one', async () => {
      const lea = await onboard(acme, 'lea');
      await staffed(hr, project.id, {
        employeeId: lea.employeeId,
        allocationPct: 10,
        fromDate: today,
      });
      const comment = await said(dan, `Ask ${at(lea)}`);
      const gone = await hr.agent
        .post(`${api}/employees/${lea.employeeId}/deactivate`)
        .send({ terminationDate: today });
      expect(gone.status, JSON.stringify(gone.body)).toBe(200);
      expect(await people(dan)).not.toContain('lea');
      const edited = await change(dan, comment.id, `Ask ${at(lea)} please`);
      expect(edited.status).toBe(200);
      expect(edited.body.mentions).toMatchObject([{ firstName: 'lea' }]);
      expect((await post(dan, at(lea))).status).toBe(400);
    });
  });

  describe('who is told', () => {
    it('whoever has the task, the lead and everybody who commented; never the author', async () => {
      await said(dan, 'One');
      expect(await told(mia)).toEqual(['task.commented']);
      expect(await told(dan)).toEqual([]);
      expect(await told(eve)).toEqual([]);

      await said(hr, 'Two');
      expect(await told(dan)).toEqual(['task.commented']);
      expect(await told(hr)).toEqual([]);

      await said(eve, 'Three');
      expect(await told(hr)).toEqual(['task.commented']);
      expect(await told(gus)).toEqual([]);
    });

    it('somebody mentioned gets that instead, never both, and never for their own name', async () => {
      await said(mia, `${at(dan)} and ${at(eve)} and ${at(mia)}`);
      expect(await told(dan)).toEqual(['task.mentioned']);
      expect(await told(eve)).toEqual(['task.mentioned']);
      expect(await told(mia)).toEqual([]);
    });

    it('a new one takes the place of the unread one; a read one and other tasks stay', async () => {
      const other = await newTask();
      await said(eve, 'Other', other.id);
      for (const text of ['One', 'Two', 'Three']) {
        await said(eve, text);
        expect(await told(dan)).toEqual(['task.commented']);
      }
      expect(await told(dan, other.id)).toEqual(['task.commented']);

      await dan.agent.post(`${api}/notifications/read-all`);
      await said(eve, 'Four');
      expect(await told(dan)).toEqual(['task.commented', 'task.commented']);
      await said(eve, `Five ${at(dan)}`); // another type
      await said(eve, 'Six');
      expect((await told(dan)).sort()).toEqual([
        'task.commented',
        'task.commented',
        'task.mentioned',
      ]);
    });

    it('editing tells only people who are new in it', async () => {
      const comment = await said(mia, `${at(dan)}, have a look`);
      for (const who of [dan, eve]) {
        await told(who);
        await who.agent.post(`${api}/notifications/read-all`);
      }
      expect((await change(mia, comment.id, `${at(dan)}, have a good look`)).status).toBe(200);
      expect(await told(dan)).toEqual(['task.mentioned']);
      expect(await told(eve)).toEqual([]);
      const both = `${at(dan)} and ${at(eve)}, have a look`;
      expect((await change(mia, comment.id, both)).status).toBe(200);
      expect(await told(dan)).toEqual(['task.mentioned']);
      expect(await told(eve)).toEqual(['task.mentioned']);
    });

    it('a mention also goes by e-mail, a comment does not; neither says what or who', async () => {
      await said(mia, `Secret words for ${at(eve)}`);
      await told(eve);
      const rows = await system.notification.findMany({
        where: { tenantId: acme.tenantId, params: { path: ['taskId'], equals: task.id } },
        orderBy: { type: 'asc' },
      });
      const byType = (type: string) => rows.filter((row) => row.type === type);
      expect(byType('task.commented').map((row) => [row.recipientUserId, row.emailStatus])).toEqual(
        [[dan.id, 'none']],
      );
      expect(byType('task.mentioned').map((row) => row.recipientUserId)).toEqual([eve.id]);
      expect(byType('task.mentioned')[0]!.emailStatus).not.toBe('none');
      for (const row of rows) {
        expect(row.params).toEqual({
          projectId: project.id,
          taskId: task.id,
          taskKey: task.key,
        });
      }
      const queued = await system.outboxEvent.findMany({ where: { tenantId: acme.tenantId } });
      const log = await system.auditLog.findMany({ where: { tenantId: acme.tenantId } });
      expect(JSON.stringify([queued, log])).not.toMatch(/Secret/);
    });

    it('a given task now says which one it is', async () => {
      const note = (await notesOf(dan)).find(
        (item) => item.type === 'task.assigned' && item.params.taskKey === task.key,
      );
      expect(note?.params).toEqual({ projectId: project.id, taskId: task.id, taskKey: task.key });
    });
  });

  describe('moves', () => {
    const age = (minutes: number) =>
      system.taskActivity.updateMany({
        where: { taskId: task.id },
        data: { createdAt: new Date(Date.now() - minutes * 60_000) },
      });

    it('are written between the comments, and tell nobody', async () => {
      await said(mia, 'Please start');
      await move(dan, 'in_progress');
      await said(dan, 'Started');
      const items = (await activity(eve)).items;
      expect(items.map((item) => item.kind)).toEqual(['comment', 'status', 'comment']);
      expect(items[1]).toMatchObject({
        author: { id: dan.employeeId },
        fromStatus: 'todo',
        toStatus: 'in_progress',
      });
      expect(await system.outboxEvent.count({ where: { type: { contains: 'moved' } } })).toBe(0);
    });

    it('joins quick moves of one person, and a slip leaves nothing', async () => {
      await move(dan, 'in_progress');
      await move(dan, 'review');
      expect(await moves()).toEqual(['todo>review']);
      await move(dan, 'todo');
      expect(await moves()).toEqual([]);
      expect((await activity(dan)).items).toEqual([]);

      await move(dan, 'in_progress');
      await age(6);
      await move(dan, 'todo');
      expect(await moves()).toEqual(['in_progress>todo', 'todo>in_progress']);
    });

    it('keeps the moves of two people apart, and one without a record has no name', async () => {
      await move(dan, 'in_progress');
      await move(mia, 'todo');
      await move(owner, 'review');
      await move(owner, 'todo');
      expect(await moves()).toEqual([
        'review>todo',
        'todo>review',
        'in_progress>todo',
        'todo>in_progress',
      ]);
      expect((await activity(dan)).items.map((item) => item.author?.firstName ?? null)).toEqual([
        null,
        null,
        'mia',
        'dan',
      ]);
    });

    it('writes nothing for the same status, other changes or a refused move', async () => {
      await move(dan, 'todo');
      await hr.agent.patch(`${api}/tasks/${task.id}`).send({ title: 'Other', priority: 'high' });
      expect(
        (await eve.agent.patch(`${api}/tasks/${task.id}`).send({ status: 'done' })).status,
      ).toBe(403);
      expect((await activity(hr)).items).toEqual([]);
    });

    it('simultaneous moves end in the status the last line names', async () => {
      const results = await Promise.all(
        [hr, mia, dan].map((who, n) =>
          who.agent
            .patch(`${api}/tasks/${task.id}`)
            .send({ status: ['in_progress', 'review', 'done'][n] }),
        ),
      );
      expect(results.map((res) => res.status)).toEqual([200, 200, 200]);
      const lines = (await moves()).reverse().map((line) => line.split('>'));
      expect(lines).toHaveLength(3);
      let status = 'todo';
      for (const [from, to] of lines) {
        expect(from).toBe(status);
        status = to!;
      }
      const row = await system.task.findUniqueOrThrow({ where: { id: task.id } });
      expect(row.status).toBe(status);
      expect(row.doneOn !== null).toBe(status === 'done');
    });
  });

  describe('tenant isolation and database rules', () => {
    it('another workspace cannot read, change, delete or add anything', async () => {
      const comment = await said(dan, 'Internal');
      const where = { id: comment.id };
      const inGlobex = <T>(fn: Parameters<typeof asTenant<T>>[1]) => asTenant(globex.tenantId, fn);
      expect(await inGlobex((tx) => tx.taskActivity.findUnique({ where }))).toBeNull();
      expect(await inGlobex((tx) => tx.taskActivity.deleteMany({ where }))).toEqual({ count: 0 });
      expect(
        await inGlobex((tx) => tx.taskActivity.updateMany({ where, data: { body: 'x' } })),
      ).toEqual({ count: 0 });
      for (const tenantId of [acme.tenantId, globex.tenantId]) {
        await expect(
          inGlobex((tx) =>
            tx.taskActivity.create({
              data: {
                tenantId,
                taskId: task.id,
                kind: 'comment',
                authorEmployeeId: dan.employeeId,
                body: 'Smuggled',
              },
            }),
          ),
        ).rejects.toThrow();
      }
      expect((await activity(dan)).items).toHaveLength(1);
    });

    it('each kind has its own fields, also when the application is bypassed', async () => {
      const row = { taskId: task.id, authorEmployeeId: dan.employeeId };
      const comment = { ...row, kind: 'comment', body: 'x' };
      const moved = { ...row, kind: 'status', fromStatus: 'todo', toStatus: 'done' };
      const add = (data: typeof row & { kind: string; [key: string]: unknown }) =>
        asTenant(acme.tenantId, (tx) => tx.taskActivity.create({ data }));
      for (const bad of [
        { ...comment, kind: 'note' },
        { ...comment, body: null },
        { ...comment, body: '' },
        { ...comment, body: 'x'.repeat(MAX_COMMENT_TEXT + 1) },
        { ...comment, authorEmployeeId: null },
        { ...comment, toStatus: 'done' },
        { ...moved, body: 'x' },
        { ...moved, toStatus: null },
        { ...moved, toStatus: 'todo' },
        { ...moved, toStatus: 'gone' },
        { ...moved, editedAt: new Date() },
      ]) {
        await expect(add(bad as never), JSON.stringify(bad)).rejects.toThrow();
      }
      await add(comment);
      await add({ ...moved, authorEmployeeId: null } as never);
    });
  });

  describe('personal data', () => {
    it('is exported with readable names, and gone after the erasure', async () => {
      const max = await onboard(acme, 'max');
      await staffed(hr, project.id, {
        employeeId: max.employeeId,
        allocationPct: 10,
        fromDate: today,
      });
      const own = await newTask({ assigneeEmployeeId: max.employeeId });
      await said(max, `Hi ${at(eve)}, mine alone`, own.id);
      await move(max, 'in_progress', own.id);
      await said(eve, `Thank you ${at(max)}`, own.id);

      const res = await max.agent.get(`${api}/privacy/export`);
      expect(res.status).toBe(200);
      const exported = personalDataExportSchema.parse(JSON.parse(res.text));
      expect(exported.taskActivity).toEqual({
        comments: [
          expect.objectContaining({
            task: own.key,
            text: expect.stringMatching(/^Hi @eve \w+, mine alone$/),
            editedAt: null,
          }),
        ],
        moves: [expect.objectContaining({ task: own.key, from: 'todo', to: 'in_progress' })],
      });

      await hr.agent
        .post(`${api}/employees/${max.employeeId}/deactivate`)
        .send({ terminationDate: today });
      const erased = await hr.agent
        .post(`${api}/privacy/erase/${max.employeeId}`)
        .send({ confirm: true });
      expect(erased.status, JSON.stringify(erased.body)).toBe(204);

      const left = await activity(eve, own.id);
      expect(left.items).toEqual([
        expect.objectContaining({
          kind: 'comment',
          mentions: [{ id: max.employeeId, firstName: '—', lastName: expect.any(String) }],
        }),
        expect.objectContaining({ kind: 'status', author: null, toStatus: 'in_progress' }),
      ]);
      expect(JSON.stringify(left)).not.toContain('max');
      expect(await system.taskActivity.count({ where: { authorEmployeeId: max.employeeId } })).toBe(
        0,
      );
    });
  });
});
