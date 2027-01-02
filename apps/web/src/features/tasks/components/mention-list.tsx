import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { EmployeeAvatar } from '@/components/ui/employee-avatar';
import type { useMentions } from '../hooks/use-mentions';

/** Who can be mentioned, under the box somebody writes in. The focus stays in the box. */
export function MentionList({ mentions }: { mentions: ReturnType<typeof useMentions> }) {
  const { t } = useTranslation('tasks');
  const { found, current, listId, optionId, pick } = mentions;
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current?.scrollIntoView?.({ block: 'nearest' });
  }, [found.length]);
  return (
    <ul
      ref={list}
      id={listId}
      role="listbox"
      aria-label={t('comments.people')}
      className="motion-pop menu-panel scroll-mb-4"
      data-state="open"
    >
      {found.map((person, index) => (
        <li
          key={person.id}
          id={optionId(index)}
          role="option"
          aria-selected={index === current}
          data-active={index === current || undefined}
          className="menu-item cursor-pointer"
          // the box keeps the focus, and with it the place to write
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => pick(person)}
        >
          <EmployeeAvatar
            firstName={person.firstName}
            lastName={person.lastName}
            className="size-7 text-xs"
          />
          <span className="min-w-0 break-words">{person.label}</span>
        </li>
      ))}
    </ul>
  );
}
