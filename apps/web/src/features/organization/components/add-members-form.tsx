import type { ChartNode, Team } from '@intime/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmployeeAvatar } from '@/components/ui/employee-avatar';
import { useDialogBusy } from '@/components/ui/modal';
import { SearchField } from '@/components/ui/search-field';
import { useSetTeamMembers } from '../api/set-team-members';
import { useOrgErrors } from '../hooks/use-org-errors';
import { usePersonName } from '../hooks/use-person-name';

/** Tick the people who join a team; they are added together. The content of a dialog. */
export function AddMembersForm({
  team,
  people,
  onCancel,
  onAdded,
}: {
  team: Team;
  people: ChartNode[];
  onCancel: () => void;
  onAdded: () => void;
}) {
  const { t } = useTranslation('organization');
  const errors = useOrgErrors();
  const personName = usePersonName();
  const setMembers = useSetTeamMembers(team.id);
  useDialogBusy(setMembers.isPending);
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<readonly string[]>([]);
  const memberIds = team.members.map((m) => m.id);
  // As they were on opening: the list must not shift while the dialog closes on the refreshed team.
  const [candidates] = useState(() => people.filter((p) => !memberIds.includes(p.id)));
  const needle = search.trim().toLocaleLowerCase();
  const shown = candidates.filter((p) => personName(p).toLocaleLowerCase().includes(needle));

  if (candidates.length === 0) return <p className="text-sm">{t('teams.everyone')}</p>;
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        // Enter in the search sends the form too
        if (picked.length === 0 || setMembers.isPending || setMembers.isSuccess) return;
        setMembers.mutate(
          { employeeIds: [...new Set([...memberIds, ...picked])] },
          { onSuccess: onAdded },
        );
      }}
    >
      <SearchField label={t('teams.searchPeople')} value={search} onChange={setSearch} />
      {shown.length === 0 ? (
        <p className="text-sm">{t('teams.noMatch')}</p>
      ) : (
        <ul aria-label={t('teams.people')} className="space-y-0.5">
          {shown.map((person) => (
            <li key={person.id}>
              <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 text-sm transition-colors hover:bg-surface-muted has-[:checked]:bg-secondary">
                <EmployeeAvatar firstName={person.firstName} lastName={person.lastName} />
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-semibold">{personName(person)}</span>
                  {person.jobTitle && <span className="block break-words">{person.jobTitle}</span>}
                </span>
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-primary"
                  checked={picked.includes(person.id)}
                  disabled={setMembers.isPending}
                  onChange={(event) =>
                    setPicked(
                      event.target.checked
                        ? [...picked, person.id]
                        : picked.filter((id) => id !== person.id),
                    )
                  }
                />
              </label>
            </li>
          ))}
        </ul>
      )}
      {setMembers.isError && <Alert tone="danger">{errors.apiError(setMembers.error)}</Alert>}
      {/* Always in sight: a long list scrolls behind it. */}
      <div className="sticky -bottom-4 z-10 -mx-4 -mb-4 flex flex-wrap justify-end gap-2 border-t border-border bg-surface p-4 md:rounded-b-xl">
        <Button variant="secondary" disabled={setMembers.isPending} onClick={onCancel}>
          {t('actions.cancel')}
        </Button>
        <Button
          type="submit"
          disabled={picked.length === 0 || setMembers.isPending || setMembers.isSuccess}
        >
          {picked.length === 0
            ? t('teams.addMemberAction')
            : t('teams.addSelected', { count: picked.length })}
        </Button>
      </div>
    </form>
  );
}
