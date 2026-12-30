import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ChartValues } from './chart-values';
import { HBars } from './h-bars';
import { Heatmap } from './heatmap';
import { Legend } from './legend';
import { MiniColumns } from './mini-columns';
import { PieChart } from './pie-chart';
import { SegmentBar } from './segment-bar';
import { StackedColumns } from './stacked-columns';
import { Timeline } from './timeline';
import { TrendLine } from './trend-line';

describe('chart pieces', () => {
  it('a segmented bar draws only the parts above zero, hidden from screen readers', () => {
    const { container } = render(
      <SegmentBar
        segments={[
          { key: 'a', value: 3, slot: 1, title: 'Vacation: 3 days' },
          { key: 'b', value: 0, slot: 2, title: 'Sick: 0 days' },
          { key: 'c', value: 1, slot: 3, title: 'Other: 1 day' },
        ]}
      />,
    );
    const bar = container.firstElementChild!;
    expect(bar).toHaveAttribute('aria-hidden', 'true');
    expect(bar.children).toHaveLength(2);
    expect(bar.children[0]).toHaveAttribute('title', 'Vacation: 3 days');
    expect(bar.children[0]).toHaveClass('bg-chart-1');
    expect(bar.children[0] as HTMLElement).toHaveStyle({ flexGrow: '3' });
  });

  it('an empty segmented bar is an empty track', () => {
    const { container } = render(<SegmentBar segments={[]} />);
    expect(container.firstElementChild).toHaveClass('bg-surface-muted');
  });

  it('a legend writes every name and value in text', () => {
    render(
      <Legend
        items={[
          { key: 'a', label: 'Vacation', value: '3 days', slot: 1 },
          { key: 'b', label: 'Sick leave', value: '1 day', slot: 2 },
        ]}
      />,
    );
    const items = screen.getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Vacation3 days');
    expect(items[1]).toHaveTextContent('Sick leave1 day');
  });

  it('stacked columns carry the target line with its name and number', () => {
    const { container } = render(
      <StackedColumns
        max={600}
        target={{ value: 480, label: '8 h' }}
        columns={[
          {
            key: 'mon',
            label: 'Mon',
            text: '9:00',
            segments: [
              { key: 'b', value: 360, slot: 1, title: 'Billable 6:00' },
              { key: 'n', value: 180, slot: 8, title: 'Not billable 3:00' },
            ],
          },
          { key: 'tue', label: 'Tue', text: '0:00', segments: [] },
        ]}
      />,
    );
    expect(screen.getByText('8 h')).toBeInTheDocument();
    const line = screen.getByText('8 h').parentElement!;
    expect(line).toHaveStyle({ bottom: '80%' });
    expect(container.querySelector('[title="Billable 6:00"]')).toHaveClass('bg-chart-1');
    expect(screen.getByText('9:00')).toBeInTheDocument();
  });

  it('a trend line labels its average and end value, and nothing for no points', () => {
    const { rerender, container } = render(
      <TrendLine
        max={100}
        average={{ value: 50, label: 'Average 50' }}
        endText="80"
        points={[
          { key: '1', label: 'Week 1', value: 20, title: 'Week 1: 20' },
          { key: '2', label: 'Week 2', value: 80, title: 'Week 2: 80' },
        ]}
      />,
    );
    expect(screen.getByText('Average 50')).toBeInTheDocument();
    expect(screen.getByText('80')).toBeInTheDocument();
    expect(screen.getByText('Week 1')).toBeInTheDocument();
    expect(container.querySelectorAll('title')).toHaveLength(2);
    rerender(<TrendLine max={100} points={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('horizontal bars are a list of names and values with the tone and target', () => {
    const { container } = render(
      <HBars
        max={150}
        target={100}
        items={[
          {
            key: 'a',
            label: 'Apollo',
            value: 120,
            text: '120 %',
            tone: 'danger',
            note: 'Over budget',
          },
          { key: 'b', label: 'Zeus', value: 40, text: '40 %' },
        ]}
      />,
    );
    const rows = within(screen.getAllByRole('list')[0]!).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Apollo120 %');
    expect(rows[0]).toHaveTextContent('Over budget');
    expect(container.querySelector('.bg-danger')).not.toBeNull();
    expect(container.querySelector('.bg-chart-2')).not.toBeNull();
    expect(container.querySelectorAll('.border-dashed')).toHaveLength(2);
  });

  it('a heatmap draws one cell per person-day by level', () => {
    const { container } = render(
      <Heatmap
        columns={[
          { key: 'd1', label: 'Mon' },
          { key: 'd2', label: 'Tue' },
        ]}
        rows={[
          {
            key: 'p1',
            label: 'Ann Lee',
            cells: [
              { key: 'd1', level: 'over', title: 'Mon: over-booked' },
              { key: 'd2', level: 'free', title: 'Tue: free' },
            ],
          },
        ]}
      />,
    );
    expect(container.querySelector('[title="Mon: over-booked"]')).toHaveClass('bg-danger');
    expect(container.querySelector('[title="Tue: free"]')).toHaveClass('bg-chart-seq-1');
  });

  it('a timeline places each range on its own days, clipped at the edges', () => {
    const days = ['2026-12-22', '2026-12-23', '2026-12-24'];
    const { container } = render(
      <Timeline
        days={days}
        dayLabels={['22', '23', '24']}
        todayLabel="Today"
        lanes={[
          {
            key: 'ann',
            label: 'Ann',
            ranges: [
              {
                key: 'r2',
                from: '2026-12-24',
                to: '2027-01-02',
                title: 'Ann: 24 Dec – 2 Jan',
                slot: 2,
              },
              {
                key: 'r1',
                from: '2026-12-20',
                to: '2026-12-22',
                title: 'Ann: 20 – 22 Dec',
                slot: 1,
              },
            ],
          },
        ]}
      />,
    );
    const later = container.querySelector<HTMLElement>('[title="Ann: 24 Dec – 2 Jan"]')!;
    const earlier = container.querySelector<HTMLElement>('[title="Ann: 20 – 22 Dec"]')!;
    expect(later).toHaveStyle({ gridColumn: '4 / 5' });
    expect(later).toHaveClass('rounded-r-none', 'bg-chart-2');
    expect(earlier).toHaveStyle({ gridColumn: '2 / 3' });
    expect(earlier).toHaveClass('rounded-l-none', 'bg-chart-1');
  });

  it('lists the values for screen readers', () => {
    render(<ChartValues label="Hours per day" items={['Mon 8:00', 'Tue 6:30']} />);
    const list = screen.getByRole('list', { name: 'Hours per day' });
    expect(list).toHaveClass('sr-only');
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
  });

  it('a pie draws one slice per part above zero, in its slot colour, hidden from screen readers', () => {
    const { container } = render(
      <PieChart
        slices={[
          { key: 'office', value: 30, slot: 1, title: 'Office: 30' },
          { key: 'remote', value: 0, slot: 2, title: 'Remote: 0' },
          { key: 'field', value: 10, slot: 3, title: 'Field: 10' },
        ]}
      />,
    );
    const svg = container.querySelector('svg')!;
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    const paths = svg.querySelectorAll('path');
    expect(paths).toHaveLength(2);
    expect(paths[0]).toHaveAttribute('fill', 'var(--chart-1)');
    expect(paths[1]).toHaveAttribute('fill', 'var(--chart-3)');
    expect(paths[1]!.querySelector('title')).toHaveTextContent('Field: 10');
  });

  it('a donut draws ring slices with the total in its centre', () => {
    const { container } = render(
      <PieChart
        hole={0.6}
        slices={[
          { key: 'office', value: 30, slot: 1, title: 'Office: 30' },
          { key: 'remote', value: 10, slot: 2, title: 'Remote: 10' },
        ]}
      >
        <span>40 records</span>
      </PieChart>,
    );
    const paths = container.querySelectorAll('svg path');
    expect(paths).toHaveLength(2);
    expect(paths[0]).toHaveAttribute('fill-rule', 'evenodd');
    expect(paths[0]!.getAttribute('d')).not.toContain('M 50 50');
    expect(screen.getByText('40 records')).toBeVisible();
  });

  it('mini columns: future days are empty slots, over days carry the status fill, today is marked', () => {
    const { container } = render(
      <MiniColumns
        max={600}
        reference={{ value: 480, label: '8 h' }}
        columns={[
          { key: 'mon', label: 'M', title: 'Monday: 8:00', value: 480 },
          {
            key: 'tue',
            label: 'T',
            title: 'Tuesday: 10:00',
            value: 600,
            state: 'over',
            today: true,
          },
          { key: 'wed', label: 'W', title: 'Wednesday: not yet', value: 300, state: 'future' },
        ]}
      />,
    );
    const root = container.firstElementChild!;
    expect(root).toHaveAttribute('aria-hidden', 'true');
    const cols = container.querySelectorAll('[data-state]');
    expect(cols).toHaveLength(3);
    expect(cols[1]).toHaveAttribute('data-today', 'true');
    expect(cols[1]!.querySelector('.bg-danger')).not.toBeNull();
    // the future day has no fill, whatever its value
    expect(cols[2]!.querySelector('.motion-grow-y')).toBeNull();
    expect(cols[0]!.querySelector('.motion-grow-y')).not.toBeNull();
    expect(root).toHaveTextContent('8 h');
  });
});
