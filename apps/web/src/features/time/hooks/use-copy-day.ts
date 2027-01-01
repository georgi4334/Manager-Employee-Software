import type { TimeEntry } from '@intime/contracts';
import { useMutation } from '@tanstack/react-query';
import { isApiError } from '@/lib/api-error';
import { createEntry } from '../api/create-entry';
import { deleteEntry } from '../api/delete-entry';
import { useRefresh } from '../api/use-refresh';
import type { LoggedDay } from '../utils/recent-work';

interface CopyDay {
  from: LoggedDay;
  to: string;
}

interface CopyResult {
  added: TimeEntry[];
  /** Entries the rules turned down, for example because the project is finished by now. */
  refused: { entry: TimeEntry; error: unknown }[];
  /** What ended the copying early: a locked week, no connection. */
  stopped: unknown;
}

/** One request after the other. Notes stay behind: they describe the other day (docs/adr/0051-fewer-clicks.md). */
async function copyDay({ from, to }: CopyDay): Promise<CopyResult> {
  const result: CopyResult = { added: [], refused: [], stopped: null };
  for (const entry of from.entries) {
    try {
      const copy = await createEntry({
        projectId: entry.project.id,
        ...(entry.task ? { taskId: entry.task.id } : {}),
        workDate: to,
        minutes: entry.minutes,
        isBillable: entry.isBillable,
      });
      result.added.push(copy);
    } catch (error) {
      if (!isApiError(error, 'VALIDATION_FAILED')) return { ...result, stopped: error };
      result.refused.push({ entry, error });
    }
  }
  return result;
}

async function removeEntries(ids: readonly string[]) {
  for (const id of ids) {
    try {
      await deleteEntry(id);
    } catch (error) {
      // one that was deleted by hand in the meantime is gone already
      if (!isApiError(error, 'NOT_FOUND')) throw error;
    }
  }
}

/** Gives a day the hours of another one, and takes exactly those away again. The week is read once at the end. */
export function useCopyDay() {
  const refresh = useRefresh();
  const copy = useMutation({ mutationFn: copyDay, onSettled: refresh });
  const undo = useMutation({ mutationFn: removeEntries, onSettled: refresh });
  return { copy, undo };
}
