import { TASK_STATUSES, TASK_TYPES, type ProjectSummary } from '@intime/contracts';
import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ListParams } from '@/api/tasks/keys';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

type Filters = Pick<ListParams, 'projectId' | 'status' | 'type' | 'mine'>;

/** Search and filters of the task list and board. */
export function TaskFilters({
  search,
  onSearch,
  projects,
  value,
  onChange,
}: {
  /** What is in the search field; the page asks for it once the typing stops. */
  search: string;
  onSearch: (text: string) => void;
  projects: readonly ProjectSummary[];
  value: Filters;
  onChange: (change: Partial<Filters>) => void;
}) {
  const { t } = useTranslation('tasks');
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      <div className="relative sm:col-span-2 lg:col-span-4">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          className="pl-9"
          aria-label={t('search')}
          placeholder={t('search')}
          value={search}
          onChange={(e) => onSearch(e.target.value)}
        />
      </div>
      <Select
        aria-label={t('filters.project')}
        value={value.projectId}
        onChange={(e) => onChange({ projectId: e.target.value })}
      >
        <option value="">{t('filters.allProjects')}</option>
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.code} · {p.name}
          </option>
        ))}
      </Select>
      <Select
        aria-label={t('filters.status')}
        value={value.status}
        onChange={(e) => onChange({ status: e.target.value as ListParams['status'] })}
      >
        <option value="all">{t('filters.allStatuses')}</option>
        <option value="open">{t('filters.open')}</option>
        {TASK_STATUSES.map((s) => (
          <option key={s} value={s}>
            {t(`status.${s}`)}
          </option>
        ))}
      </Select>
      <Select
        aria-label={t('filters.type')}
        value={value.type}
        onChange={(e) => onChange({ type: e.target.value as ListParams['type'] })}
      >
        <option value="all">{t('filters.allTypes')}</option>
        {TASK_TYPES.map((v) => (
          <option key={v} value={v}>
            {t(`type.${v}`)}
          </option>
        ))}
      </Select>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-5"
          checked={value.mine}
          onChange={(e) => onChange({ mine: e.target.checked })}
        />
        {t('filters.mine')}
      </label>
    </div>
  );
}
