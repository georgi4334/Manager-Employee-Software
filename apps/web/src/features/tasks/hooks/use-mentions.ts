import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { matchingPeople, mentionQuery, type Mentionable } from '../utils/mentions';

interface MentionOptions {
  /** The box somebody writes in. */
  field: RefObject<HTMLTextAreaElement | null>;
  text: string;
  onText: (text: string) => void;
  people: readonly Mentionable[];
}

/** The list of people under a text box while somebody types an @: arrows choose, Enter adds, Escape closes it. */
export function useMentions({ field, text, onText, people }: MentionOptions) {
  const listId = useId();
  /** Where the person writes; null while they do something else. */
  const [caret, setCaret] = useState<number | null>(null);
  const [active, setActive] = useState(0);
  /** The @ whose list was closed with Escape. */
  const [closedAt, setClosedAt] = useState<number | null>(null);
  /** The caret belongs here once the new text is in the box. */
  const goTo = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (goTo.current === null) return;
    field.current?.setSelectionRange(goTo.current, goTo.current);
    goTo.current = null;
  });

  const typed = caret === null ? null : mentionQuery(text, caret);
  const found = typed && typed.start !== closedAt ? matchingPeople(people, typed.query) : [];
  const current = Math.min(active, Math.max(0, found.length - 1));

  const write = (next: string, position: number) => {
    goTo.current = position;
    setCaret(position);
    setActive(0);
    setClosedAt(null);
    onText(next);
    field.current?.focus();
  };
  const pick = (person: Mentionable) => {
    if (!typed) return;
    const before = `${text.slice(0, typed.start)}@${person.label}`;
    const after = text.slice(typed.start + 1 + typed.query.length);
    const space = /^\s/.test(after) ? '' : ' ';
    write(before + space + after, before.length + 1);
  };
  /** The @ button: as if it had been typed, apart from the word before it. */
  const start = () => {
    const at = caret ?? field.current?.selectionStart ?? text.length;
    const sign = /(^|[\s(])$/.test(text.slice(0, at)) ? '@' : ' @';
    write(text.slice(0, at) + sign + text.slice(at), at + sign.length);
  };

  /** True when the key was for the list. */
  const onKeyDown = (event: KeyboardEvent): boolean => {
    if (found.length === 0) return false;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current + step + found.length) % found.length);
    } else if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      pick(found[current]!);
    } else if (event.key === 'Escape') {
      setClosedAt(typed!.start); // the dialog around it stays open
    } else return false;
    event.preventDefault();
    return true;
  };

  return {
    found,
    /** Just an @ so far: anybody could come. */
    asking: typed?.query === '',
    current,
    listId,
    optionId: (index: number) => `${listId}-${index}`,
    pick,
    start,
    onKeyDown,
    onChange: (next: string, position: number) => {
      setCaret(position);
      setActive(0);
      if (closedAt !== null && next[closedAt] !== '@') setClosedAt(null);
      onText(next);
    },
    onCaret: (position: number) => {
      if (position !== caret) setActive(0);
      setCaret(position);
    },
    onLeave: () => setCaret(null),
  };
}
