import { commentParts, type TaskComment } from '@intime/contracts';
import { Fragment } from 'react';
import { LinkedText } from '@/components/ui/linked-text';

/** A comment as it reads: links can be opened, mentions show the name the person has now. */
export function CommentText({ comment }: { comment: TaskComment }) {
  return (
    <p className="whitespace-pre-wrap break-words text-sm">
      {commentParts(comment.text).map((part, index) => {
        if ('text' in part) {
          return (
            <Fragment key={index}>
              <LinkedText text={part.text} />
            </Fragment>
          );
        }
        const person = comment.mentions.find((mentioned) => mentioned.id === part.mention);
        return (
          <strong key={index} className="font-semibold text-primary">
            @{person ? `${person.firstName} ${person.lastName}` : '—'}
          </strong>
        );
      })}
    </p>
  );
}
