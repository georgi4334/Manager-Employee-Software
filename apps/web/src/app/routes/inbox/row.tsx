import { daysBetween, type RequestItem } from '@intime/contracts';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { InboxItem } from '@/app/inbox/use-inbox';
import { useToday } from '@/hooks/use-today';
import { ChecklistRow } from './checklist-row';
import { FeedbackRow } from './feedback-row';
import { InvitationRow } from './invitation-row';
import { LeaveRow } from './leave-row';
import { RequestRow } from './request-row';
import { ReviewRow } from './review-row';
import { SheetRow } from './sheet-row';

export function Age({ since }: { since: string }) {
  const { t } = useTranslation('inbox');
  const days = Math.max(0, daysBetween(since.slice(0, 10), useToday()));
  return (
    <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-xs font-semibold text-muted-foreground">
      {days === 0 ? t('age.today') : t('age.days', { count: days })}
    </span>
  );
}

export function Row({
  item,
  selected,
  onToggle,
  onDone,
  onFailed,
  onDecline,
}: {
  item: InboxItem;
  selected: boolean;
  onToggle: () => void;
  onDone: (text: string) => void;
  /** For a row that leaves the list when it is refused. */
  onFailed: (text: string) => void;
  onDecline: (request: RequestItem) => void;
}) {
  switch (item.kind) {
    case 'leave':
      return <LeaveRow item={item} selected={selected} onToggle={onToggle} onDone={onDone} />;
    case 'timesheet':
      return <SheetRow item={item} selected={selected} onToggle={onToggle} onDone={onDone} />;
    case 'request':
      return <RequestRow item={item} onDone={onDone} onFailed={onFailed} onDecline={onDecline} />;
    case 'review':
      return <ReviewRow item={item} />;
    case 'checklist':
      return <ChecklistRow item={item} onDone={onDone} />;
    case 'feedback':
      return <FeedbackRow item={item} />;
    case 'invitation':
      return <InvitationRow item={item} onDone={onDone} />;
  }
}

export function Shell({
  who,
  select,
  title,
  meta,
  age,
  actions,
  error,
}: {
  who: string;
  select?: ReactNode;
  title: ReactNode;
  meta: ReactNode;
  age: ReactNode;
  actions: ReactNode;
  error?: ReactNode;
}) {
  return (
    <li className="space-y-2 p-3.5 sm:px-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {select}
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-foreground"
        >
          {who}
        </span>
        <div className="min-w-0 flex-1">
          <p className="break-words font-semibold leading-snug">{title}</p>
          <p className="break-words text-sm text-muted-foreground">{meta}</p>
        </div>
        {age}
        <div className="flex w-full flex-wrap gap-2 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">
          {actions}
        </div>
      </div>
      {error}
    </li>
  );
}
