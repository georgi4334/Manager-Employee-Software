import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { Crumbs, PathLink } from './path-link';

describe('Crumbs', () => {
  it('reads as one path, with the chevrons hidden and the last part emphasised', () => {
    const { container } = render(<Crumbs parts={['Leave', 'Approvals']} />);
    expect(container).toHaveTextContent('Leave › Approvals');
    // the drawn parts and chevrons are hidden; the spoken text is the whole path
    expect(container.querySelector('svg')?.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(container.querySelector('.sr-only')).toHaveTextContent(/^Leave › Approvals$/);
    expect(screen.getByText('Approvals')).toHaveClass('font-semibold');
    expect(screen.getByText('Leave')).toHaveClass('text-muted-foreground');
  });

  it('shows a single part without a separator', () => {
    const { container } = render(<Crumbs parts={['Reviews']} />);
    expect(container.querySelector('.sr-only')).toHaveTextContent(/^Reviews$/);
    expect(container.querySelector('svg')).toBeNull();
  });
});

describe('PathLink', () => {
  it('is a link named by the lead and the path', () => {
    render(
      <MemoryRouter>
        <PathLink to="/leave?tab=approvals" lead="Open" parts={['Leave', 'Approvals']} />
      </MemoryRouter>,
    );
    const link = screen.getByRole('link', { name: 'Open Leave › Approvals' });
    expect(link).toHaveAttribute('href', '/leave?tab=approvals');
    // "Open" is only read out, never drawn
    expect(screen.getByText('Open Leave › Approvals')).toHaveClass('sr-only');
  });
});
