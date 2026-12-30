import { todayIn } from '@intime/contracts';
import { useCurrentUser } from '@/lib/auth';

/** The person's own time zone, else the browser's. */
export function useTimeZone(): string {
  const { data: user } = useCurrentUser();
  return user?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** Today (YYYY-MM-DD) where the person is. */
export const useToday = (): string => todayIn(useTimeZone());
