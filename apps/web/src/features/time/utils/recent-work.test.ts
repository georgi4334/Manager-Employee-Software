import type { TimeEntry } from '@intime/contracts';
import { lastLoggedDay, recentTargets } from './recent-work';

const project = (code: string): TimeEntry['project'] => ({
  id: code,
  code,
  name: `${code} project`,
});

let count = 0;
/** An entry as the API sends it; `minutes: null` is a running timer. */
function entry(
  workDate: string,
  code: string,
  task: string | null = null,
  minutes: number | null = 60,
): TimeEntry {
  count += 1;
  return {
    id: `entry-${count}`,
    employee: { id: 'eva', firstName: 'Eva', lastName: 'Employee' },
    project: project(code),
    task: task ? { id: task, key: task } : null,
    workDate,
    minutes,
    isBillable: true,
    note: null,
    source: minutes === null ? 'timer' : 'manual',
    startedAt: null,
    running: minutes === null,
    canEdit: minutes !== null,
  };
}
const week = (...entries: TimeEntry[]) => ({ entries });
const names = (targets: ReturnType<typeof recentTargets>) =>
  targets.map(({ project: { code }, task }) => (task ? `${code}/${task.key}` : code));

describe('recentTargets', () => {
  it('names the last different projects and tasks, newest first', () => {
    const weeks = [
      week(
        entry('2026-10-05', 'WEB'),
        entry('2026-10-06', 'APP'),
        entry('2026-10-06', 'WEB', 'WEB-12'),
      ),
    ];
    expect(names(recentTargets(weeks))).toEqual(['WEB/WEB-12', 'APP', 'WEB']);
  });

  it('names nothing twice, whenever it was logged again', () => {
    const weeks = [
      week(entry('2026-10-05', 'WEB'), entry('2026-10-06', 'APP'), entry('2026-10-07', 'WEB')),
      week(entry('2026-09-28', 'APP'), entry('2026-09-29', 'OPS')),
    ];
    expect(names(recentTargets(weeks))).toEqual(['WEB', 'APP', 'OPS']);
  });

  it('takes a task and its project as two different things', () => {
    const weeks = [week(entry('2026-10-05', 'WEB', 'WEB-1'), entry('2026-10-06', 'WEB'))];
    expect(names(recentTargets(weeks))).toEqual(['WEB', 'WEB/WEB-1']);
  });

  it('stops at three, or at the number asked for', () => {
    const weeks = [
      week(entry('2026-10-05', 'A'), entry('2026-10-05', 'B')),
      week(entry('2026-09-28', 'C'), entry('2026-09-29', 'D')),
    ];
    expect(names(recentTargets(weeks))).toEqual(['B', 'A', 'D']);
    expect(names(recentTargets(weeks, 1))).toEqual(['B']);
  });

  it('leaves out a running timer and answers nothing without entries', () => {
    expect(recentTargets([week(entry('2026-10-05', 'WEB', null, null))])).toEqual([]);
    expect(recentTargets([week(), week()])).toEqual([]);
    expect(recentTargets([])).toEqual([]);
  });

  it('does not change the order of the week it was given', () => {
    const given = week(entry('2026-10-05', 'A'), entry('2026-10-06', 'B'));
    recentTargets([given]);
    expect(given.entries.map((e) => e.project.code)).toEqual(['A', 'B']);
  });
});

describe('lastLoggedDay', () => {
  it('is the nearest day before with hours, with everything logged on it', () => {
    const given = week(
      entry('2026-10-05', 'WEB'),
      entry('2026-10-06', 'WEB', null, 300),
      entry('2026-10-06', 'APP', null, 150),
      entry('2026-10-08', 'OPS'),
    );
    expect(lastLoggedDay(given, '2026-10-08')).toEqual({
      date: '2026-10-06',
      entries: [given.entries[1], given.entries[2]],
      minutes: 450,
    });
  });

  it('never takes the day itself or a later one', () => {
    const given = week(entry('2026-10-06', 'WEB'), entry('2026-10-07', 'WEB'));
    expect(lastLoggedDay(given, '2026-10-06')).toBeNull();
    expect(lastLoggedDay(given, '2026-10-05')).toBeNull();
  });

  it('skips a day that only has a running timer', () => {
    const given = week(entry('2026-10-05', 'WEB'), entry('2026-10-06', 'APP', null, null));
    expect(lastLoggedDay(given, '2026-10-07')?.date).toBe('2026-10-05');
    expect(lastLoggedDay(week(entry('2026-10-06', 'APP', null, null)), '2026-10-07')).toBeNull();
  });

  it('leaves the running timer of a day out of its hours', () => {
    const given = week(
      entry('2026-10-06', 'WEB', null, 90),
      entry('2026-10-06', 'APP', null, null),
    );
    expect(lastLoggedDay(given, '2026-10-07')).toEqual({
      date: '2026-10-06',
      entries: [given.entries[0]],
      minutes: 90,
    });
  });

  it('is nothing in an empty week', () => {
    expect(lastLoggedDay(week(), '2026-10-07')).toBeNull();
  });
});
