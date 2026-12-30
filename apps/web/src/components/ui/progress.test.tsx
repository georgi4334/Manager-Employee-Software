import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TargetBar, targetScale } from './progress';

const parts = (container: HTMLElement) => {
  const bar = container.querySelector<HTMLElement>('[data-testid="target-bar"]')!;
  const spans = [...bar.children] as HTMLElement[];
  return {
    bar,
    fill: spans[1]!,
    overflow: bar.querySelector<HTMLElement>('.bar-overflow'),
    marker: spans.find((s) => s.className.includes('bg-foreground')) ?? null,
  };
};

describe('targetScale', () => {
  it('leaves a quarter past the target, or reaches the value when it is further', () => {
    expect(targetScale(100, 480)).toBe(600);
    expect(targetScale(700, 480)).toBe(700);
    expect(targetScale(0, 0)).toBe(1);
  });
});

describe('TargetBar', () => {
  it('fills up to the value below the target, with the marker and no stripes', () => {
    const { container } = render(<TargetBar value={240} target={480} />);
    const { bar, fill, overflow, marker } = parts(container);
    expect(bar).toHaveAttribute('aria-hidden', 'true');
    expect(fill).toHaveStyle({ width: '40%' });
    expect(overflow).toBeNull();
    expect(marker!).toHaveStyle({ left: '80%' });
  });

  it('stripes the part past the target', () => {
    const { container } = render(<TargetBar value={600} target={480} />);
    const { fill, overflow, marker } = parts(container);
    expect(fill).toHaveStyle({ width: '80%' });
    expect(overflow!).toHaveStyle({ left: '80%' });
    expect(overflow!).toHaveStyle({ width: '20%' });
    expect(marker!).toHaveStyle({ left: '80%' });
  });

  it('has no marker and no stripes without a target', () => {
    const { container } = render(<TargetBar value={120} target={0} scale={480} />);
    const { fill, overflow, marker } = parts(container);
    expect(fill).toHaveStyle({ width: '25%' });
    expect(overflow).toBeNull();
    expect(marker).toBeNull();
  });

  it('never draws outside its track', () => {
    const { container } = render(<TargetBar value={-50} target={480} scale={480} />);
    expect(parts(container).fill).toHaveStyle({ width: '0%' });
  });
});
