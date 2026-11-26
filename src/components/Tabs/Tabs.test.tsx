// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

afterEach(cleanup);

import { useState } from 'react';
import { Tabs } from './Tabs';

const items = [
  { key: 'a', label: 'One' },
  { key: 'b', label: 'Two', count: 3 },
  { key: 'c', label: 'Three', disabled: true },
  { key: 'd', label: 'Four' },
];

function Harness({ onChange = () => {} }: { onChange?: (k: string) => void }) {
  const [v, setV] = useState('a');
  return <Tabs items={items} value={v} onChange={(k) => { setV(k); onChange(k); }} ariaLabel="Views" />;
}

describe('Tabs', () => {
  it('renders tabs with the selected one marked', () => {
    render(<Harness />);
    expect(screen.getAllByRole('tab')).toHaveLength(4);
    expect(screen.getByRole('tab', { name: 'One' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: /Two/ }).textContent).toContain('3');
  });

  it('moves with arrow keys, skipping disabled tabs, and wraps', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const one = screen.getByRole('tab', { name: 'One' });
    one.focus();
    fireEvent.keyDown(one, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith('b');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: /Two/ }));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith('d');
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith('a');
    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    expect(onChange).toHaveBeenLastCalledWith('d');
  });

  it('has no aria-controls unless a panel id is given', () => {
    const { rerender } = render(<Tabs items={items} value="a" onChange={() => {}} ariaLabel="Views" id="x" />);
    expect(screen.getByRole('tab', { name: 'One' }).getAttribute('aria-controls')).toBeNull();
    rerender(<Tabs items={items} value="a" onChange={() => {}} ariaLabel="Views" id="x" panelId={(k) => `p-${k}`} />);
    expect(screen.getByRole('tab', { name: 'One' }).getAttribute('aria-controls')).toBe('p-a');
  });

  it('makes the first enabled tab focusable when value matches no enabled tab', () => {
    render(<Tabs items={items} value="nope" onChange={() => {}} ariaLabel="Views" />);
    const stops = screen.getAllByRole('tab').filter((t) => t.getAttribute('tabindex') === '0');
    expect(stops.map((t) => t.textContent)).toEqual(['One']);
    cleanup();
    render(<Tabs items={items} value="c" onChange={() => {}} ariaLabel="Views" />);
    expect(screen.getByRole('tab', { name: 'One' }).getAttribute('tabindex')).toBe('0');
  });
});
