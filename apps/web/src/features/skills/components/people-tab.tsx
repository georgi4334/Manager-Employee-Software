import type { PersonSkills } from '@intime/contracts';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useItemDialog } from '@/hooks/use-item-dialog';
import { cn } from '@/utils/cn';
import { useCatalog } from '../api/get-catalog';
import { PAGE_SIZE, usePeople } from '../api/get-people';
import { usePeopleFilter } from '../hooks/use-people-filter';
import { useSkillErrors } from '../hooks/use-skill-errors';
import { suggestions, type Suggestion } from '../utils/people-search';
import { FilterPills } from './filter-pills';
import { PeopleLoading } from './list-states';
import { NobodyFound } from './nobody-found';
import { PeopleSearch } from './people-search';
import { PersonCard } from './person-card';
import { PersonDialog } from './person-dialog';

const NO_CATALOG = { categories: [], canManage: false };

export function PeopleTab() {
  const { t } = useTranslation('skills');
  const errors = useSkillErrors();
  const catalog = useCatalog();
  const search = usePeopleFilter();
  const { params, text, filter, minLevel } = search;
  const query = usePeople(params);
  const dialog = useItemDialog<PersonSkills>();
  const input = useRef<HTMLInputElement>(null);
  const { data } = query;
  const error = query.error ?? catalog.error;
  const people = data?.items ?? [];
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  // The last person of the last page no longer matches after a change in the dialog.
  if (data && !query.isPlaceholderData && params.page > pages) search.setPage(pages);

  const pick = ({ kind, id, name }: Suggestion) => {
    if (kind === 'person') dialog.show(people.find((person) => person.employee.id === id));
    else search.pick({ kind, id, name });
  };

  return (
    <div className="space-y-4">
      <PeopleSearch
        catalog={catalog.data ?? NO_CATALOG}
        people={people.map((person) => person.employee)}
        text={text}
        inputRef={input}
        onText={search.setText}
        onPick={pick}
      />
      {error ? (
        <Card className="space-y-3 text-center">
          <Alert tone="danger">{errors.apiError(error)}</Alert>
          <Button
            onClick={() => {
              if (query.isError) void query.refetch();
              if (catalog.isError) void catalog.refetch();
            }}
          >
            {t('retry')}
          </Button>
        </Card>
      ) : !data || !catalog.data ? (
        <PeopleLoading />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {filter && (
              <FilterPills
                filter={filter}
                minLevel={minLevel}
                onClear={() => {
                  search.clear();
                  // The pill is gone; the next step is another search.
                  input.current?.focus();
                }}
                onMinLevel={search.setMinLevel}
              />
            )}
            <p
              className={cn(
                'ml-auto text-sm text-muted-foreground',
                // An empty list says so itself.
                data.total === 0 && 'sr-only',
              )}
              aria-live="polite"
            >
              {t('total', { count: data.total })}
            </p>
          </div>
          {people.length === 0 ? (
            <NobodyFound
              text={params.q}
              skills={suggestions(catalog.data, [], params.q)}
              onPick={pick}
            />
          ) : (
            <ul
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
              aria-label={t('tabs.people')}
            >
              {people.map((person) => (
                <PersonCard
                  key={person.employee.id}
                  person={person}
                  catalog={catalog.data}
                  filter={filter}
                  onOpen={() => dialog.show(person)}
                />
              ))}
            </ul>
          )}
          {pages > 1 && (
            <nav className="flex items-center justify-between gap-2" aria-label={t('pagination')}>
              <Button
                variant="secondary"
                disabled={params.page <= 1}
                onClick={() => search.setPage(params.page - 1)}
              >
                {t('previous')}
              </Button>
              <span className="text-sm text-muted-foreground">
                {t('page', { page: params.page, pages })}
              </span>
              <Button
                variant="secondary"
                disabled={params.page >= pages}
                onClick={() => search.setPage(params.page + 1)}
              >
                {t('next')}
              </Button>
            </nav>
          )}
        </>
      )}
      {dialog.item && (
        <PersonDialog
          key={dialog.stamp}
          person={dialog.item}
          open={dialog.open}
          onClose={dialog.close}
        />
      )}
    </div>
  );
}
