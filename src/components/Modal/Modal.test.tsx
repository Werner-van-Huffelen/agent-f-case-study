// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

afterEach(cleanup);

import { useState } from 'react';
import { Modal } from './Modal';

function Harness({ onConfirm = () => {} }: { onConfirm?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>opener</button>
      <Modal open={open} onCancel={() => setOpen(false)} onConfirm={onConfirm} title="Confirm"
        description="Sure?" confirmLabel="Yes" cancelLabel="No">
        <input aria-label="note" />
      </Modal>
    </>
  );
}

describe('Modal', () => {
  it('is a modal dialog with a name and description, focusing Cancel first', () => {
    render(<Harness />);
    fireEvent.click(screen.getByText('opener'));
    const dialog = screen.getByRole('dialog', { name: 'Confirm' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-describedby')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'No' }));
  });

  it('cancels on Esc and returns focus to the opener', () => {
    render(<Harness />);
    const opener = screen.getByText('opener');
    opener.focus();
    fireEvent.click(opener);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('traps Tab inside the dialog', () => {
    render(<Harness />);
    fireEvent.click(screen.getByText('opener'));
    const yes = screen.getByRole('button', { name: 'Yes' });
    yes.focus();
    fireEvent.keyDown(yes, { key: 'Tab' });
    expect(document.activeElement).toBe(screen.getByLabelText('note'));
    fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(yes);
  });

  it('confirms with the primary button', () => {
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} />);
    fireEvent.click(screen.getByText('opener'));
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(onConfirm).toHaveBeenCalled();
  });

  it('ignores Esc while confirming', () => {
    const onCancel = vi.fn();
    render(
      <Modal open onCancel={onCancel} onConfirm={() => {}} title="T" confirmLabel="Yes" cancelLabel="No"
        confirming confirmingLabel="Working" />,
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});
