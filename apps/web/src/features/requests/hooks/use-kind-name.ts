import type { RequestKindLabel } from '@intime/contracts';
import { useTranslation } from 'react-i18next';

/** The workspace's own name of a kind, else the translated name of a built-in one. */
export function useKindName() {
  const { t } = useTranslation('requests');
  return ({ key, name }: Pick<RequestKindLabel, 'key' | 'name'>) =>
    name ?? (key ? t(`kind.${key}`) : '');
}
