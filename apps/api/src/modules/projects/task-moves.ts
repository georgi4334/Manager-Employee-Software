import {
  joinMoves,
  type TaskActivityKind,
  type TaskMove,
  type TaskStatus,
} from '@intime/contracts';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';

/**
 * Writes a move from status to status into the history of a task (docs/adr/0053-comments-on-tasks.md), in the transaction
 * that makes it. The caller holds the row lock of the task, so moves are written one after another.
 */
export async function recordMove(tx: TenantTx, taskId: string, move: TaskMove): Promise<void> {
  const last = await tx.taskActivity.findFirst({
    where: { taskId },
    orderBy: { id: 'desc' },
    select: {
      id: true,
      kind: true,
      authorEmployeeId: true,
      fromStatus: true,
      toStatus: true,
      createdAt: true,
    },
  });
  const effect = joinMoves(
    last && {
      kind: last.kind as TaskActivityKind,
      authorEmployeeId: last.authorEmployeeId,
      fromStatus: last.fromStatus as TaskStatus | null,
      toStatus: last.toStatus as TaskStatus | null,
      createdAt: last.createdAt,
    },
    move,
  );
  if (last && effect === 'drop') {
    await tx.taskActivity.delete({ where: { id: last.id } });
  } else if (last && effect === 'extend') {
    await tx.taskActivity.update({ where: { id: last.id }, data: { toStatus: move.to } });
  } else {
    await tx.taskActivity.create({
      data: {
        taskId,
        kind: 'status',
        authorEmployeeId: move.authorEmployeeId,
        fromStatus: move.from,
        toStatus: move.to,
        createdAt: move.at,
      },
    });
  }
}
