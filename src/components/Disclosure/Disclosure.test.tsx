// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Disclosure } from './Disclosure';

afterEach(cleanup);

describe('Disclosure', () => {
  it('is closed at the start, with its content hidden', () => {
    render(<Disclosure label="Show details">More words</Disclosure>);
    const toggle = screen.getByRole('button', { name: 'Show details' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('More words')).toBeTruthy();
    expect(screen.getByText('More words').closest('[hidden]')).toBeTruthy();
  });

  it('opens and closes with the toggle, and says so', () => {
    const onToggle = vi.fn();
    render(<Disclosure label="Show details" onToggle={onToggle}>More words</Disclosure>);
    const toggle = screen.getByRole('button', { name: 'Show details' });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('More words').closest('[hidden]')).toBeNull();
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(onToggle.mock.calls).toEqual([[true], [false]]);
  });

  it('can start open', () => {
    render(<Disclosure label="Show details" defaultOpen>More words</Disclosure>);
    expect(screen.getByRole('button', { name: 'Show details' }).getAttribute('aria-expanded')).toBe('true');
  });
});
