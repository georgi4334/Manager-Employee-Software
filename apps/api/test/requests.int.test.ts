import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  MAX_REQUEST_KINDS,
  personalDataExportSchema,
  requestItemSchema,
  requestKindListSchema,
  requestKindSchema,
  requestListSchema,
  requestOptionListSchema,
  todayIn,
  type RequestItem,
  type RequestKind,
} from '@intime/contracts';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SystemPrismaService } from '../src/infrastructure/prisma/system-prisma.service.js';
import { TenantContext, type TenantTx } from '../src/infrastructure/tenancy/tenant-context.js';
import { TenantDb } from '../src/infrastructure/tenancy/tenant-db.service.js';
import { OutboxWorker } from '../src/modules/notifications/delivery/outbox-worker.service.js';
import { RemindersService } from '../src/modules/notifications/delivery/reminders.service.js';
import { DEMO_REQUESTS, seedDemoRequests } from '../src/modules/tenants/demo-seed.requests.js';
import { testDbUrls } from './db-urls.js';
import { createTestApp, testEnv } from './helpers.js';
import {
  errorBody,
  httpWorkspaceHelpers,
  UNKNOWN,
  type Member,
  type Person,
  type Workspace,
} from './support/http-workspace.js';

const urls = testDbUrls();
const api = '/api/v1/requests';
const today = todayIn('Europe/Sofia');

