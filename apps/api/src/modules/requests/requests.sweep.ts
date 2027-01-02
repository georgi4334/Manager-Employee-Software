import { Injectable, type OnModuleInit } from '@nestjs/common';
import { requestKeepLimit } from '@intime/contracts';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';
import { SweepRegistry } from '../notifications/sweep.js';

/** Requests deleted per workspace and run; what is left is picked up by the next run. */
const BATCH = 500;

/** Deletes requests that were finished more than 12 months ago (ADR 0055). Returns how many. */
export async function deleteOldRequests(tx: TenantTx, now: Date): Promise<number> {
  const old = await tx.request.findMany({
    where: { closedAt: { lt: requestKeepLimit(now) } },
    select: { id: true },
    orderBy: { closedAt: 'asc' },
    take: BATCH,
  });
  if (old.length === 0) return 0;
  const { count } = await tx.request.deleteMany({ where: { id: { in: old.map((r) => r.id) } } });
  return count;
}

@Injectable()
export class RequestsSweep implements OnModuleInit {
  constructor(private readonly sweep: SweepRegistry) {}

  onModuleInit(): void {
    this.sweep.register({
      name: 'requests',
      run: (tx, workspace) => deleteOldRequests(tx, workspace.now),
    });
  }
}
