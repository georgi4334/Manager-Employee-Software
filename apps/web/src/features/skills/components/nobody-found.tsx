import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/card';
import type { Suggestion } from '../utils/people-search';

/** An empty list. When the typed name is the name of a skill, that is offered instead. */
export function NobodyFound({
  text,
  skills,
  onPick,
}: {
  text: string;
  skills: readonly Suggestion[];
  onPick: (suggestion: Suggestion) => void;
}) {
  const { t } = useTranslation('skills');
  if (skills.length === 0) {
    return (
      <Card className="py-10 text-center">
        <p className="font-medium">{t('empty')}</p>
      </Card>
    );
  }
  return (
    <Card className="space-y-3 py-10 text-center">
      <p className="break-words font-medium">{t('people.noName', { text: text.trim() })}</p>
      <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
        <p id="who-knows">{t('people.whoKnows')}</p>
        <ul aria-labelledby="who-knows" className="flex min-w-0 flex-wrap justify-center gap-2">
          {skills.map((skill) => (
            <li key={skill.id} className="min-w-0">
              <button
                type="button"
                onClick={() => onPick(skill)}
                className="min-h-11 max-w-full break-words rounded-full border border-border px-4 font-medium hover:bg-accent hover:text-accent-foreground"
              >
                {skill.name}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
