import { Award, FolderOpen, UserRound } from 'lucide-react';
import type { Suggestion } from '../utils/people-search';

const ICON = { skill: Award, category: FolderOpen, person: UserRound };

/** The suggestions of one kind under their heading. */
export function SuggestionGroup({
  id,
  label,
  options,
  active,
  optionId,
  onPoint,
  onPick,
}: {
  id: string;
  label: string;
  options: readonly Suggestion[];
  active: Suggestion | undefined;
  optionId: (option: Suggestion) => string;
  onPoint: (option: Suggestion) => void;
  onPick: (option: Suggestion) => void;
}) {
  if (options.length === 0) return null;
  return (
    <div role="group" aria-labelledby={id}>
      <div
        id={id}
        role="presentation"
        className="px-3 pb-1 pt-2 text-xs font-semibold text-muted-foreground"
      >
        {label}
      </div>
      {options.map((option) => {
        const Icon = ICON[option.kind];
        return (
          <div
            key={option.id}
            id={optionId(option)}
            role="option"
            aria-selected={option === active}
            data-active={option === active}
            onMouseMove={() => {
              if (option !== active) onPoint(option);
            }}
            onClick={() => onPick(option)}
            className="menu-item cursor-pointer"
          >
            <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate font-medium">{option.name}</span>
            {option.detail && (
              <span className="max-w-[45%] shrink-0 truncate text-muted-foreground">
                {option.detail}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
