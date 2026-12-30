import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';

const DAY_MS = 24 * 60 * 60 * 1000;
/** How long a sign-in or a one-time link is kept after it ended. */
export const ENDED_SIGN_IN_DAYS = 7;
/** Sign-ins and links deleted per workspace and run; what is left is picked up by the next run. */
const BATCH = 500;

/**
 * Deletes what is left of ended sign-ins (docs/adr/0002-authentication.md): sessions that expired or were ended, with
 * their refresh tokens (they cascade), and one-time links that expired or were used. Nothing usable is touched, and a
 * live session keeps its used refresh tokens too: one that comes back is how a theft is noticed. Returns how many
 * sessions and links were deleted.
 */
export async function deleteEndedSignIns(tx: TenantTx, now: Date): Promise<number> {
  const before = new Date(now.getTime() - ENDED_SIGN_IN_DAYS * DAY_MS);
  let deleted = 0;

  const sessions = await tx.session.findMany({
    where: { OR: [{ expiresAt: { lt: before } }, { revokedAt: { lt: before } }] },
    select: { id: true },
    orderBy: { expiresAt: 'asc' },
    take: BATCH,
  });
  if (sessions.length > 0) {
    const { count } = await tx.session.deleteMany({
      where: { id: { in: sessions.map((row) => row.id) } },
    });
    deleted += count;
  }

  const links = await tx.authToken.findMany({
    where: { OR: [{ expiresAt: { lt: before } }, { usedAt: { lt: before } }] },
    select: { id: true },
    orderBy: { expiresAt: 'asc' },
    take: BATCH,
  });
  if (links.length > 0) {
    const { count } = await tx.authToken.deleteMany({
      where: { id: { in: links.map((row) => row.id) } },
    });
    deleted += count;
  }
  return deleted;
}
