import { useMutation, useMutationState } from '@tanstack/react-query';
import { useState } from 'react';
import type { LevelChange } from '../utils/my-skills';
import { skillKeys } from './keys';
import { removeRating } from './remove-rating';
import { setRating } from './set-rating';
import { useRefresh } from './use-refresh';

/** Sets or removes a level. Nothing has to wait for the answer: see `useLevelChanges`. */
export function useChangeLevel(employeeId: string) {
  const refresh = useRefresh();
  const [failed, setFailed] = useState<{ skillId: string; error: Error } | null>(null);
  const [saved, setSaved] = useState<LevelChange | null>(null);
  const { mutate } = useMutation({
    mutationKey: skillKeys.changeLevel(employeeId),
    // In the order of the taps, one after the other: the last one must win.
    scope: { id: skillKeys.changeLevel(employeeId).join('.') },
    mutationFn: ({ skillId, level }: LevelChange) =>
      level === null ? removeRating(employeeId, skillId) : setRating(employeeId, skillId, level),
    onMutate: () => setFailed(null),
    // Kept here: the mutation itself only remembers the last of several.
    onError: (error, { skillId }) => setFailed({ skillId, error }),
    // On its way until the new list is there, so the old level never shows in between.
    onSuccess: async (_, change) => {
      await refresh();
      setSaved(change);
    },
  });
  return { change: mutate, failed, saved };
}

/** Every change of a person's levels on its way, oldest first. */
export const useLevelChanges = (employeeId: string) =>
  useMutationState({
    filters: { mutationKey: skillKeys.changeLevel(employeeId), status: 'pending' },
    select: (mutation) => mutation.state.variables as LevelChange,
  });
