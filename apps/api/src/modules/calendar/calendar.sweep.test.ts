import { describe, expect, it, vi } from 'vitest';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';
import { SweepRegistry, type SweepWorkspace } from '../notifications/sweep.js';
import { CalendarSweep } from './calendar.sweep.js';

const USER = '0192f5a0-0000-7000-8000-00000000000a';
const NOW = new Date('2026-10-26T10:00:00Z');
const DAY = new Date('2026-10-26T00:00:00Z');

/** A personal event at 10:30 with a reminder an hour before; `claim` is what claiming the occurrence reports. */
function setUp(claim = { count: 1 }) {
  const registry = new SweepRegistry();
  new CalendarSweep(registry).onModuleInit();
  const event = {
    id: 'e1',
    scope: 'personal',
    allDay: false,
    startDate: DAY,
    endDate: DAY,
    startsAt: new Date('2026-10-26T10:30:00Z'),
    recurrenceFreq: null,
    recurrenceInterval: 1,
    recurrenceWeekdays: [],
    recurrenceUntil: null,
    recurrenceCount: null,
    reminderMinutes: 60,
    exceptions: [],
    owner: { userId: USER, status: 'active' },
    attendees: [],
    team: null,
  };
  const tx = {
    tenant: { findUnique: vi.fn(async () => ({ defaultTimezone: 'UTC' })) },
    calendarEvent: { findMany: vi.fn(async () => [event]) },
    calendarReminder: { createMany: vi.fn(async () => claim) },
  };
  const queue = vi.fn(async () => undefined);
  const workspace: SweepWorkspace = {
    tenantId: 't1',
    now: NOW,
    zone: async () => 'UTC',
    queue,
  };
  const [step] = registry.list();
  const run = () => {
    if (!step) throw new Error('the event reminders are not registered');
    return step.run(tx as unknown as TenantTx, workspace);
  };
  return { registry, tx, queue, run };
}

describe('CalendarSweep', () => {
  it('registers the event reminders', () => {
    const { registry } = setUp();
    expect(registry.list().map((s) => s.name)).toEqual(['events']);
  });

  it("reminds about an event within its lead once per occurrence, in the workspace's own zone", async () => {
    const { tx, queue, run } = setUp();
    expect(await run()).toBe(1);
    expect(tx.tenant.findUnique).toHaveBeenCalledWith({
      where: { id: 't1' },
      select: { defaultTimezone: true },
    });
    expect(tx.calendarReminder.createMany).toHaveBeenCalledWith({
      data: [{ eventId: 'e1', occurrenceDate: DAY }],
      skipDuplicates: true,
    });
    expect(queue).toHaveBeenCalledWith('calendar.reminder', {
      recipientUserId: USER,
      eventId: 'e1',
      date: '2026-10-26',
    });
  });

  it('says nothing about an occurrence that was already claimed', async () => {
    const { queue, run } = setUp({ count: 0 });
    expect(await run()).toBe(0);
    expect(queue).not.toHaveBeenCalled();
  });
});
