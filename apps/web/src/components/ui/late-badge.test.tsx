import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { initTestI18n } from '@/testing/i18n';
import { LateBadge } from './late-badge';

describe('LateBadge', () => {
  it('says "Late" by default, in the solid danger pair', async () => {
    await initTestI18n();
    render(<LateBadge />);
    const badge = screen.getByText('Late').parentElement!;
    expect(badge).toHaveClass('bg-danger', 'text-danger-foreground');
    // the icon is decoration: the word is what is read
    expect(badge.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('writes a more precise text when given one', async () => {
    await initTestI18n();
    render(<LateBadge>3 days late</LateBadge>);
    expect(screen.getByText('3 days late')).toBeInTheDocument();
    expect(screen.queryByText('Late')).not.toBeInTheDocument();
  });

  it('is translated', async () => {
    await initTestI18n('de');
    render(<LateBadge />);
    expect(screen.getByText('Überfällig')).toBeInTheDocument();
  });
});
