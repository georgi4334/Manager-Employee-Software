import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { BottomToast } from './toast';

const toast = { stamp: 1, dismissLabel: 'Dismiss', onDismiss: () => {} };

it('offers one thing to do about the message', async () => {
  const onClick = vi.fn();
  render(<BottomToast {...toast} message="Archived" action={{ label: 'Undo', onClick }} />);
  expect(screen.getByRole('status')).toHaveTextContent('Archived');
  await userEvent.setup().click(screen.getByRole('button', { name: 'Undo' }));
  expect(onClick).toHaveBeenCalledOnce();
});

it('has only the button to close it otherwise, also after a message with an action', () => {
  const { rerender } = render(
    <BottomToast {...toast} message="Archived" action={{ label: 'Undo', onClick: () => {} }} />,
  );
  rerender(<BottomToast {...toast} stamp={2} message="Saved" />);
  expect(screen.getByRole('status')).toHaveTextContent('Saved');
  expect(screen.getAllByRole('button')).toHaveLength(1);
  expect(screen.getByRole('button', { name: 'Dismiss' })).toBeInTheDocument();
});
