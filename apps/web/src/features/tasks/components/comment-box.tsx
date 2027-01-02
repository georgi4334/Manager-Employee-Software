import {
  MAX_COMMENT_MENTIONS,
  MAX_COMMENT_TEXT,
  commentRequestSchema,
  type CommentRequest,
} from '@intime/contracts';
import { AtSign } from 'lucide-react';
import { useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/utils/cn';
import { useMentions } from '../hooks/use-mentions';
import { hasOpenMention, withTokens, type Mentionable } from '../utils/mentions';
import { MentionList } from './mention-list';

interface CommentBoxProps {
  label: string;
  text: string;
  onText: (text: string) => void;
  /** Who can be mentioned. */
  people: readonly Mentionable[];
  /** The server was asked, and there is nobody to mention. */
  alone?: boolean;
  /** Somebody writes here: time to ask for the people. */
  onFocus?: () => void;
  /** Given while the people are not known, because they are on their way or could not be loaded: asks for them (again). */
  askPeople?: () => void;
  sending: boolean;
  /** Why the server refused it. */
  error?: string;
  submitLabel: string;
  onSubmit: (body: CommentRequest) => void;
  /** Beside the send button: who reads it, or a way out. */
  children?: ReactNode;
  autoFocus?: boolean;
  className?: string;
}

/** Writes or changes a comment. Enter makes a new line, Ctrl+Enter sends, @ offers people. */
export function CommentBox({
  label,
  text,
  onText,
  people,
  alone = false,
  onFocus,
  askPeople,
  sending,
  error,
  submitLabel,
  onSubmit,
  children,
  autoFocus,
  className,
}: CommentBoxProps) {
  const { t } = useTranslation('tasks');
  const id = useId();
  const [problem, setProblem] = useState<'tooLong' | 'too_many_mentions' | 'no_names' | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const mentions = useMentions({
    field,
    text,
    people,
    onText: (next) => {
      setProblem(null);
      onText(next);
    },
  });
  const open = mentions.found.length > 0;
  const nobody = alone && mentions.asking;
  const message =
    problem === 'tooLong'
      ? t('comments.problem.tooLong', { max: MAX_COMMENT_TEXT })
      : problem === 'too_many_mentions'
        ? t('comments.problem.tooManyMentions', { max: MAX_COMMENT_MENTIONS })
        : problem === 'no_names' && askPeople
          ? t('comments.problem.noNames')
          : error;

  const submit = () => {
    if (sending || !text.trim()) return;
    const stored = withTokens(text, people);
    if (askPeople && hasOpenMention(stored)) {
      // sent like this it would be a name and no mention, and nobody would be told
      setProblem('no_names');
      return askPeople();
    }
    const body = commentRequestSchema.safeParse({ text: stored });
    if (body.success) return onSubmit(body.data);
    setProblem(body.error.issues[0]?.message === 'tooLong' ? 'tooLong' : 'too_many_mentions');
  };

  return (
    <form
      className={cn('space-y-2', className)}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Textarea
        ref={field}
        id={id}
        rows={2}
        value={text}
        readOnly={sending}
        invalid={Boolean(message)}
        placeholder={t('comments.placeholder')}
        className="field-sizing-content max-h-60 min-h-20"
        autoComplete="off"
        // the person opened this box to write in it
        autoFocus={autoFocus}
        aria-describedby={message ? `${id}-error` : undefined}
        aria-autocomplete="list"
        aria-controls={open ? mentions.listId : undefined}
        aria-activedescendant={open ? mentions.optionId(mentions.current) : undefined}
        onFocus={onFocus}
        onBlur={mentions.onLeave}
        onSelect={(event) => mentions.onCaret(event.currentTarget.selectionStart)}
        onChange={(event) => mentions.onChange(event.target.value, event.target.selectionStart)}
        onKeyDown={(event) => {
          if (mentions.onKeyDown(event)) return;
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            submit();
          }
        }}
      />
      {open && <MentionList mentions={mentions} />}
      <p role="status" className={nobody ? 'text-sm text-muted-foreground' : 'sr-only'}>
        {open && t('comments.found', { count: mentions.found.length })}
        {nobody && t('comments.nobody')}
      </p>
      {message && (
        <p id={`${id}-error`} role="alert" className="text-sm text-danger">
          {message}
        </p>
      )}
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('comments.mention')}
          title={t('comments.mention')}
          disabled={sending}
          onMouseDown={(event) => event.preventDefault()}
          onClick={mentions.start}
        >
          <AtSign className="size-5" aria-hidden="true" />
        </Button>
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2">
          {children}
          <Button type="submit" disabled={sending || !text.trim()}>
            {submitLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}
