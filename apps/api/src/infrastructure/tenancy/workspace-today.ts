import { todayIn } from '@intime/contracts';
import type { TenantContext, TenantTx } from './tenant-context.js';

/** "Today" in the workspace time zone. */
export async function workspaceToday(tx: TenantTx, context: TenantContext): Promise<string> {
  const tenant = await tx.tenant.findUnique({
    where: { id: context.requireTenantId() },
    select: { defaultTimezone: true },
  });
  return todayIn(tenant?.defaultTimezone ?? 'UTC');
}
