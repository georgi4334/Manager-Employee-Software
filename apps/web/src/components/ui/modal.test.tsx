import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { initTestI18n } from '@/testing/i18n';
import { Modal, useDialogBusy } from './modal';

function Harness({ onClose = () => {} }: { onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open it</button>
      <Modal
        open={open}
        title="Details"
        subtitle="More"
        onClose={() => {
          onClose();
          setOpen(false);
        }}
      >
        <button>First</button>
        <button>Last</button>
      </Modal>
    </>
  );
}

/** A dialog whose form sends on "Send"; "Answer" outside stands for the server. */
function Sending({ prop = false }: { prop?: boolean }) {
  const [open, setOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button onClick={() => setBusy(false)}>Answer</button>
      <Modal open={open} title="Send it" onClose={() => setOpen(false)} busy={prop && busy}>
        {prop ? null : <Busy busy={busy} />}
        <button disabled={busy} onClick={() => setBusy(true)}>
          Send
        </button>
      </Modal>
    </>
  );
}
function Busy({ busy }: { busy: boolean }) {
  useDialogBusy(busy);
  return null;
}

describe('Modal', () => {
  it('opens as a named dialog, closes with Escape and gives the focus back', async () => {
    await initTestI18n('en');
    render(<Harness />);
    const user = userEvent.setup();
    const opener = screen.getByRole('button', { name: 'Open it' });
    await user.click(opener);
    const dialog = await screen.findByRole('dialog', { name: 'Details' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(document.body).toHaveStyle({ overflow: 'hidden' });
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body).not.toHaveStyle({ overflow: 'hidden' });
    expect(opener).toHaveFocus();
  });

  it('closes with the close button and with a click on the backdrop, not on the card', async () => {
    await initTestI18n('en');
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Open it' }));
    await user.click(await screen.findByText('More'));
    expect(onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Open it' }));
    const backdrop = document.querySelector('.motion-fade')!;
    await user.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each([
    ['its own `busy`', true],
    ['content that calls `useDialogBusy`', false],
  ])('cannot be closed while sending (%s), and can afterwards', async (_, prop) => {
    await initTestI18n('en');
    render(<Sending prop={prop} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Send' }));
    const dialog = screen.getByRole('dialog', { name: 'Send it' });
    const close = screen.getByRole('button', { name: 'Close' });
    expect(close).toBeDisabled();
    await user.keyboard('{Escape}');
    await user.click(document.querySelector('.motion-fade')!);
    expect(dialog).toBeInTheDocument();

    fireEvent.click(screen.getByText('Answer'));
    expect(close).toBeEnabled();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('holds the focus while sending and gives it back to the button', async () => {
    await initTestI18n('en');
    render(<Sending />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Send' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveFocus();
    await user.tab(); // nothing in it can take the focus now
    expect(dialog).toHaveFocus();
    await user.click(document.querySelector('.motion-fade')!);
    expect(dialog).toHaveFocus();
    fireEvent.click(screen.getByText('Answer'));
    expect(screen.getByRole('button', { name: 'Send' })).toHaveFocus();
  });

  it('leaves the focus in a field that can still be used while sending', async () => {
    await initTestI18n('en');
    const { rerender } = render(
      <Modal open title="Send it" onClose={() => {}}>
        <input aria-label="Words" />
      </Modal>,
    );
    const field = screen.getByLabelText('Words');
    field.focus();
    rerender(
      <Modal open busy title="Send it" onClose={() => {}}>
        <input aria-label="Words" />
      </Modal>,
    );
    expect(field).toHaveFocus();
  });

  it('keeps Tab inside the dialog', async () => {
    await initTestI18n('en');
    render(<Harness />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Open it' }));
    await screen.findByRole('dialog');
    const last = screen.getByRole('button', { name: 'Last' });
    last.focus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(last).toHaveFocus();
  });
});
