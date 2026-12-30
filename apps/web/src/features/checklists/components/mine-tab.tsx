import type { MyChecklistItem } from '@intime/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Chip } from '@/components/ui/tiles';
import { paths } from '@/config/paths';
import { useToday } from '@/hooks/use-today';
import { formatDay } from '@/utils/format';
import { useMyItems } from '../api/get-my-items';
import { useTickItem } from '../api/tick-item';
import { useChecklistErrors } from '../hooks/use-checklist-errors';
import { Loading, Empty } from './list-states';
import { TickButton, DueTile, DueBadge } from './ui';

// ----- My to-dos ---------------------------------------------------------------------------------

export function MineTab() {
  const { t, i18n } = useTranslation('checklists');
  const language = i18n.resolvedLanguage ?? 'en';
  const errors = useChecklistErrors();
  const query = useMyItems();
  const tick = useTickItem();
  const today = useToday();
  const [said, setSaid] = useState('');

  if (query.isPending) return <Loading />;
  if (query.isError)
    return (
      <Alert tone="danger">
        {errors.apiError(query.error)}{' '}
        <button
          type="button"
          className="font-semibold underline"
          onClick={() => void query.refetch()}
        >
          {t('retry')}
        </button>
      </Alert>
    );
  const items = query.data.items;
  return (
    <div className="space-y-3">
      <p className="sr-only" role="status" aria-live="polite">
        {said}
      </p>
      {tick.isError && <Alert tone="danger">{errors.apiError(tick.error)}</Alert>}
      {items.length === 0 ? (
        <Empty text={t('mine.empty')} />
      ) : (
        <ul aria-label={t('tabs.mine')} className="space-y-3">
          {items.map((item) => (
            <MyItemRow
              key={item.id}
              item={item}
              today={today}
              language={language}
              busy={tick.isPending}
              onTick={() =>
                tick.mutate(
                  { checklistId: item.checklist.id, itemId: item.id, done: true },
                  { onSuccess: () => setSaid(t('ticked', { title: item.title })) },
                )
              }
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function MyItemRow({
  item,
  today,
  language,
  busy,
  onTick,
}: {
  item: MyChecklistItem;
  today: string;
  language: string;
  busy: boolean;
  onTick: () => void;
}) {
  const { t } = useTranslation('checklists');
  const who = item.checklist.employee;
  return (
    <li className="relative flex items-start gap-2 rounded-xl glass glass-hover p-4 sm:gap-3 sm:px-5 sm:py-6">
      {/* Above the stretched link of the title, which makes the rest of the card open the checklist. */}
      <TickButton
        title={item.title}
        done={false}
        disabled={busy}
        onToggle={onTick}
        className="relative z-10 mt-1.5"
      />
      <DueTile item={item} today={today} />
      <div className="min-w-0 flex-1 space-y-2 sm:flex sm:items-start sm:justify-between sm:gap-3 sm:space-y-0">
        <div className="min-w-0 space-y-1">
          <Link
            to={paths.checklists.detail.getHref(item.checklist.id)}
            className="block break-words text-base font-semibold leading-snug after:absolute after:inset-0 after:content-['']"
          >
            {item.title}
          </Link>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span className="min-w-0 break-words">
              {t('mine.of', {
                kind: t(`kind.${item.checklist.kind}`),
                name: `${who.firstName} ${who.lastName}`,
              })}
            </span>
            {!item.mine && <Chip>{t('mine.forHr')}</Chip>}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 sm:flex-col sm:items-end">
          <DueBadge item={item} today={today} />
          <span className="text-sm font-medium">{formatDay(item.dueDate, language)}</span>
        </div>
      </div>
    </li>
  );
}
