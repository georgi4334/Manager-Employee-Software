import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import { SystemPrismaService } from '../../../infrastructure/prisma/system-prisma.service.js';
import { TenantContext } from '../../../infrastructure/tenancy/tenant-context.js';
import type { TenantTx } from '../../../infrastructure/tenancy/tenant-context.js';
import { TenantDb } from '../../../infrastructure/tenancy/tenant-db.service.js';
import { EVENT_DEFINITIONS, type EventParams, type EventType } from '../events.js';
import { SweepRegistry, type SweepStep, type SweepWorkspace } from '../sweep.js';

/**
 * One count per registered step and job, under its name (`autoCheckouts`, `attendance`, `timers`, `events`,
 * `checklists`, `erased`).
 */
export type ReminderStats = Record<string, number>;

/**
 * The hourly sweep (docs/adr/0017-integrations.md): for every workspace it runs the timed work the modules registered
 * (`SweepRegistry`), such as auto check-outs and the reminders about open records, timers, events and checklist steps,
 * then the registered jobs (the automatic erasure). The system connection only lists the workspaces; everything else
 * runs inside the tenant like any request.
 */
@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);

  constructor(
    private readonly system: SystemPrismaService,
    private readonly context: TenantContext,
    private readonly db: TenantDb,
    private readonly sweep: SweepRegistry,
  ) {}

  async run(now = new Date()): Promise<ReminderStats> {
    const steps = this.sweep.list();
    const jobs = this.sweep.listJobs();
    const stats: ReminderStats = Object.fromEntries(
      [...steps, ...jobs].map((entry) => [entry.name, 0]),
    );
    const tenants = await this.system.tenant.findMany({ select: { id: true } });
    for (const { id } of tenants) {
      try {
        const done = await this.context.run(id, () => this.forTenant(id, now, steps));
        for (const [name, count] of Object.entries(done)) stats[name] = (stats[name] ?? 0) + count;
      } catch (error) {
        this.logger.error({ err: error, tenantId: id }, 'Reminders failed for a workspace');
      }
    }
    // A failing job costs only its own count.
    for (const job of jobs) {
      try {
        stats[job.name] = await job.run(now);
      } catch (error) {
        this.logger.error({ err: error, job: job.name }, 'A sweep job failed');
      }
    }
    return stats;
  }

  /**
   * Queues the notification event in the same transaction. (OutboxService is not used here: the worker that
   * runs this service depends on it, and the worker is woken by whoever calls run.)
   */
  private async queue<T extends EventType>(
    tx: TenantTx,
    type: T,
    params: EventParams<T>,
  ): Promise<void> {
    const parsed = EVENT_DEFINITIONS[type].params.parse(params) as Prisma.InputJsonValue;
    await tx.outboxEvent.createMany({ data: [{ type, params: parsed }] });
  }

  /** All steps of one workspace in one transaction: a failing step rolls back this workspace's run, the others go on. */
  private forTenant(
    tenantId: string,
    now: Date,
    steps: readonly SweepStep[],
  ): Promise<ReminderStats> {
    return this.db.tx(async (tx) => {
      let timeZone: string | undefined;
      const lookUpZone = async () => {
        const tenant = await tx.tenant.findUnique({
          where: { id: tenantId },
          select: { defaultTimezone: true },
        });
        return tenant?.defaultTimezone ?? 'UTC';
      };
      const workspace: SweepWorkspace = {
        tenantId,
        now,
        zone: async () => (timeZone ??= await lookUpZone()),
        queue: <T extends EventType>(type: T, params: EventParams<T>) =>
          this.queue(tx, type, params),
      };
      const done: ReminderStats = {};
      for (const step of steps) done[step.name] = await step.run(tx, workspace);
      return done;
    });
  }
}
