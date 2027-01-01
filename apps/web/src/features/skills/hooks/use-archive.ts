import type { Skill } from '@intime/contracts';
import { useState } from 'react';
import { useUpdateSkill } from '../api/update-skill';

/** Archives a skill or brings it back with one tap. Several can be on their way at once. */
export function useArchive(onDone: (skill: Skill) => void) {
  const { mutateAsync } = useUpdateSkill();
  const [pending, setPending] = useState<readonly string[]>([]);
  const [failed, setFailed] = useState<{ skillId: string; error: unknown } | null>(null);

  const setArchived = async (skill: Skill, archived: boolean) => {
    setFailed(null);
    setPending((ids) => [...ids, skill.id]);
    try {
      await mutateAsync({ id: skill.id, body: { archived } });
      onDone({ ...skill, archived });
    } catch (error) {
      setFailed({ skillId: skill.id, error });
    } finally {
      setPending((ids) => ids.filter((id) => id !== skill.id));
    }
  };
  return { setArchived, pending, failed };
}
