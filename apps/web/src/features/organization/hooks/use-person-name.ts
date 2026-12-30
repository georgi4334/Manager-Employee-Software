import { useTranslation } from 'react-i18next';

export function usePersonName() {
  const { t } = useTranslation('organization');
  return (person: { firstName: string; lastName: string } | null | undefined, empty?: string) =>
    person ? `${person.firstName} ${person.lastName}` : (empty ?? t('none'));
}
