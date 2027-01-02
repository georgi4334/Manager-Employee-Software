import { commentParts, mentionedIds, taskKey, type PersonalDataExport } from '@intime/contracts';
import type { TenantTx } from '../../infrastructure/tenancy/tenant-context.js';

interface Row {
  kind: string;
  body: string | null;
  fromStatus: string | null;
  toStatus: string | null;
  createdAt: Date;
  editedAt: Date | null;
  task: { number: number; project: { code: string } };
}

/** What somebody wrote on tasks, with names in place of the stored mentions, and their moves (ADR 0053). */
export async function exportTaskActivity(
  tx: TenantTx,
  rows: readonly Row[],
): Promise<PersonalDataExport['taskActivity']> {
  const ids = [...new Set(rows.flatMap((row) => mentionedIds(row.body ?? '')))];
  const people =
    ids.length > 0
      ? await tx.employee.findMany({
          where: { id: { in: ids } },
          select: { id: true, firstName: true, lastName: true },
        })
      : [];
  const names = new Map(people.map((p) => [p.id, `${p.firstName} ${p.lastName}`]));
  const readable = (text: string) =>
    commentParts(text)
      .map((part) => ('text' in part ? part.text : `@${names.get(part.mention) ?? ''}`))
      .join('');
  const common = (row: Row) => ({
    task: taskKey(row.task.project.code, row.task.number),
    at: row.createdAt.toISOString(),
  });
  return {
    comments: rows
      .filter((row) => row.kind === 'comment')
      .map((row) => ({
        ...common(row),
        text: readable(row.body ?? ''),
        editedAt: row.editedAt?.toISOString() ?? null,
      })),
    moves: rows
      .filter((row) => row.kind === 'status')
      .map((row) => ({ ...common(row), from: row.fromStatus ?? '', to: row.toStatus ?? '' })),
  };
}
