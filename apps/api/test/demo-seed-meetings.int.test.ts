import { addDays, todayIn } from '@intime/contracts';
import { describe, expect, it } from 'vitest';
import { TenantContext } from '../src/infrastructure/tenancy/tenant-context.js';
import { TenantDb } from '../src/infrastructure/tenancy/tenant-db.service.js';
import { RemindersService } from '../src/modules/notifications/delivery/reminders.service.js';
import { seedDemoMeetings } from '../src/modules/tenants/demo-seed.meetings.js';
import { testDbUrls } from './db-urls.js';
import {
  ZONE,
  acme,
  app,
  calendarOf,
  dan,
  eve,
  globex,
  hr,
  ids,
  made,
  mia,
  read,
  setUpOneOnOnes,
  system,
  today,
} from './support/one-on-ones-workspace.js';

const seed = (admin: string) =>
  app.get(TenantContext).run(acme.tenantId, () =>
    app.get(TenantDb).tx(async (tx) =>
      seedDemoMeetings(tx, {
        today: todayIn(ZONE),
        zone: ZONE,
        people: await tx.employee.findMany({
          select: { id: true, managerId: true },
          orderBy: { firstName: 'asc' },
        }),
        admin,
      }),
    ),
  );

describe.skipIf(!testDbUrls())('demo seed: 1:1 meetings (real database)', () => {
  setUpOneOnOnes();

  it('leaves two people alone who already have a 1:1', async () => {
    const own = await made(mia); // with hr, the only pair when hr is the administrator
    await seed(hr.employeeId);
    expect((await calendarOf(mia, today)).filter((i) => i.other.id === hr.employeeId)).toEqual([
      expect.objectContaining({ id: own.id }),
    ]);
    await system.oneOnOne.deleteMany({ where: { tenantId: acme.tenantId } });
    await system.oneOnOneSeries.deleteMany({ where: { tenantId: acme.tenantId } });
  });

  it('fills a held one, a series and a single one for the reports of the administrator', async () => {
    expect(await seed(mia.employeeId)).toBeGreaterThan(6);
    const items = await calendarOf(mia, addDays(today, -20), addDays(today, 70));
    const withDan = items.filter((i) => i.other.id === dan.employeeId);
    const withEve = items.filter((i) => i.other.id === eve.employeeId);
    expect(withDan[0]).toMatchObject({ status: 'done', repeatWeeks: null });
    expect(withDan.slice(1).every((i) => i.status === 'scheduled' && i.repeatWeeks === 2)).toBe(
      true,
    );
    expect(withEve).toHaveLength(1);
    expect(await ids(mia, { status: 'upcoming' })).toEqual([withDan[1]!.id, withEve[0]!.id]);
    const next = await read(dan, withDan[1]!.id);
    expect(next.agenda).not.toBeNull();
    expect(next.fromBefore.map((i) => i.done)).toEqual([false, false]);
  });

  it('adds nothing on a second run, tells nobody, and stays in its workspace', async () => {
    expect(await seed(mia.employeeId)).toBe(0);
    await app.get(RemindersService).run();
    expect(
      await system.outboxEvent.count({
        where: { tenantId: acme.tenantId, type: 'one_on_one.reminder' },
      }),
    ).toBe(0);
    expect(await system.oneOnOne.count({ where: { tenantId: globex.tenantId } })).toBe(0);
  });
});
