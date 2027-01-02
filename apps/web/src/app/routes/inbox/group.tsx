import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { InboxKind } from '@/app/inbox/use-inbox';
import { PathLink } from '@/components/ui/path-link';
import { GROUP } from './kinds';
import { SelectAllBox } from './select-box';

export function Group({
  kind,
  count,
  selectAll,
  children,
}: {
  kind: InboxKind;
  count: number;
  selectAll?: { ticked: number; total: number; onToggle: () => void };
  children: ReactNode;
}) {
  const { t } = useTranslation(['inbox', 'nav', 'leave', 'time', 'feedback', 'requests']);
  const { icon: Icon, to, crumbs } = GROUP[kind];
  const label = t as unknown as (key: string) => string;
  const id = `inbox-${kind}`;
  return (
    <section aria-labelledby={id} className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-0.5">
        <span className="grid size-8 place-items-center rounded-lg bg-accent text-accent-foreground">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <h2 id={id} className="text-base font-semibold">
          {t(`group.${kind}`)} <span className="font-normal text-muted-foreground">{count}</span>
        </h2>
        <PathLink
          to={to}
          lead={t('inbox:openLead')}
          parts={crumbs.map((key) => label(key))}
          className="ml-auto"
        />
      </div>
      <div className="rounded-xl glass">
        {selectAll && (
          <SelectAllBox
            label={t('selectAll.label', { group: t(`group.${kind}`) })}
            {...selectAll}
          />
        )}
        <ul aria-labelledby={id} className="divide-y divide-border">
          {children}
        </ul>
      </div>
    </section>
  );
}
