import {
  addDays,
  clientListSchema,
  clientSchema,
  projectDetailSchema,
  projectListSchema,
} from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { testDbUrls } from './db-urls.js';
import { errorBody, UNKNOWN } from './support/http-workspace.js';
import {
  acme,
  api,
  asTenant,
  createClient,
  createProject,
  dan,
  eve,
  globex,
  gus,
  hr,
  listIds,
  made,
  mia,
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

  describe('clients', () => {
    it('are created by HR, listed with their project count, and visible to managers', async () => {
      const res = await createClient(hr, {
        name: ' Initech ',
        contactName: 'Bill Lumbergh',
        contactEmail: 'Bill@Initech.EU',
        notes: ' key account ',
      });
      expect(res.status).toBe(201);
      const client = clientSchema.parse(res.body);
      expect(client).toMatchObject({
        name: 'Initech',
        contactEmail: 'bill@initech.eu',
        notes: 'key account',
        status: 'active',
        projectCount: 0,
      });
      await made(hr, { clientId: client.id });
      for (const who of [hr, mia, acme.admin]) {
        const list = clientListSchema.parse((await who.agent.get(`${api}/clients`)).body);
        expect(list.items.find((c) => c.id === client.id)?.projectCount).toBe(1);
      }
    });

    it('are for managers and above only to read, and for HR and Admin to change', async () => {
      for (const who of [dan, eve]) {
        const res = await who.agent.get(`${api}/clients`);
        expect([res.status, errorBody(res).code]).toEqual([403, 'FORBIDDEN']);
      }
      for (const who of [mia, dan]) {
        const res = await createClient(who, { name: 'Nope' });
        expect([res.status, errorBody(res).code]).toEqual([403, 'FORBIDDEN']);
      }
      expect((await createClient(acme.admin, { name: 'Admin client' })).status).toBe(201);
    });

    it('refuse duplicates (any letter case), bad input and unknown ids', async () => {
      expect((await createClient(hr, { name: 'Duplicate Ltd' })).status).toBe(201);
      const dup = await createClient(hr, { name: 'duplicate LTD' });
      expect([dup.status, errorBody(dup).params]).toEqual([409, { field: 'name' }]);
      for (const body of [
        {},
        { name: ' ' },
        { name: 'x'.repeat(121) },
        { name: 'A', contactEmail: 'nope' },
        { name: 'A', status: 'archived' },
      ]) {
        const res = await createClient(hr, body);
        expect([res.status, errorBody(res).code], JSON.stringify(body)).toEqual([
          400,
          'VALIDATION_FAILED',
        ]);
      }
      expect((await hr.agent.patch(`${api}/clients/${UNKNOWN}`).send({ notes: 'x' })).status).toBe(
        404,
      );
      expect((await hr.agent.patch(`${api}/clients/nope`).send({ notes: 'x' })).status).toBe(400);
    });

    it('can be changed, cleared and archived, and an archived client cannot get new projects', async () => {
      const client = clientSchema.parse(
        (await createClient(hr, { name: 'Archivable', notes: 'x' })).body,
      );
      const changed = await hr.agent
        .patch(`${api}/clients/${client.id}`)
        .send({ notes: ' ', name: 'Archivable 2' });
      expect(clientSchema.parse(changed.body)).toMatchObject({ name: 'Archivable 2', notes: null });
      const clash = await hr.agent.patch(`${api}/clients/${client.id}`).send({ name: 'INITECH' });
      expect([clash.status, errorBody(clash).params]).toEqual([409, { field: 'name' }]);
      const same = await hr.agent
        .patch(`${api}/clients/${client.id}`)
        .send({ name: 'archivable 2' }); // itself, other case
      expect(same.status).toBe(200);
      expect(
        (await hr.agent.patch(`${api}/clients/${client.id}`).send({ status: 'archived' })).status,
      ).toBe(200);
      const res = await createProject(hr, { clientId: client.id });
      expect([res.status, errorBody(res).params]).toEqual([409, { field: 'client' }]);
    });
  });

  describe('creating and changing projects', () => {
    it('are created by HR with every field, the code in capitals and health only when active', async () => {
      const client = clientSchema.parse((await createClient(hr, { name: 'Globex Corp' })).body);
      const project = await made(hr, {
        code: 'web-9',
        name: ' Relaunch ',
        description: ' New site ',
        clientId: client.id,
        status: 'active',
        priority: 'high',
        isBillable: false,
        budgetHours: 120.5,
        startDate: addDays(today, -10),
        endDate: addDays(today, 60),
        leadEmployeeId: mia.employeeId,
      });
      expect(project).toMatchObject({
        code: 'WEB-9',
        name: 'Relaunch',
        description: 'New site',
        client: { id: client.id, name: 'Globex Corp' },
        status: 'active',
        priority: 'high',
        isBillable: false,
        budgetHours: 120.5,
        endDate: addDays(today, 60),
        lead: { id: mia.employeeId, firstName: 'mia' },
        health: 'on_track',
        canEdit: true,
        canStaff: true,
        milestones: [],
        assignments: [],
      });
      const planned = await made(hr, {});
      expect(planned).toMatchObject({
        status: 'planned',
        priority: 'normal',
        isBillable: true,
        health: null,
        client: null,
        lead: null,
      });
    });

    it('refuse duplicate codes, bad input, unknown clients and leads', async () => {
      const first = await made(hr, { code: 'DUP-1' });
      const dup = await createProject(hr, { code: 'dup-1' });
      expect([dup.status, errorBody(dup).params]).toEqual([409, { field: 'code' }]);
      expect(first.code).toBe('DUP-1');
      for (const patch of [
        { code: 'A' },
        { code: 'has space' },
        { name: ' ' },
        { status: 'cancelled' },
        { budgetHours: -1 },
        { endDate: addDays(today, -5) },
        { startDate: 'x' },
        { health: 'on_track' },
      ]) {
        const res = await createProject(hr, patch);
        expect([res.status, errorBody(res).code], JSON.stringify(patch)).toEqual([
          400,
          'VALIDATION_FAILED',
        ]);
      }
      const noClient = await createProject(hr, { clientId: UNKNOWN });
      expect([noClient.status, errorBody(noClient).details?.[0]?.code]).toEqual([
        400,
        'unknown_client',
      ]);
      const noLead = await createProject(hr, { leadEmployeeId: UNKNOWN });
      expect([noLead.status, errorBody(noLead).details?.[0]?.code]).toEqual([
        400,
        'unknown_employee',
      ]);
    });

    it('lets managers create projects they lead themselves, never for somebody else', async () => {
      const own = await made(mia, { leadEmployeeId: undefined });
      expect(own.lead?.id).toBe(mia.employeeId);
      expect(own).toMatchObject({ canEdit: true, canStaff: true });
      const other = await createProject(mia, { leadEmployeeId: ron.employeeId });
      expect([other.status, errorBody(other).code]).toEqual([403, 'FORBIDDEN']);
      const self = await createProject(mia, { leadEmployeeId: mia.employeeId });
      expect(self.status).toBe(201);
    });

    it('cannot be created by employees', async () => {
      const res = await createProject(dan);
      expect([res.status, errorBody(res).code]).toEqual([403, 'FORBIDDEN']);
    });

    it('can be changed by the lead and HR; only HR changes the lead', async () => {
      const project = await made(mia, {});
      const changed = await mia.agent.patch(`${api}/projects/${project.id}`).send({
        name: 'Renamed',
        status: 'active',
        description: ' ',
        endDate: addDays(today, 30),
        budgetHours: 10,
      });
      expect(projectDetailSchema.parse(changed.body)).toMatchObject({
        name: 'Renamed',
        status: 'active',
        description: null,
        endDate: addDays(today, 30),
        budgetHours: 10,
        health: 'on_track',
      });
      const cleared = await mia.agent
        .patch(`${api}/projects/${project.id}`)
        .send({ endDate: null, budgetHours: null });
      expect(projectDetailSchema.parse(cleared.body)).toMatchObject({
        endDate: null,
        budgetHours: null,
      });
      const handOver = await mia.agent
        .patch(`${api}/projects/${project.id}`)
        .send({ leadEmployeeId: ron.employeeId });
      expect([handOver.status, errorBody(handOver).code]).toEqual([403, 'FORBIDDEN']);
      const byHr = await hr.agent
        .patch(`${api}/projects/${project.id}`)
        .send({ leadEmployeeId: ron.employeeId });
      expect(projectDetailSchema.parse(byHr.body).lead?.id).toBe(ron.employeeId);
      // mia no longer leads it: she may still see nothing of it unless her people work on it
      expect((await open(mia, project.id)).status).toBe(404);
      expect(
        (await hr.agent.patch(`${api}/projects/${project.id}`).send({ leadEmployeeId: null }))
          .status,
      ).toBe(200);
    });

    it('refuse bad changes and clashes, and do not touch the project then', async () => {
      const a = await made(hr, { startDate: addDays(today, 5) });
      const b = await made(hr, {});
      const clash = await hr.agent
        .patch(`${api}/projects/${b.id}`)
        .send({ code: a.code.toLowerCase() });
      expect([clash.status, errorBody(clash).params]).toEqual([409, { field: 'code' }]);
      for (const body of [
        {},
        { endDate: addDays(today, 1) },
        { code: '!' },
        { status: 'x' },
        { id: UNKNOWN },
      ]) {
        const res = await hr.agent.patch(`${api}/projects/${a.id}`).send(body);
        expect([res.status, errorBody(res).code], JSON.stringify(body)).toEqual([
          400,
          'VALIDATION_FAILED',
        ]);
      }
      expect((await hr.agent.patch(`${api}/projects/${UNKNOWN}`).send({ name: 'x' })).status).toBe(
        404,
      );
      expect(projectDetailSchema.parse((await open(hr, a.id)).body)).toMatchObject({
        name: 'Website',
        endDate: null,
      });
    });

    it('lets employees see their projects but not change anything', async () => {
      const project = await made(hr, { leadEmployeeId: hr.employeeId });
      await staffed(hr, project.id, {
        employeeId: dan.employeeId,
        allocationPct: 50,
        ...range(0, null),
      });
      for (const res of [
        await dan.agent.patch(`${api}/projects/${project.id}`).send({ name: 'Mine now' }),
        await dan.agent
          .post(`${api}/projects/${project.id}/milestones`)
          .send({ title: 'x', dueDate: today }),
        await staff(dan, project.id, {
          employeeId: dan.employeeId,
          allocationPct: 10,
          ...range(0, null),
        }),
      ]) {
        expect([res.status, errorBody(res).code]).toEqual([403, 'FORBIDDEN']);
      }
      const seen = projectDetailSchema.parse((await open(dan, project.id)).body);
      expect(seen).toMatchObject({ canEdit: false, canStaff: false });
    });
  });

  describe('who sees which projects', () => {
    it('shows employees only the projects they work on, managers also those of their people', async () => {
      const client = clientSchema.parse((await createClient(hr, { name: 'Visibility Inc' })).body);
      const ofDan = await made(hr, { clientId: client.id, leadEmployeeId: hr.employeeId });
      await staffed(hr, ofDan.id, {
        employeeId: dan.employeeId,
        allocationPct: 40,
        ...range(0, null),
      });
      const ofEve = await made(hr, { leadEmployeeId: hr.employeeId });
      await staffed(hr, ofEve.id, {
        employeeId: eve.employeeId,
        allocationPct: 40,
        ...range(0, null),
      });
      const nobody = await made(hr, {});

      const dans = await listIds(dan);
      expect(dans).toContain(ofDan.id);
      expect(dans).not.toContain(ofEve.id);
      expect(dans).not.toContain(nobody.id);
      expect((await open(dan, ofEve.id)).status).toBe(404);
      expect((await open(dan, nobody.id)).status).toBe(404);

      const mias = await listIds(mia); // dan reports to mia
      expect(mias).toContain(ofDan.id);
      expect(mias).not.toContain(ofEve.id);
      expect((await open(mia, ofEve.id)).status).toBe(404);
      expect(await listIds(ron)).not.toContain(ofDan.id);
      expect(await listIds(gus)).not.toContain(ofDan.id);

      const hrs = await listIds(hr);
      for (const id of [ofDan.id, ofEve.id, nobody.id]) expect(hrs).toContain(id);
      expect(await listIds(acme.admin)).toContain(nobody.id);
    });

    it('hides the client from people who may not see clients', async () => {
      const client = clientSchema.parse((await createClient(hr, { name: 'Hidden Client' })).body);
      const project = await made(hr, { clientId: client.id, leadEmployeeId: hr.employeeId });
      await staffed(hr, project.id, {
        employeeId: dan.employeeId,
        allocationPct: 20,
        ...range(0, null),
      });
      expect(projectDetailSchema.parse((await open(dan, project.id)).body).client).toBeNull();
      expect(projectDetailSchema.parse((await open(mia, project.id)).body).client).toMatchObject({
        name: 'Hidden Client',
      });
      expect(projectDetailSchema.parse((await open(hr, project.id)).body).client).toMatchObject({
        name: 'Hidden Client',
      });
      // an employee cannot filter by client either (that would reveal it)
      expect(await listIds(dan, { clientId: client.id })).toContain(project.id);
    });

    it('searches by name or code, filters by status and client, and pages', async () => {
      const needle = `Zebra${Date.now()}`;
      const a = await made(hr, { name: `${needle} alpha`, status: 'active' });
      const b = await made(hr, { name: `${needle} beta`, status: 'paused' });
      await made(hr, { name: 'Percent 100% done', code: 'PCT-1' });
      expect((await listIds(hr, { q: needle })).sort()).toEqual([a.id, b.id].sort());
      expect(await listIds(hr, { q: needle, status: 'paused' })).toEqual([b.id]);
      expect(await listIds(hr, { q: a.code.toLowerCase() })).toEqual([a.id]);
      expect(await listIds(hr, { q: '100%' })).toHaveLength(1); // % is not a wildcard
      expect(await listIds(hr, { q: '%' })).toHaveLength(1);
      const page = await hr.agent.get(`${api}/projects`).query({ q: needle, pageSize: 1, page: 2 });
      expect(projectListSchema.parse(page.body)).toMatchObject({ total: 2, page: 2, pageSize: 1 });
      for (const query of [{ status: 'x' }, { pageSize: 101 }, { clientId: 'nope' }]) {
        const res = await hr.agent.get(`${api}/projects`).query(query);
        expect([res.status, errorBody(res).code]).toEqual([400, 'VALIDATION_FAILED']);
      }
    });
  });

  describe('tenant isolation and database rules', () => {
    it('keeps another workspace away from clients, projects and staffing', async () => {
      const client = clientSchema.parse((await createClient(hr, { name: 'Private client' })).body);
      const project = await made(hr, { clientId: client.id, leadEmployeeId: hr.employeeId });
      const a = await staffed(hr, project.id, {
        employeeId: dan.employeeId,
        allocationPct: 10,
        ...range(0, null),
      });
      const g = globex.admin;
      expect(await listIds(g)).not.toContain(project.id);
      expect(clientListSchema.parse((await g.agent.get(`${api}/clients`)).body).items).toEqual([]);
      for (const res of [
        await open(g, project.id),
        await g.agent.patch(`${api}/projects/${project.id}`).send({ name: 'x' }),
        await staff(g, project.id, {
          employeeId: dan.employeeId,
          allocationPct: 10,
          ...range(0, null),
        }),
        await g.agent.delete(`${api}/projects/${project.id}/assignments/${a.id}`),
        await g.agent
          .post(`${api}/projects/${project.id}/milestones`)
          .send({ title: 'x', dueDate: today }),
        await g.agent.patch(`${api}/clients/${client.id}`).send({ notes: 'x' }),
      ]) {
        expect([res.status, errorBody(res).code]).toEqual([404, 'NOT_FOUND']);
      }
      expect(
        await asTenant(globex.tenantId, (tx) =>
          tx.project.findUnique({ where: { id: project.id } }),
        ),
      ).toBeNull();
      expect(
        await asTenant(globex.tenantId, (tx) =>
          tx.project.deleteMany({ where: { id: project.id } }),
        ),
      ).toEqual({ count: 0 });
      expect(
        await asTenant(globex.tenantId, (tx) =>
          tx.projectAssignment.updateMany({ where: { id: a.id }, data: { allocationPct: 1 } }),
        ),
      ).toEqual({ count: 0 });
      // a global project code can exist in both workspaces
      const g2 = await g.agent
        .post(`${api}/projects`)
        .send({ code: project.code, name: 'Same code', startDate: today });
      expect(g2.status).toBe(201);
      const foreign = await system.employee.findFirstOrThrow({
        where: { tenantId: globex.tenantId },
      });
      await expect(
        system.projectAssignment.create({
          data: {
            tenantId: acme.tenantId,
            projectId: project.id,
            employeeId: foreign.id,
            allocationPct: 10,
            fromDate: new Date(),
          },
        }),
      ).rejects.toThrow(); // an employee of another workspace
      await expect(
        asTenant(globex.tenantId, (tx) =>
          tx.client.create({ data: { tenantId: acme.tenantId, name: 'Smuggled' } }),
        ),
      ).rejects.toThrow();
    });

    it('enforces the rules in the database when the application is bypassed', async () => {
      const project = await made(hr, {});
      const base = {
        tenantId: acme.tenantId,
        projectId: project.id,
        employeeId: gus.employeeId,
        allocationPct: 10,
        fromDate: new Date(`${addDays(today, 300)}T00:00:00Z`),
      };
      const refuse = (promise: Promise<unknown>) => expect(promise).rejects.toThrow();
      await refuse(system.projectAssignment.create({ data: { ...base, allocationPct: 0 } }));
      await refuse(system.projectAssignment.create({ data: { ...base, allocationPct: 101 } }));
      await refuse(
        system.projectAssignment.create({
          data: { ...base, toDate: new Date(`${addDays(today, 299)}T00:00:00Z`) },
        }),
      );
      await refuse(system.projectAssignment.create({ data: { ...base, role: 'x'.repeat(61) } }));
      await system.projectAssignment.create({ data: base });
      await refuse(
        system.projectAssignment.create({
          data: { ...base, fromDate: new Date(`${addDays(today, 305)}T00:00:00Z`) },
        }),
      ); // overlaps the open one
      const p = { tenantId: acme.tenantId, name: 'Rules', startDate: new Date() };
      await refuse(system.project.create({ data: { ...p, code: 'bad code' } }));
      await refuse(system.project.create({ data: { ...p, code: 'OK-1', status: 'cancelled' } }));
      await refuse(system.project.create({ data: { ...p, code: 'OK-2', priority: 'urgent' } }));
      await refuse(system.project.create({ data: { ...p, code: 'OK-3', budgetHours: -1 } }));
      await refuse(
        system.project.create({
          data: { ...p, code: 'OK-4', endDate: new Date(Date.now() - 10 * 86_400_000) },
        }),
      );
      await refuse(system.project.create({ data: { ...p, code: project.code } })); // duplicate code
      await refuse(system.client.create({ data: { tenantId: acme.tenantId, name: 'INITECH' } })); // duplicate name, other case
      await refuse(
        system.client.create({ data: { tenantId: acme.tenantId, name: 'x', status: 'gone' } }),
      );
      const m = { tenantId: acme.tenantId, projectId: project.id, title: 'M', dueDate: new Date() };
      await refuse(system.milestone.create({ data: { ...m, status: 'done' } })); // done without a date
      await refuse(system.milestone.create({ data: { ...m, doneOn: new Date() } })); // a date without done
      await refuse(system.milestone.create({ data: { ...m, title: '' } }));
    });
  });
});