describe.skipIf(!urls)('simple requests over HTTP (real database)', () => {
  const env = testEnv({
    DATABASE_URL: urls?.app,
    SYSTEM_DATABASE_URL: urls?.system,
    TRUST_PROXY: 'true',
  });
  let app: NestExpressApplication;
  let system: SystemPrismaService;
  const { workspace, onboard } = httpWorkspaceHelpers(() => app);

  let acme: Workspace;
  let globex: Workspace;
  let hr: Person;
  let hanna: Person; // the second one in HR
  let mia: Person; // manager of dan and eve
  let ron: Person; // manager of nobody
  let dan: Person;
  let eve: Person;
  let gus: Person; // no manager
  let kinds: Record<'equipment' | 'access' | 'certificate', RequestKind>;

  const reportTo = async (who: Person, manager: Person | null) => {
    const res = await acme.admin.agent
      .put(`/api/v1/org/employees/${who.employeeId}/assignment`)
      .send({ managerId: manager?.employeeId ?? null, departmentId: null });
    expect(res.status).toBe(204);
  };
  const deactivate = async (who: Person) => {
    const res = await acme.admin.agent
      .post(`/api/v1/employees/${who.employeeId}/deactivate`)
      .send({ terminationDate: today });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
  };
  const allKinds = async (who: Member = hr) => {
    const res = await who.agent.get(`${api}/kinds`);
    expect(res.status).toBe(200);
    return requestKindListSchema.parse(res.body).items;
  };
  const newKind = async (body: object) => {
    const res = await hr.agent.post(`${api}/kinds`).send(body);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return requestKindSchema.parse(res.body);
  };
  const putKind = (who: Member, kind: RequestKind, body: object) =>
    who.agent.put(`${api}/kinds/${kind.id}`).send({
      name: kind.name,
      isActive: kind.isActive,
      handler: kind.handler,
      handlerEmployeeId: kind.handlerEmployee?.id ?? null,
      ...body,
    });
  const send = (who: Member, kind: RequestKind, body = 'A monitor, please') =>
    who.agent.post(api).send({ kindId: kind.id, body });
  const sent = async (who: Member, kind: RequestKind, body?: string): Promise<RequestItem> => {
    const res = await send(who, kind, body);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return requestItemSchema.parse(res.body);
  };
  const act = (who: Member, id: string, step: 'withdraw' | 'decide' | 'done', body = {}) =>
    who.agent.post(`${api}/${id}/${step}`).send(body);
  const approve = (who: Member, id: string, body = {}) =>
    act(who, id, 'decide', { decision: 'approved', ...body });
  const decline = (who: Member, id: string, answer: string | null = 'Not this year') =>
    act(who, id, 'decide', { decision: 'declined', answer });
  const listOf = async (who: Member, box: 'mine' | 'handle', query = {}) => {
    const res = await who.agent.get(api).query({ box, pageSize: 100, ...query });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return requestListSchema.parse(res.body);
  };
  const ids = async (who: Member, box: 'mine' | 'handle') =>
    (await listOf(who, box)).items.map((item) => item.id);
  const notesOf = async (who: Member, type: string) => {
    await app.get(OutboxWorker).runOnce();
    const res = await who.agent.get('/api/v1/notifications').query({ limit: 50 });
    return (res.body.items as { type: string; params: Record<string, unknown> }[])
      .filter((note) => note.type === type)
      .map((note) => note.params);
  };
  const asTenant = <T>(tenantId: string, run: (tx: TenantTx) => Promise<T>) =>
    app.get(TenantContext).run(tenantId, () => app.get(TenantDb).tx(run));

  beforeAll(async () => {
    app = await createTestApp({ env });
    system = app.get(SystemPrismaService);
    acme = await workspace('acme');
    globex = await workspace('globex');
    hr = await onboard(acme, 'hrx', 'hr');
    hanna = await onboard(acme, 'hanna', 'hr');
    mia = await onboard(acme, 'mia', 'manager');
    ron = await onboard(acme, 'ron', 'manager');
    dan = await onboard(acme, 'dan');
    eve = await onboard(acme, 'eve');
    gus = await onboard(acme, 'gus');
    await reportTo(dan, mia);
    await reportTo(eve, mia);
    const list = await allKinds();
    kinds = Object.fromEntries(list.map((k) => [k.key, k])) as typeof kinds;
  });
  afterAll(async () => {
    await system.tenant.deleteMany();
    await app.close();
  });

  // ---------------------------------------------------------------------------------------------
  describe('kinds', () => {
    it('starts a workspace with three, without a name so they are translated', async () => {
      expect((await allKinds(globex.admin)).map((k) => [k.key, k.name, k.handler])).toEqual([
        ['equipment', null, 'manager'],
        ['access', null, 'manager'],
        ['certificate', null, 'hr'],
      ]);
    });

    it('gives workspaces from before the feature theirs, also as an ordinary owner of the tables', async () => {
      const file = new URL(
        '../prisma/migrations/20270102160000_request_kinds_backfill/migration.sql',
        import.meta.url,
      );
      const sql = readFileSync(file, 'utf8').replace(/^(BEGIN|COMMIT);$/gm, '');
      const owner = new pg.Client({ connectionString: urls!.owner });
      await owner.connect();
      try {
        // Everything here is rolled back.
        await owner.query(`
          BEGIN;
          CREATE ROLE intime_plain_owner NOLOGIN NOSUPERUSER NOBYPASSRLS;
          GRANT ALL ON SCHEMA public TO intime_plain_owner;
          ALTER TABLE tenant OWNER TO intime_plain_owner;
          ALTER TABLE request_kind OWNER TO intime_plain_owner;`);
        const count = async (tenantId: string) =>
          (
            await owner.query<{ key: string; handler: string }>(
              'SELECT key, handler FROM request_kind WHERE tenant_id = $1 ORDER BY key',
              [tenantId],
            )
          ).rows;
        const before = await count(acme.tenantId);
        await owner.query('DELETE FROM request_kind WHERE tenant_id = $1', [globex.tenantId]);
        await owner.query(`SET LOCAL ROLE intime_plain_owner; ${sql}; RESET ROLE;`);
        expect(await count(globex.tenantId)).toEqual([
          { key: 'access', handler: 'manager' },
          { key: 'certificate', handler: 'hr' },
          { key: 'equipment', handler: 'manager' },
        ]);
        expect(await count(acme.tenantId)).toEqual(before);
        const { rows } = await owner.query(
          `SELECT relname FROM pg_class WHERE relname IN ('tenant', 'request_kind') AND relforcerowsecurity`,
        );
        expect(rows).toHaveLength(2);
      } finally {
        await owner.query('ROLLBACK');
        await owner.end();
      }
    });

    it('lets HR add, rename, switch off and hand over a kind, and audits the fields only', async () => {
      const kind = await newKind({ name: ' Parking ', handler: 'hr' });
      expect(kind).toMatchObject({ key: null, name: 'Parking', isActive: true });
      const res = await putKind(hr, kind, {
        name: 'Parking space',
        handler: 'person',
        handlerEmployeeId: gus.employeeId,
        isActive: false,
      });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      expect(res.body).toMatchObject({
        name: 'Parking space',
        handler: 'person',
        handlerEmployee: { id: gus.employeeId },
        isActive: false,
      });
      // the same again changes nothing and is not audited
      expect((await putKind(hr, res.body as RequestKind, {})).status).toBe(200);
      const log = await system.auditLog.findMany({
        where: { entityId: kind.id },
        orderBy: { createdAt: 'asc' },
      });
      expect(log.map((entry) => [entry.action, entry.after])).toEqual([
        ['request_kind.created', null],
        ['request_kind.updated', { fields: ['name', 'handler', 'handlerEmployeeId', 'isActive'] }],
      ]);
      expect(JSON.stringify(log)).not.toMatch(/Parking/);
    });

    it('gives a built-in kind a name and its translated one back', async () => {
      expect((await putKind(hr, kinds.access, { name: 'Keys' })).body.name).toBe('Keys');
      expect((await putKind(hr, kinds.access, { name: '' })).body.name).toBeNull();
      const own = await newKind({ name: 'Flowers', handler: 'hr' });
      const res = await putKind(hr, own, { name: '' });
      expect(res.status).toBe(400);
      expect(errorBody(res).details?.[0]).toMatchObject({ path: 'name', code: 'required' });
    });

    it('refuses a taken name, whatever the case, and a person who cannot take care of it', async () => {
      await newKind({ name: 'Ключове', handler: 'hr' });
      const again = await hr.agent.post(`${api}/kinds`).send({ name: 'КЛЮЧОВЕ', handler: 'hr' });
      expect(again.status).toBe(409);
      expect(errorBody(again).params).toEqual({ field: 'name' });
      const taken = await putKind(hr, kinds.access, { name: 'ключове' });
      expect(taken.status).toBe(409);

      const foreign = await system.employee.findFirstOrThrow({
        where: { tenantId: globex.tenantId },
      });
      const noAccount = await hr.agent
        .post('/api/v1/employees')
        .send({ firstName: 'Nora', lastName: 'Paper', employmentType: 'full_time' });
      for (const handlerEmployeeId of [UNKNOWN, foreign.id, noAccount.body.id as string]) {
        const res = await hr.agent
          .post(`${api}/kinds`)
          .send({ name: 'Keys', handler: 'person', handlerEmployeeId });
        expect(res.status).toBe(400);
        expect(errorBody(res).details?.[0]?.code).toBe('unknown_employee');
      }
      expect(
        (await hr.agent.post(`${api}/kinds`).send({ name: 'Keys', handler: 'person' })).status,
      ).toBe(400);
    });

    it('is for HR and administrators only', async () => {
      for (const who of [dan, mia]) {
        expect((await who.agent.get(`${api}/kinds`)).status).toBe(403);
        expect(
          (await who.agent.post(`${api}/kinds`).send({ name: 'X', handler: 'hr' })).status,
        ).toBe(403);
        expect((await putKind(who, kinds.access, { isActive: false })).status).toBe(403);
      }
      expect((await putKind(globex.admin, kinds.access, { isActive: false })).status).toBe(404);
    });

    it('stops at the limit', async () => {
      const before = await allKinds(globex.admin);
      await system.requestKind.createMany({
        data: Array.from({ length: MAX_REQUEST_KINDS - before.length }, (_, n) => ({
          tenantId: globex.tenantId,
          name: `Kind ${n}`,
          handler: 'hr',
        })),
      });
      const res = await globex.admin.agent
        .post(`${api}/kinds`)
        .send({ name: 'One more', handler: 'hr' });
      expect(res.status).toBe(409);
      expect(errorBody(res).params).toEqual({ field: 'limit' });
    });
  });

  // ---------------------------------------------------------------------------------------------
  describe('sending', () => {
    it('says beforehand who takes care of each kind, and sends it there', async () => {
      const off = await newKind({ name: 'Old things', handler: 'hr' });
      await putKind(hr, off, { isActive: false });
      const res = await dan.agent.get(`${api}/options`);
      expect(res.status).toBe(200);
      const options = requestOptionListSchema.parse(res.body).items;
      expect(options.slice(0, 3).map((o) => [o.key, o.goesTo?.id ?? null])).toEqual([
        ['equipment', mia.employeeId],
        ['access', mia.employeeId],
        ['certificate', null],
      ]);
      expect(options.map((o) => o.name)).not.toContain('Old things');

      const item = await sent(dan, kinds.equipment, '  A monitor ');
      expect(item).toMatchObject({
        kind: { key: 'equipment' },
        employee: { id: dan.employeeId },
        handler: { id: mia.employeeId },
        body: 'A monitor',
        status: 'waiting',
        answer: null,
        canWithdraw: true,
        canDecide: false,
        canFinish: false,
      });
      expect((await sent(dan, kinds.certificate)).handler).toBeNull();
      expect((await send(dan, { ...off, id: off.id })).status).toBe(400);
    });

    it('goes to HR without a manager, for oneself, and when the manager cannot sign in', async () => {
      expect((await sent(gus, kinds.equipment)).handler).toBeNull();
      const forGus = await newKind({
        name: 'Access card',
        handler: 'person',
        handlerEmployeeId: gus.employeeId,
      });
      expect((await sent(gus, forGus)).handler).toBeNull();
      expect((await sent(dan, forGus)).handler?.id).toBe(gus.employeeId);

      const ina = await onboard(acme, 'ina', 'manager');
      const pia = await onboard(acme, 'pia');
      await reportTo(pia, ina);
      await system.user.update({ where: { id: ina.id }, data: { status: 'disabled' } });
      expect((await sent(pia, kinds.equipment)).handler).toBeNull();
    });

    it('refuses an unknown or foreign kind and an empty or long text', async () => {
      const [foreign] = await allKinds(globex.admin);
      for (const kindId of [UNKNOWN, foreign!.id]) {
        const res = await dan.agent.post(api).send({ kindId, body: 'x' });
        expect(res.status).toBe(400);
        expect(errorBody(res).details?.[0]?.code).toBe('unknown_kind');
      }
      expect((await send(dan, kinds.access, '  ')).status).toBe(400);
      expect((await send(dan, kinds.access, 'x'.repeat(501))).status).toBe(400);
    });

    it('needs the permission to send, not to see what was sent', async () => {
      const role = await acme.admin.agent
        .post('/api/v1/roles')
        .send({ name: 'Reader', grants: [{ code: 'employee.view_directory', scope: 'all' }] });
      expect(role.status, JSON.stringify(role.body)).toBe(201);
      const rea = await onboard(acme, 'rea');
      const mine = await sent(rea, kinds.certificate);
      await acme.admin.agent
        .put(`/api/v1/users/${rea.id}/roles`)
        .send({ roleIds: [role.body.id as string] });
      expect((await send(rea, kinds.certificate)).status).toBe(403);
      expect((await rea.agent.get(`${api}/options`)).status).toBe(403);
      expect(await ids(rea, 'mine')).toEqual([mine.id]);
    });
  });

  // ---------------------------------------------------------------------------------------------
  describe('who sees and decides', () => {
    it('shows a request to the sender and the manager it went to, and is not there for anybody else', async () => {
      const item = await sent(dan, kinds.equipment);
      expect(await ids(dan, 'mine')).toContain(item.id);
      expect(await ids(mia, 'handle')).toContain(item.id);
      for (const who of [hr, acme.admin, eve, ron, globex.admin]) {
        expect(await ids(who, 'mine')).not.toContain(item.id);
        expect(await ids(who, 'handle')).not.toContain(item.id);
        expect((await approve(who, item.id)).status).toBe(404);
        expect((await act(who, item.id, 'done')).status).toBe(404);
        expect((await act(who, item.id, 'withdraw')).status).toBe(404);
      }
      expect((await approve(mia, UNKNOWN)).status).toBe(404);
    });

    it('shows what goes to HR to everybody in HR and not to the manager', async () => {
      const item = await sent(dan, kinds.certificate);
      for (const who of [hr, hanna, acme.admin]) {
        expect(await ids(who, 'handle')).toContain(item.id);
      }
      expect(await ids(mia, 'handle')).not.toContain(item.id);
      expect((await approve(mia, item.id)).status).toBe(404);
      // one of them approves, another one does it
      expect((await approve(hr, item.id)).body).toMatchObject({
        status: 'approved',
        decidedBy: { id: hr.employeeId },
        canFinish: true,
      });
      expect((await act(hanna, item.id, 'done')).body).toMatchObject({ status: 'done' });
    });

    it('lets nobody decide their own request, whatever the role', async () => {
      const own = await sent(hr, kinds.certificate);
      expect(own).toMatchObject({ handler: null, canDecide: false, canWithdraw: true });
      expect(await ids(hr, 'handle')).not.toContain(own.id);
      expect(await ids(hanna, 'handle')).toContain(own.id);
      expect((await approve(hr, own.id)).status).toBe(403);
      expect((await approve(hanna, own.id)).status).toBe(200);
      expect((await act(hr, own.id, 'done')).status).toBe(403);
    });

    it('stays where it was sent when the manager or the kind changes', async () => {
      const ola = await onboard(acme, 'ola');
      await reportTo(ola, mia);
      const item = await sent(ola, kinds.equipment);
      await reportTo(ola, ron);
      await putKind(hr, kinds.equipment, { handler: 'hr' });
      expect(await ids(mia, 'handle')).toContain(item.id);
      expect(await ids(ron, 'handle')).not.toContain(item.id);
      expect(await ids(hr, 'handle')).not.toContain(item.id);
      await putKind(hr, kinds.equipment, {});
    });
  });

  // ---------------------------------------------------------------------------------------------
  describe('steps', () => {
    it('goes from waiting to approved to done, with an answer if there is one', async () => {
      const item = await sent(dan, kinds.access);
      expect((await act(mia, item.id, 'done')).status).toBe(409);
      const approved = requestItemSchema.parse(
        (await approve(mia, item.id, { answer: ' By Friday ' })).body,
      );
      expect(approved).toMatchObject({ status: 'approved', answer: 'By Friday', closedAt: null });
      expect(approved.decidedAt).not.toBeNull();
      expect((await act(dan, item.id, 'withdraw')).status).toBe(409);
      const done = requestItemSchema.parse((await act(mia, item.id, 'done')).body);
      expect(done).toMatchObject({ status: 'done', canFinish: false });
      expect(done.closedAt).not.toBeNull();
      expect(await ids(mia, 'handle')).not.toContain(item.id);
      expect((await act(mia, item.id, 'done')).status).toBe(409);
    });

    it('declines with an answer only, and that is final', async () => {
      const item = await sent(dan, kinds.access);
      const empty = await decline(mia, item.id, ' ');
      expect(empty.status).toBe(400);
      expect(errorBody(empty).details?.[0]).toMatchObject({ path: 'answer' });
      expect((await decline(mia, item.id)).body).toMatchObject({
        status: 'declined',
        answer: 'Not this year',
      });
      const again = await approve(mia, item.id);
      expect(again.status).toBe(409);
      expect(errorBody(again).params).toEqual({ field: 'status' });
    });

    it('is taken back by the sender only, before it is decided', async () => {
      const item = await sent(dan, kinds.access);
      expect((await act(mia, item.id, 'withdraw')).status).toBe(403);
      expect((await act(dan, item.id, 'withdraw')).body).toMatchObject({ status: 'withdrawn' });
      expect((await approve(mia, item.id)).status).toBe(409);
      expect(await ids(dan, 'mine')).toContain(item.id);
    });

    it('counts only the first of two people who decide at once', async () => {
      const item = await sent(dan, kinds.certificate);
      const results = await Promise.all([approve(hr, item.id), decline(hanna, item.id)]);
      expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
      const winner = results.find((res) => res.status === 200)!;
      const row = await system.request.findUniqueOrThrow({ where: { id: item.id } });
      expect(row.status).toBe(winner.body.status);
    });

    it('lists what waits before what is approved, the oldest first, page by page', async () => {
      const items = [];
      for (const text of ['one', 'two', 'three']) items.push(await sent(eve, kinds.access, text));
      await approve(mia, items[0]!.id);
      const mineFirst = (await listOf(eve, 'mine')).items.map((i) => i.body);
      expect(mineFirst).toEqual(['three', 'two', 'one']);
      const handle = (await listOf(mia, 'handle')).items
        .filter((i) => i.employee.id === eve.employeeId)
        .map((i) => i.body);
      expect(handle).toEqual(['two', 'three', 'one']);
      const second = await listOf(eve, 'mine', { page: 2, pageSize: 2 });
      expect([second.total, second.items.map((i) => i.body)]).toEqual([3, ['one']]);
      expect((await eve.agent.get(api).query({ box: 'all' })).status).toBe(400);
    });
  });

  // ---------------------------------------------------------------------------------------------
  describe('notifications', () => {
    it('carry the id only, go to whoever takes care, and back to the sender', async () => {
      const item = await sent(dan, kinds.equipment, 'Secret wish');
      expect(await notesOf(mia, 'request.received')).toContainEqual({ requestId: item.id });
      expect(await notesOf(hr, 'request.received')).not.toContainEqual({ requestId: item.id });
      await approve(mia, item.id, { answer: 'Secret answer' });
      await act(mia, item.id, 'done');
      const back = await notesOf(dan, 'request.updated');
      // the second one took the place of the unread first one
      expect(back.filter((params) => params.requestId === item.id)).toEqual([
        { requestId: item.id },
      ]);
      const queued = await system.outboxEvent.findMany({ where: { tenantId: acme.tenantId } });
      expect(JSON.stringify(queued)).not.toMatch(/Secret|equipment/);
    });

    it('tell everybody in HR but the one who asks', async () => {
      const item = await sent(hr, kinds.certificate);
      for (const who of [hanna, acme.admin]) {
        expect(await notesOf(who, 'request.received')).toContainEqual({ requestId: item.id });
      }
      expect(await notesOf(hr, 'request.received')).not.toContainEqual({ requestId: item.id });
    });
  });

  // ---------------------------------------------------------------------------------------------
  describe('departure, privacy and clean-up', () => {
    it('ends the requests of a leaver and hands what they took care of to HR', async () => {
      const lea = await onboard(acme, 'lea', 'manager');
      const tom = await onboard(acme, 'tom');
      await reportTo(tom, lea);
      const kind = await newKind({
        name: 'Books',
        handler: 'person',
        handlerEmployeeId: lea.employeeId,
      });
      const waiting = await sent(tom, kinds.equipment);
      const approved = await sent(tom, kind);
      await approve(lea, approved.id);
      const declined = await sent(tom, kind);
      await decline(lea, declined.id);
      const own = await sent(lea, kinds.certificate);

      await deactivate(lea);
      expect((await allKinds()).find((k) => k.id === kind.id)).toMatchObject({
        handler: 'hr',
        handlerEmployee: null,
      });
      const handled = await ids(hanna, 'handle');
      expect(handled).toEqual(expect.arrayContaining([waiting.id, approved.id]));
      expect(handled).not.toContain(own.id);
      expect(handled).not.toContain(declined.id);
      expect((await system.request.findUniqueOrThrow({ where: { id: own.id } })).status).toBe(
        'withdrawn',
      );
      expect(await notesOf(hanna, 'request.received')).toContainEqual({ requestId: waiting.id });
      expect((await act(hanna, approved.id, 'done')).status).toBe(200);
      expect((await sent(tom, kind)).handler).toBeNull();
    });

    it('waits for a departure that is going on, and then goes to HR', async () => {
      const max = await onboard(acme, 'max', 'manager');
      const uli = await onboard(acme, 'uli');
      await reportTo(uli, max);
      let sending: Promise<RequestItem> | undefined;
      await system.$transaction(async (tx) => {
        await tx.employee.update({ where: { id: max.employeeId }, data: { status: 'inactive' } });
        sending = sent(uli, kinds.equipment);
        // long enough to be answered if it did not wait
        const first = await Promise.race([
          sending.then(() => 'sent'),
          new Promise((resolve) => setTimeout(() => resolve('waits'), 400)),
        ]);
        expect(first).toBe('waits');
      });
      expect((await sending!).handler).toBeNull();
    });

    it('goes to the new manager when the old one is leaving at that moment', async () => {
      const ida = await onboard(acme, 'ida', 'manager');
      const ole = await onboard(acme, 'ole');
      await reportTo(ole, ida);
      let sending: Promise<RequestItem> | undefined;
      // in the order of a deactivation: the reports move up, then the leaver's record ends
      await system.$transaction(async (tx) => {
        await tx.employee.update({
          where: { id: ole.employeeId },
          data: { managerId: ron.employeeId },
        });
        sending = sent(ole, kinds.equipment);
        await new Promise((resolve) => setTimeout(resolve, 400));
        await tx.employee.update({ where: { id: ida.employeeId }, data: { status: 'inactive' } });
      });
      expect((await sending!).handler?.id).toBe(ron.employeeId);
    });

    it('goes to HR when whoever takes care of it cannot sign in any more', async () => {
      const kai = await onboard(acme, 'kai', 'manager');
      const liv = await onboard(acme, 'liv');
      await reportTo(liv, kai);
      const waiting = await sent(liv, kinds.equipment);
      const approved = await sent(liv, kinds.access);
      await approve(kai, approved.id);
      const declined = await sent(liv, kinds.access);
      await decline(kai, declined.id);
      const own = await sent(kai, kinds.certificate);

      const { userId } = await system.employee.findUniqueOrThrow({ where: { id: kai.employeeId } });
      const disabled = await acme.admin.agent.post(`/api/v1/users/${userId}/disable`);
      expect(disabled.status, JSON.stringify(disabled.body)).toBe(200);

      const handled = await ids(hanna, 'handle');
      expect(handled).toEqual(expect.arrayContaining([waiting.id, approved.id, own.id]));
      expect(handled).not.toContain(declined.id);
      expect(await notesOf(hanna, 'request.received')).toContainEqual({ requestId: waiting.id });
      expect((await act(hanna, approved.id, 'done')).status).toBe(200);
      // the person is still there, so what they asked for stays open
      expect((await system.request.findUniqueOrThrow({ where: { id: own.id } })).status).toBe(
        'waiting',
      );
    });

    it('goes to HR also when it is sent while the account is being disabled', async () => {
      const leo = await onboard(acme, 'leo', 'manager');
      const zoe = await onboard(acme, 'zoe');
      await reportTo(zoe, leo);
      const { userId } = await system.employee.findUniqueOrThrow({ where: { id: leo.employeeId } });
      let disabling: Promise<number> | undefined;
      // A request that is being sent: it holds the handler and is not committed yet.
      const id = await asTenant(acme.tenantId, async (tx) => {
        await tx.$queryRaw`SELECT id FROM employee WHERE id = ${leo.employeeId}::uuid FOR SHARE`;
        disabling = acme.admin.agent
          .post(`/api/v1/users/${userId}/disable`)
          .then((res) => res.status);
        await new Promise((resolve) => setTimeout(resolve, 400));
        const row = await tx.request.create({
          data: {
            employeeId: zoe.employeeId,
            kindId: kinds.equipment.id,
            body: 'Just in time',
            handlerEmployeeId: leo.employeeId,
          },
        });
        return row.id;
      });
      expect(await disabling).toBe(200);
      expect(await ids(hanna, 'handle')).toContain(id);
    });

    it('exports what a person sent and answered, and erases both', async () => {
      const ada = await onboard(acme, 'ada', 'hr');
      const sentByAda = await sent(ada, kinds.certificate, 'For Ada only');
      await decline(hr, sentByAda.id, 'Ask the bank');
      const others = await sent(gus, kinds.certificate, 'Words of Gus');
      await approve(ada, others.id, { answer: 'Words of Ada' });

      const exported = personalDataExportSchema.parse(
        (await ada.agent.get('/api/v1/privacy/export')).body,
      ).requests;
      expect(exported.sent).toMatchObject([
        { kind: 'certificate', body: 'For Ada only', status: 'declined', answer: 'Ask the bank' },
      ]);
      expect(exported.answered).toMatchObject([{ answer: 'Words of Ada' }]);
      expect(JSON.stringify(exported)).not.toMatch(/Gus/);

      await deactivate(ada);
      const erased = await hr.agent
        .post(`/api/v1/privacy/erase/${ada.employeeId}`)
        .send({ confirm: true });
      expect(erased.status, JSON.stringify(erased.body)).toBe(204);
      expect(await system.request.count({ where: { employeeId: ada.employeeId } })).toBe(0);
      expect(await system.request.findUniqueOrThrow({ where: { id: others.id } })).toMatchObject({
        body: 'Words of Gus',
        answer: null,
        decidedByEmployeeId: null,
      });
    });

    it('deletes what was finished more than 12 months ago and nothing else', async () => {
      const now = new Date();
      const before = (months: number, days: number) => {
        const date = new Date(now);
        date.setUTCMonth(date.getUTCMonth() - months);
        return new Date(date.getTime() - days * 86_400_000);
      };
      const make = async (data: object) =>
        (
          await system.request.create({
            data: {
              tenantId: acme.tenantId,
              employeeId: dan.employeeId,
              kindId: kinds.access.id,
              body: 'x',
              createdAt: before(30, 0),
              ...data,
            },
          })
        ).id;
      const old = await make({ status: 'done', closedAt: before(12, 2) });
      const kept = [
        await make({ status: 'done', closedAt: before(12, -2) }),
        await make({ status: 'waiting' }),
      ];
      const { requests } = await app.get(RemindersService).run(now);
      expect(requests).toBe(1);
      const left = await system.request.findMany({ where: { id: { in: [old, ...kept] } } });
      expect(left.map((row) => row.id).sort()).toEqual([...kept].sort());
    });
  });

  // ---------------------------------------------------------------------------------------------
  describe('the database', () => {
    it('keeps workspaces apart', async () => {
      const item = await sent(dan, kinds.access);
      await asTenant(globex.tenantId, async (tx) => {
        expect(await tx.request.findUnique({ where: { id: item.id } })).toBeNull();
        expect((await tx.request.updateMany({ data: { body: 'changed' } })).count).toBe(0);
        expect((await tx.request.deleteMany()).count).toBe(0);
        expect(await tx.requestKind.findUnique({ where: { id: kinds.access.id } })).toBeNull();
      });
      await expect(
        asTenant(globex.tenantId, (tx) =>
          tx.request.create({
            data: {
              tenantId: acme.tenantId,
              employeeId: dan.employeeId,
              kindId: kinds.access.id,
              body: 'x',
            },
          }),
        ),
      ).rejects.toThrow();
    });

    it('refuses an own handler, a half finished row and a kind without a person', async () => {
      const row = {
        tenantId: acme.tenantId,
        employeeId: dan.employeeId,
        kindId: kinds.access.id,
        body: 'x',
      };
      for (const wrong of [
        { handlerEmployeeId: dan.employeeId },
        { decidedByEmployeeId: dan.employeeId },
        { status: 'done' },
        { status: 'waiting', closedAt: new Date() },
        { status: 'lost' },
        { body: '' },
      ]) {
        await expect(
          system.request.create({ data: { ...row, ...wrong } }),
          JSON.stringify(wrong),
        ).rejects.toThrow();
      }
      for (const wrong of [
        { name: 'A', handler: 'person' },
        { name: 'A', handler: 'hr', handlerEmployeeId: gus.employeeId },
        { handler: 'hr' },
        { name: 'A', handler: 'boss' },
      ]) {
        await expect(
          system.requestKind.create({ data: { tenantId: acme.tenantId, ...wrong } }),
          JSON.stringify(wrong),
        ).rejects.toThrow();
      }
    });
  });

  // ---------------------------------------------------------------------------------------------
  it('fills a demo workspace once, with every state', async () => {
    const demo = await workspace('demo');
    const admin = await system.employee.findFirstOrThrow({ where: { tenantId: demo.tenantId } });
    await system.employee.createMany({
      data: Array.from({ length: 6 }, (_, n) => ({
        tenantId: demo.tenantId,
        firstName: `P${n}`,
        lastName: 'Demo',
        managerId: admin.id,
      })),
    });
    const seed = () =>
      asTenant(demo.tenantId, async (tx) =>
        seedDemoRequests(tx, {
          people: await tx.employee.findMany({ select: { id: true, managerId: true } }),
          admin: admin.id,
        }),
      );
    expect(await seed()).toBe(DEMO_REQUESTS.length);
    expect(await seed()).toBe(0);
    const statuses = await system.request.findMany({ where: { tenantId: demo.tenantId } });
    expect(new Set(statuses.map((row) => row.status)).size).toBe(5);
    expect((await listOf(demo.admin, 'handle')).total).toBeGreaterThan(2);
    expect((await listOf(demo.admin, 'mine')).total).toBe(2);
  });
});
