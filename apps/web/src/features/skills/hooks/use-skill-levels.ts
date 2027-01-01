import { useMemo } from 'react';
import { useChangeLevel, useLevelChanges } from '../api/change-level';
import { useCatalog } from '../api/get-catalog';
import { usePerson } from '../api/get-person';
import { skillGroups } from '../utils/my-skills';

/** One person's skills by category. A tap counts at once; whether levels may be changed is the server's answer. */
export function useSkillLevels(employeeId: string) {
  const catalog = useCatalog();
  const person = usePerson(employeeId);
  const changes = useLevelChanges(employeeId);
  const { change, failed, saved } = useChangeLevel(employeeId);
  const groups = useMemo(
    () =>
      catalog.data && person.data
        ? skillGroups(catalog.data, person.data.ratings, { changes, canAdd: person.data.canEdit })
        : undefined,
    [catalog.data, person.data, changes],
  );
  return {
    groups,
    canEdit: person.data?.canEdit ?? false,
    saving: changes.length > 0,
    error: catalog.error ?? person.error,
    retry: () => {
      if (catalog.isError) void catalog.refetch();
      if (person.isError) void person.refetch();
    },
    change,
    failed,
    saved,
  };
}
