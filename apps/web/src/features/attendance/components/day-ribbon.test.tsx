import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DayRibbon } from './day-ribbon';

const closed = { startTime: '08:12', endTime: '12:12', open: false, minutes: 240 };
const running = { startTime: '12:48', endTime: null, open: true, minutes: null };

/** The figures under the ribbon, as "label: value" pairs. */
function facts(): string[] {
  const list = screen.getByLabelText('The day in figures');
  // valid <dl>: each group is a <div> directly in the list holding only <dt> and <dd> (axe definition-list)
  for (const group of Array.from(list.children)) {
    expect(group.tagName).toBe('DIV');
    expect(Array.from(group.children).map((child) => child.tagName)).toEqual(['DT', 'DD']);
  }
  return within(list)
    .getAllByRole('term')
    .map((term) => `${term.textContent}: ${term.nextElementSibling?.textContent}`);
}

describe('DayRibbon', () => {
  it('shows the open record up to now, the break and when the target will be reached', () => {
    render(
      <DayRibbon records={[closed, running]} minutes={340} target={480} level="in_progress" />,
    );
    const ribbon = screen.getByTestId('day-ribbon');
    expect(ribbon).toHaveAttribute('aria-hidden', 'true');
    expect(ribbon).toHaveTextContent('Now 14:28');
    expect(facts()).toEqual(['Target: 8 h', 'Target at: 16:48if you keep going', 'Breaks: 36 min']);
  });

  it('says when a finished day reached the target, and what was over, in short durations', () => {
    render(
      <DayRibbon
        records={[closed, { startTime: '12:48', endTime: '18:00', open: false, minutes: 312 }]}
        minutes={552}
        target={480}
        level="over"
      />,
    );
    expect(screen.queryByText(/^Now /)).not.toBeInTheDocument();
    expect(facts()).toEqual([
      'Target: 8 h',
      'Target reached: 16:48',
      'Breaks: 36 min',
      'Over target: +1 h 12 min',
    ]);
    expect(screen.getByText('+1 h 12 min').parentElement).not.toHaveClass('text-danger');
  });

  it('says what is still to go on a short day, and names no target time', () => {
    render(<DayRibbon records={[closed]} minutes={240} target={480} level="short" />);
    expect(facts()).toEqual(['Target: 8 h', 'Still to go: 4 h']);
  });

  it('on a day off says only what was recorded', () => {
    render(<DayRibbon records={[closed]} minutes={250} target={0} level="complete" />);
    expect(facts()).toEqual(['Day off: 4 h 10 minrecorded']);
  });
});
