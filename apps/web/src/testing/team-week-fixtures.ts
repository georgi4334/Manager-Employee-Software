import {
  addDays,
  TEAM_DAY_STATES,
  todayIn,
  weekStartOf,
  type CurrentUser,
  type PlannedDayRequest,
  type TeamDayState,
  type TeamWeek,
  type UsualWeekRequest,
  type WorkPlace,
} from '@intime/contracts';
import { http, HttpResponse } from 'msw';
import { API, server, signedInHandlers, userWithRole } from './server';

const uuid = (n: number) => `0192f5a0-0000-7000-8000-${String(n).padStart(12, '0')}`;

export const TODAY = todayIn('Europe/Berlin');
export const THIS_WEEK = weekStartOf(TODAY);

export const withTeamWeek = (user: CurrentUser = userWithRole('employee')): CurrentUser => ({
  ...user,
  workspace: { ...user.workspace, teamWeek: true },
});

export const person = (
  n: number,
  firstName: string,
  states: TeamDayState[],
  half: number[] = [],
) => ({
  employee: { id: uuid(n), firstName, lastName: 'Novak' },
  states,
  half,
});
type Mate = ReturnType<typeof person>;

export const TEAM = [
  person(1, 'Anna', ['office', 'office', 'remote', 'away', 'unset'], [1]),
  person(2, 'Ben', ['remote', 'office', 'field', 'office', 'away']),
];

/** The week of the API with an own plan that can be changed; records what was sent. */
export function serveTeamWeek({
  user = withTeamWeek(),
  team = TEAM,
  pageSize = 20,
  planning = true,
  failFirst = false,
}: {
  user?: CurrentUser;
  team?: Mate[];
  pageSize?: number;
  planning?: boolean;
  failFirst?: boolean;
} = {}) {
  let usual: (WorkPlace | null)[] = ['office', 'office', null, 'remote', 'remote', null, null];
  const changed: Record<string, WorkPlace> = {};
  const sent: unknown[] = [];
  const weeks: string[] = [];
  let failing = failFirst;

  server.use(
    ...signedInHandlers(user),
    http.get(`${API}/team-week`, ({ request }) => {
      const params = new URL(request.url).searchParams;
      const from = params.get('from')!;
      const skip = Number(params.get('skip') ?? 0);
      weeks.push(from);
      if (failing) {
        failing = false;
        return HttpResponse.json(
          { error: { code: 'INTERNAL_ERROR', message: 'x', status: 500, requestId: 'r' } },
          { status: 500 },
        );
      }
      const days = [0, 1, 2, 3, 4].map((i) => addDays(from, i));
      const body: TeamWeek = {
        from,
        today: TODAY,
        days,
        me: planning
          ? {
              // Friday is a day away
              days: days.map((date, i) => ({
                date,
                state: i === 4 ? 'away' : (changed[date] ?? usual[i] ?? 'unset'),
                half: false,
                changed: date in changed,
              })),
              usual,
              works: [true, true, true, true, true, false, false],
              canPlan: true,
            }
          : null,
        items: team.slice(skip, skip + pageSize).map(({ employee, states, half }) => ({
          employee,
          days: days.map((date, i) => ({ date, state: states[i]!, half: half.includes(i) })),
        })),
        total: team.length,
        skip,
        take: pageSize,
        counts: days.map((date, i) => ({
          date,
          ...(Object.fromEntries(
            TEAM_DAY_STATES.map((s) => [s, team.filter((p) => p.states[i] === s).length]),
          ) as Record<TeamDayState, number>),
        })),
      };
      return HttpResponse.json(body);
    }),
    http.put(`${API}/team-week/usual`, async ({ request }) => {
      const body = (await request.json()) as UsualWeekRequest;
      sent.push(body);
      usual = body.places;
      return new HttpResponse(null, { status: 204 });
    }),
    http.put(`${API}/team-week/days/:date`, async ({ request, params }) => {
      const { place } = (await request.json()) as PlannedDayRequest;
      const date = String(params.date);
      sent.push({ date, place });
      if (place) changed[date] = place;
      else delete changed[date];
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return { sent, weeks };
}
