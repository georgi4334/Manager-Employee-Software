import {
  addDays,
  assignmentSchema,
  milestoneSchema,
  personalDataExportSchema,
  projectDetailSchema,
  projectListSchema,
} from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { testDbUrls } from './db-urls.js';
import { errorBody, UNKNOWN, type Member } from './support/http-workspace.js';
import {
  acme,
  api,
  dan,
  eve,
  gus,
  hr,
  made,
  mia,
  notesOf,
  onboard,
  open,
  range,
  ron,
  setUpProjects,
  staff,
  staffed,
  system,
  today,
} from './support/projects-workspace.js';

describe.skipIf(!testDbUrls())('clients and projects over HTTP (real database)', () => {
  setUpProjects();
  let counter = 0;

  describe('staffing', () => {
    it('is done by the lead, HR and Admin, not by other managers or employees', async () => {
      const project = await made(mia, {});
      const fresh = await onboard(acme, `fresh${++counter}`);
      const a = await staffed(mia, project.id, {
        employeeId: fresh.employeeId,
        role: ' Backend ',
        allocationPct: 50,
        ...range(0, 30),
      });
      expect(a).toMatchObject({
        role: 'Backend',
        allocationPct: 50,
        overAllocated: false,
        employee: { id: fresh.employeeId },
      });
      expect(
        (
          await staff(hr, project.id, {
            employeeId: eve.employeeId,
            allocationPct: 10,
            ...range(0, null),
          })
        ).status,
      ).toBe(201);
      expect(
        (
          await staff(acme.admin, project.id, {
            employeeId: gus.employeeId,
            allocationPct: 10,
            ...range(0, null),
          })
        ).status,
      ).toBe(201);
      const others = await made(hr, { leadEmployeeId: hr.employeeId });
      await staffed(hr, others.id, {
        employeeId: dan.employeeId,
        allocationPct: 10,
        ...range(0, null),
      });
      for (const [who, target] of [
        [ron, project.id],
        [dan, project.id],
        [eve, project.id],
        [mia, others.id], // sees it through dan, but does not lead it
      ] as const) {
        const res = await staff(who, target, {
          employeeId: gus.employeeId,
          allocationPct: 10,
          ...range(0, null),
        });
        expect([404, 403], `${who.id}`).toContain(res.status);
        expect(res.status).not.toBe(201);
      }
      expect(
        errorBody(
          await staff(mia, others.id, {
            employeeId: gus.employeeId,
            allocationPct: 10,
            ...range(0, null),
          }),
        ).code,
      ).toBe('FORBIDDEN');
      expect(
        errorBody(
          await staff(ron, project.id, {
            employeeId: gus.employeeId,
            allocationPct: 10,
            ...range(0, null),
          }),
        ).code,
      ).toBe('NOT_FOUND');
    });

    it('refuses bad allocations, dates, people and projects', async () => {
      const project = await made(hr, {});
      const base = { employeeId: dan.employeeId, allocationPct: 50, ...range(0, null) };
      for (const patch of [
        { allocationPct: 0 },
        { allocationPct: 101 },
        { allocationPct: 33.3 },
        { toDate: addDays(today, -1) },
        { role: 'x'.repeat(61) },
        { employeeId: 'nope' },
        { projectId: UNKNOWN },
      ]) {
        const res = await staff(hr, project.id, { ...base, ...patch });
        expect([res.status, errorBody(res).code], JSON.stringify(patch)).toEqual([
          400,
          'VALIDATION_FAILED',
        ]);
      }
      const unknown = await staff(hr, project.id, { ...base, employeeId: UNKNOWN });
      expect([unknown.status, errorBody(unknown).details?.[0]?.code]).toEqual([
        400,
        'unknown_employee',
      ]);
      expect((await staff(hr, UNKNOWN, base)).status).toBe(404);
    });

    it('refuses the same person twice at the same time, but allows follow-up periods', async () => {
      const project = await made(hr, { leadEmployeeId: hr.employeeId });
      const first = await staffed(hr, project.id, {
        employeeId: gus.employeeId,
        allocationPct: 50,
        ...range(0, 10),
      });
      for (const [from, to] of [
        [5, 15],
        [-5, 0],
        [-5, 20],
        [10, 10],
        [3, 4],
      ] as const) {
        const res = await staff(hr, project.id, {
          employeeId: gus.employeeId,
          allocationPct: 20,
          ...range(from, to),
        });
        expect([res.status, errorBody(res).params], `${from}..${to}`).toEqual([
          409,
          { field: 'overlap' },
        ]);
      }
      const open = await staff(hr, project.id, {
        employeeId: gus.employeeId,
        allocationPct: 20,
        ...range(5, null),
      });
      expect(open.status).toBe(409); // an open end runs into the first period
      expect(
        (
          await staff(hr, project.id, {
            employeeId: gus.employeeId,
            allocationPct: 20,
            ...range(11, 20),
          })
        ).status,
      ).toBe(201);
      expect(
        (
          await staff(hr, project.id, {
            employeeId: gus.employeeId,
            allocationPct: 20,
            ...range(-9, -1),
          })
        ).status,
      ).toBe(201);
      // moving the first period onto the follow-up is refused too
      const move = await hr.agent
        .patch(`${api}/projects/${project.id}/assignments/${first.id}`)
        .send({ toDate: addDays(today, 12) });
      expect([move.status, errorBody(move).params]).toEqual([409, { field: 'overlap' }]);
    });

    it('lets two simultaneous requests through only once', async () => {
      const project = await made(hr, { leadEmployeeId: hr.employeeId });
      const body = { employeeId: eve.employeeId, allocationPct: 30, ...range(40, 50) };
      const results = await Promise.all([
        staff(hr, project.id, body),
        staff(hr, project.id, body),
        staff(hr, project.id, body),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
      expect(await system.projectAssignment.count({ where: { projectId: project.id } })).toBe(1);
    });

    it('flags people planned above 100 % across projects, and clears the flag when that ends', async () => {
      const solo = await onboard(acme, `solo${++counter}`);
      const other = await onboard(acme, `other${++counter}`);
      const a = await made(hr, { leadEmployeeId: hr.employeeId });
      const b = await made(hr, { leadEmployeeId: hr.employeeId });
      const first = await staffed(hr, a.id, {
        employeeId: solo.employeeId,
        allocationPct: 60,
        ...range(100, 130),
      });
      expect(first.overAllocated).toBe(false);
      const second = await staffed(hr, b.id, {
        employeeId: solo.employeeId,
        allocationPct: 60,
        ...range(120, 150),
      });
      expect(second.overAllocated).toBe(true);
      const detailA = projectDetailSchema.parse((await open(hr, a.id)).body);
      expect(detailA.assignments[0]?.overAllocated).toBe(true); // the other project's overlap counts here too
      const edgeOk = await staffed(hr, a.id, {
        employeeId: other.employeeId,
        allocationPct: 100,
        ...range(100, 130),
      });
      expect(edgeOk.overAllocated).toBe(false); // exactly 100 is fine
      // moving the second period away clears both flags
      const moved = await hr.agent
        .patch(`${api}/projects/${b.id}/assignments/${second.id}`)
        .send({ fromDate: addDays(today, 131) });
      expect(assignmentSchema.parse(moved.body).overAllocated).toBe(false);
      expect(
        projectDetailSchema
          .parse((await open(hr, a.id)).body)
          .assignments.every((x) => !x.overAllocated),
      ).toBe(true);
    });

    it('tells the person, except when they staff themselves, and carries only the project', async () => {
      const project = await made(mia, { name: 'Notified project' });
      await staffed(mia, project.id, {
        employeeId: dan.employeeId,
        allocationPct: 10,
        ...range(0, null),
      });
      await staffed(mia, project.id, {
        employeeId: mia.employeeId,
        allocationPct: 10,
        ...range(0, null),
      });
      const forDan = (await notesOf(dan)).filter((n) => n.type === 'project.assigned');
      expect(forDan.find((n) => n.params.projectId === project.id)?.params).toEqual({
        projectId: project.id,
        projectName: 'Notified project',
      });
      expect((await notesOf(mia)).filter((n) => n.type === 'project.assigned')).toEqual([]);
    });

    it('can be changed and removed, and refuses unknown ids and other projects', async () => {
      const project = await made(hr, { leadEmployeeId: hr.employeeId });
      const other = await made(hr, { leadEmployeeId: hr.employeeId });
      const a = await staffed(hr, project.id, {
        employeeId: gus.employeeId,
        allocationPct: 50,
        role: 'Dev',
        ...range(0, 10),
      });
      const changed = await hr.agent
        .patch(`${api}/projects/${project.id}/assignments/${a.id}`)
        .send({ allocationPct: 80, role: ' ', toDate: null });
      expect(assignmentSchema.parse(changed.body)).toMatchObject({
        allocationPct: 80,
        role: null,
        toDate: null,
      });
      for (const body of [
        {},
        { allocationPct: 0 },
        { fromDate: addDays(today, 5), toDate: addDays(today, 1) },
      ]) {
        const res = await hr.agent
          .patch(`${api}/projects/${project.id}/assignments/${a.id}`)
          .send(body);
        expect([res.status, errorBody(res).code], JSON.stringify(body)).toEqual([
          400,
          'VALIDATION_FAILED',
        ]);
      }
      expect(
        (
          await hr.agent
            .patch(`${api}/projects/${other.id}/assignments/${a.id}`)
            .send({ allocationPct: 5 })
        ).status,
      ).toBe(404);
      expect(
        (await hr.agent.delete(`${api}/projects/${other.id}/assignments/${a.id}`)).status,
      ).toBe(404);
      expect(
        (await dan.agent.delete(`${api}/projects/${project.id}/assignments/${a.id}`)).status,
      ).toBe(403); // employees do not hold assignment.manage at all
      expect(
        (await hr.agent.delete(`${api}/projects/${project.id}/assignments/${a.id}`)).status,
      ).toBe(204);
      expect(
        (await hr.agent.delete(`${api}/projects/${project.id}/assignments/${a.id}`)).status,
      ).toBe(404);
    });
  });

  describe('milestones and health', () => {
    it('are added, finished, reopened and removed by whoever manages the project', async () => {
      const project = await made(mia, { status: 'active' });
      const create = await mia.agent
        .post(`${api}/projects/${project.id}/milestones`)
        .send({ title: ' Beta ', dueDate: addDays(today, 10) });
      expect(create.status).toBe(201);
      const m = milestoneSchema.parse(create.body);
      expect(m).toMatchObject({ title: 'Beta', status: 'open', doneOn: null, overdueDays: 0 });
      const done = milestoneSchema.parse(
        (
          await mia.agent
            .patch(`${api}/projects/${project.id}/milestones/${m.id}`)
            .send({ status: 'done' })
        ).body,
      );
      expect(done).toMatchObject({ status: 'done', doneOn: today });
      const again = milestoneSchema.parse(
        (
          await mia.agent
            .patch(`${api}/projects/${project.id}/milestones/${m.id}`)
            .send({ status: 'done' })
        ).body,
      );
      expect(again.doneOn).toBe(today); // finishing twice keeps the date
      const reopened = milestoneSchema.parse(
        (
          await mia.agent
            .patch(`${api}/projects/${project.id}/milestones/${m.id}`)
            .send({ status: 'open', title: 'Beta 2' })
        ).body,
      );
      expect(reopened).toMatchObject({ status: 'open', doneOn: null, title: 'Beta 2' });
      expect(
        (await mia.agent.delete(`${api}/projects/${project.id}/milestones/${m.id}`)).status,
      ).toBe(204);
      expect(
        (await mia.agent.delete(`${api}/projects/${project.id}/milestones/${m.id}`)).status,
      ).toBe(404);
      expect(
        (
          await hr.agent
            .post(`${api}/projects/${project.id}/milestones`)
            .send({ title: 'By HR', dueDate: today })
        ).status,
      ).toBe(201);
    });

    it('refuse bad input, strangers and other projects', async () => {
      const project = await made(mia, {});
      const other = await made(hr, { leadEmployeeId: hr.employeeId });
      const path = `${api}/projects/${project.id}/milestones`;
      for (const body of [
        {},
        { title: ' ', dueDate: today },
        { title: 'x', dueDate: 'soon' },
        { title: 'x', dueDate: today, status: 'done' },
      ]) {
        const res = await mia.agent.post(path).send(body);
        expect([res.status, errorBody(res).code], JSON.stringify(body)).toEqual([
          400,
          'VALIDATION_FAILED',
        ]);
      }
      const m = milestoneSchema.parse(
        (await mia.agent.post(path).send({ title: 'Real', dueDate: today })).body,
      );
      expect((await ron.agent.post(path).send({ title: 'x', dueDate: today })).status).toBe(404);
      expect(
        (
          await mia.agent
            .patch(`${api}/projects/${other.id}/milestones/${m.id}`)
            .send({ title: 'x' })
        ).status,
      ).toBe(404);
      expect((await mia.agent.patch(`${path}/${m.id}`).send({})).status).toBe(400);
      expect((await mia.agent.patch(`${path}/${UNKNOWN}`).send({ title: 'x' })).status).toBe(404);
      await staffed(hr, other.id, {
        employeeId: dan.employeeId,
        allocationPct: 10,
        ...range(0, null),
      });
      const seen = await mia.agent
        .post(`${api}/projects/${other.id}/milestones`)
        .send({ title: 'x', dueDate: today });
      expect([seen.status, errorBody(seen).code]).toEqual([403, 'FORBIDDEN']); // visible through dan, not hers
    });

    it('make an active project at risk, then off track, and a finished milestone no longer counts', async () => {
      const project = await made(hr, {
        status: 'active',
        startDate: addDays(today, -60),
        leadEmployeeId: hr.employeeId,
      });
      const add = async (daysAgo: number) =>
        milestoneSchema.parse(
          (
            await hr.agent
              .post(`${api}/projects/${project.id}/milestones`)
              .send({ title: `M${daysAgo}`, dueDate: addDays(today, -daysAgo) })
          ).body,
        );
      const health = async () =>
        projectDetailSchema.parse((await open(hr, project.id)).body).health;
      expect(await health()).toBe('on_track');
      const m3 = await add(3);
      expect(m3.overdueDays).toBe(3);
      expect(await health()).toBe('at_risk');
      const m9 = await add(9);
      expect(await health()).toBe('off_track');
      const list = projectListSchema.parse(
        (await hr.agent.get(`${api}/projects`).query({ q: project.code })).body,
      );
      expect(list.items[0]?.health).toBe('off_track');
      await hr.agent
        .patch(`${api}/projects/${project.id}/milestones/${m9.id}`)
        .send({ status: 'done' });
      expect(await health()).toBe('at_risk');
      await hr.agent
        .patch(`${api}/projects/${project.id}/milestones/${m3.id}`)
        .send({ status: 'done' });
      expect(await health()).toBe('on_track');
      await hr.agent.patch(`${api}/projects/${project.id}`).send({ endDate: addDays(today, -1) });
      expect(await health()).toBe('off_track'); // the end date passed
      await hr.agent.patch(`${api}/projects/${project.id}`).send({ status: 'paused' });
      expect(await health()).toBeNull();
    });
  });

  describe('leavers, privacy and audit', () => {
    it('ends the staffing of a deactivated employee and frees projects they led', async () => {
      const leaver = await onboard(acme, 'leaver');
      const running = await made(hr, { leadEmployeeId: leaver.employeeId, name: 'Led by leaver' });
      const past = await made(hr, { leadEmployeeId: hr.employeeId });
      const future = await made(hr, { leadEmployeeId: hr.employeeId });
      const futureToo = await made(hr, { leadEmployeeId: hr.employeeId });
      const open = await staffed(hr, running.id, {
        employeeId: leaver.employeeId,
        allocationPct: 50,
        ...range(-20, null),
      });
      const later = await staffed(hr, running.id, {
        employeeId: gus.employeeId,
        allocationPct: 50,
        ...range(-20, null),
      });
      const ended = await staffed(hr, past.id, {
        employeeId: leaver.employeeId,
        allocationPct: 50,
        ...range(-30, -10),
      });
      const planned = await staffed(hr, future.id, {
        employeeId: leaver.employeeId,
        allocationPct: 50,
        ...range(30, 60),
      });
      const ending = await staffed(hr, futureToo.id, {
        employeeId: leaver.employeeId,
        allocationPct: 20,
        ...range(-5, 90),
      });
      const res = await hr.agent
        .post(`${api}/employees/${leaver.employeeId}/deactivate`)
        .send({ terminationDate: today });
      expect(res.status).toBe(200);
      const row = (id: string) => system.projectAssignment.findUnique({ where: { id } });
      expect((await row(open.id))?.toDate?.toISOString().slice(0, 10)).toBe(today);
      expect((await row(ending.id))?.toDate?.toISOString().slice(0, 10)).toBe(today);
      expect((await row(ended.id))?.toDate?.toISOString().slice(0, 10)).toBe(addDays(today, -10)); // already over: untouched
      expect(await row(planned.id)).toBeNull(); // would have started later
      expect((await row(later.id))?.toDate).toBeNull(); // somebody else's staffing is untouched
      expect(projectDetailSchema.parse((await open_(hr, running.id)).body).lead).toBeNull();
    });
    const open_ = (who: Member, id: string) => who.agent.get(`${api}/projects/${id}`);

    it('appears in the data export of the person, with the role', async () => {
      const project = await made(hr, {
        name: 'Exported project',
        code: 'EXP-1',
        leadEmployeeId: eve.employeeId,
      });
      await staffed(hr, project.id, {
        employeeId: dan.employeeId,
        role: 'Tester',
        allocationPct: 25,
        ...range(0, 9),
      });
      const doc = personalDataExportSchema.parse(
        (await dan.agent.get(`${api}/privacy/export`)).body,
      );
      expect(doc.projects.assignments).toContainEqual({
        project: 'Exported project',
        code: 'EXP-1',
        role: 'Tester',
        allocationPct: 25,
        fromDate: today,
        toDate: addDays(today, 9),
      });
      const leads = personalDataExportSchema.parse(
        (await eve.agent.get(`${api}/privacy/export`)).body,
      );
      expect(leads.projects.led).toContain('Exported project');
    });

    it('audits changes with ids and field names, never the text', async () => {
      const secret = 'Confidential codename Phoenix';
      const project = await made(hr, {
        name: secret,
        description: secret,
        leadEmployeeId: hr.employeeId,
      });
      await hr.agent.patch(`${api}/projects/${project.id}`).send({ name: `${secret} v2` });
      await staffed(hr, project.id, {
        employeeId: gus.employeeId,
        role: secret,
        allocationPct: 5,
        ...range(0, null),
      });
      const logs = await system.auditLog.findMany({
        where: { tenantId: acme.tenantId, entityId: project.id },
      });
      expect(logs.map((l) => l.action).sort()).toEqual(['project.created', 'project.updated']);
      const all = await system.auditLog.findMany({
        where: {
          tenantId: acme.tenantId,
          entity: { in: ['project', 'project_assignment', 'client', 'milestone'] },
        },
      });
      expect(JSON.stringify(all)).not.toContain('Phoenix');
    });
  });
});
