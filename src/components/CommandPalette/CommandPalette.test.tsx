// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

afterEach(cleanup);

import { useState } from 'react';
import { CommandPalette, useCommandPaletteShortcut } from './CommandPalette';
import { Amount } from '../Amount';
import { SlideoutPanel } from '../SlideoutPanel';

const groups = [
  { key: 'g1', heading: 'Invoices', items: [{ key: 'a', label: 'Alpha' }, { key: 'b', label: 'Beta' }] },
  { key: 'g2', heading: 'Partners', items: [{ key: 'c', label: 'Gamma' }] },
];
const hints = [{ keys: 'Esc', label: 'Close' }];

function Harness({ onSelect = () => {} }: { onSelect?: (k: string) => void }) {
  const [open, setOpen] = useState(false);
  useCommandPaletteShortcut(() => setOpen((o) => !o));
  return (
    <>
      <button>outside</button>
      <CommandPalette
        open={open}
        onClose={() => setOpen(false)}
        title="Search"
        query=""
        onQueryChange={() => {}}
        placeholder="Type to search"
        groups={groups}
        onSelect={(i) => onSelect(i.key)}
        emptyText="Nothing"
        hints={hints}
      />
    </>
  );
}

describe('CommandPalette', () => {
  it('opens with Ctrl+K and focuses the search field', () => {
    render(<Harness />);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    expect(screen.getByRole('dialog', { name: 'Search' })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('combobox'));
    expect(screen.getByText('Invoices')).toBeTruthy();
    expect(screen.getByText('Esc')).toBeTruthy();
  });

  it('opens with Cmd+K too', () => {
    render(<Harness />);
    fireEvent.keyDown(document, { key: 'k', metaKey: true });
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('moves with arrows across groups, wraps, and selects with Enter', () => {
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} />);
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    const input = screen.getByRole('combobox');
    const selected = () => screen.getAllByRole('option').find((o) => o.getAttribute('aria-selected') === 'true')!.textContent;
    expect(selected()).toBe('Alpha');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(selected()).toBe('Gamma');
    expect(input.getAttribute('aria-activedescendant')).toBe(screen.getByRole('option', { name: 'Gamma' }).id);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(selected()).toBe('Alpha');
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith('c');
  });

  it('closes on Esc and returns focus', () => {
    render(<Harness />);
    const outside = screen.getByText('outside');
    outside.focus();
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(outside);
  });

  it('shows the empty text with no results', () => {
    render(
      <CommandPalette open onClose={() => {}} title="S" query="" onQueryChange={() => {}} placeholder="p"
        groups={[]} onSelect={() => {}} emptyText="Nothing" hints={hints} />,
    );
    expect(screen.getByText('Nothing')).toBeTruthy();
  });

  it('renders an Amount passed as meta', () => {
    render(
      <CommandPalette open onClose={() => {}} title="S" query="" onQueryChange={() => {}} placeholder="p"
        groups={[{ key: 'g', heading: 'H', items: [{ key: 'a', label: 'Alpha', meta: <Amount cents={12345} currency="EUR" locale="en-GB" align="start" /> }] }]}
        onSelect={() => {}} emptyText="Nothing" hints={hints} />,
    );
    expect(screen.getByRole('option').querySelector('.ds-amount')).toBeTruthy();
  });

  it('with a panel and a palette open, Esc closes only the top one, then the next', () => {
    function Both() {
      const [panel, setPanel] = useState(true);
      const [palette, setPalette] = useState(false);
      return (
        <>
          <button onClick={() => setPalette(true)}>open palette</button>
          <SlideoutPanel open={panel} onClose={() => setPanel(false)} title="Panel" closeLabel="Close">
            <button onClick={() => setPalette(true)}>inside</button>
          </SlideoutPanel>
          <CommandPalette open={palette} onClose={() => setPalette(false)} title="Search" query="" onQueryChange={() => {}}
            placeholder="p" groups={groups} onSelect={() => {}} emptyText="Nothing" hints={hints} />
        </>
      );
    }
    render(<Both />);
    const inside = screen.getByText('inside');
    inside.focus();
    fireEvent.click(inside);
    expect(screen.getByRole('dialog', { name: 'Search' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Search' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Panel' })).toBeTruthy();
    expect(document.activeElement).toBe(inside);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('returns focus to a fallback when the opener left the document', () => {
    function Gone() {
      const [open, setOpen] = useState(false);
      const [showOpener, setShowOpener] = useState(true);
      return (
        <main>
          {showOpener && <button onClick={() => { setOpen(true); }}>opener</button>}
          <CommandPalette open={open} onClose={() => { setShowOpener(false); setOpen(false); }} title="Search" query=""
            onQueryChange={() => {}} placeholder="p" groups={groups} onSelect={() => {}} emptyText="Nothing" hints={hints} />
        </main>
      );
    }
    render(<Gone />);
    screen.getByText('opener').focus();
    fireEvent.click(screen.getByText('opener'));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByText('opener')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });
});
