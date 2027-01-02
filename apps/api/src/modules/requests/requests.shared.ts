import { type RequestHandler, type RequestKindLabel } from '@intime/contracts';
import type { RequestAuth } from '../../common/auth/auth.types.js';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';

export const PERSON = { id: true, firstName: true, lastName: true } as const;
export const KIND_LABEL = { id: true, key: true, name: true } as const;

export const kindLabel = (row: { id: string; key: string | null; name: string | null }) => ({
  id: row.id,
  key: row.key as RequestKindLabel['key'],
  name: row.name,
});

/** The HR group: everybody who takes care of requests without a named person (docs/adr/0055-simple-requests.md). */
export const inHrGroup = (actor: RequestAuth): boolean =>
  Boolean(actor.permissions['request.handle']);

/** The accounts of the HR group, without the person the request is from. */
export async function hrGroupUserIds(tx: TenantTx, except: string | null): Promise<string[]> {
  const users = await tx.user.findMany({
    where: {
      status: 'active',
      ...(except ? { id: { not: except } } : {}),
      roles: { some: { role: { permissions: { some: { permissionCode: 'request.handle' } } } } },
    },
    select: { id: true },
    take: 100,
  });
  return users.map((user) => user.id);
}

const HANDLER = {
  ...PERSON,
  status: true,
  user: { select: { id: true, status: true } },
} as const;

/** An active person with an account they can sign in with, or null. */
export async function reachablePerson(tx: TenantTx, id: string) {
  const person = await tx.employee.findUnique({ where: { id }, select: HANDLER });
  if (person?.status !== 'active' || person.user?.status !== 'active') return null;
  const { firstName, lastName, user } = person;
  return { id, firstName, lastName, userId: user.id };
}

/** Until the transaction ends nobody can deactivate this person or end their part: a request cannot slip past that. */
export async function holdEmployee(tx: TenantTx, id: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "employee" WHERE "id" = ${id}::uuid FOR SHARE`;
}

/** Waits for requests that are being sent to this person right now, and holds back new ones. */
export async function claimEmployee(tx: TenantTx, id: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "employee" WHERE "id" = ${id}::uuid FOR NO KEY UPDATE`;
}

/** Whom a kind names for this person; null = HR, also when it would be the person themself. */
export function namedHandler(
  kind: { handler: string; handlerEmployeeId: string | null },
  sender: { id: string; managerId: string | null },
): string | null {
  const handler = kind.handler as RequestHandler;
  const id =
    handler === 'manager' ? sender.managerId : handler === 'person' ? kind.handlerEmployeeId : null;
  return id === sender.id ? null : id;
}
