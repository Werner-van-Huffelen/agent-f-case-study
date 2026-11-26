// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

afterEach(cleanup);

import { useState } from 'react';
import { SlideoutPanel } from './SlideoutPanel';

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>opener</button>
      <SlideoutPanel open={open} onClose={() => setOpen(false)} title="Panel" closeLabel="Close">
        <p>content</p>
      </SlideoutPanel>
    </>
  );
}

describe('SlideoutPanel', () => {
  it('renders nothing when closed and a titled dialog when open', () => {
    render(<Harness />);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByText('opener'));
    expect(screen.getByRole('dialog', { name: 'Panel' })).toBeTruthy();
  });

  it('closes on Esc and returns focus to the opener', () => {
    render(<Harness />);
    const opener = screen.getByText('opener');
    opener.focus();
    fireEvent.click(opener);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('closes with the close button and shows tabs when given', () => {
    const onClose = vi.fn();
    render(
      <SlideoutPanel
        open
        onClose={onClose}
        title="P"
        closeLabel="Close"
        tabs={{ items: [{ key: 'a', label: 'A' }], value: 'a', onChange: () => {}, ariaLabel: 'T' }}
      />,
    );
    expect(screen.getByRole('tab', { name: 'A' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });
});
