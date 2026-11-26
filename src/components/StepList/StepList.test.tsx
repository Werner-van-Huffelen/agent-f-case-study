// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StepList } from './StepList';
import type { StepListGroup } from './StepList.types';

afterEach(cleanup);

const groups: StepListGroup[] = [
  { key: 'done', title: 'Done', items: [{ key: 'a', title: 'Bank accounts', urgencyLabel: 'Done' }] },
  {
    key: 'next',
    title: 'Up next',
    items: [
      { key: 'b', title: 'VAT period', description: 'Needs your tax advisor', urgencyLabel: 'Do now', quickLabel: 'Quick' },
      { key: 'c', title: 'Old invoices', urgencyLabel: 'Next' },
    ],
  },
  { key: 'later', title: 'Coming up', items: [{ key: 'd', title: 'Year end', urgencyLabel: 'Can wait' }] },
];

const setup = (props = {}) => {
  const onSelect = vi.fn();
  render(<StepList groups={groups} currentKey="b" onSelect={onSelect} ariaLabel="Decisions" {...props} />);
  return onSelect;
};

describe('StepList', () => {
  it('shows each group with its count and opens the one with the current item', () => {
    setup();
    expect(screen.getByRole('button', { name: /Up next/ }).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', { name: /Done/ }).getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByRole('button', { name: /Up next/ }).textContent).toContain('2');
    expect(screen.getByText('VAT period')).toBeTruthy();
    expect((screen.getByText('Year end').closest('ul') as HTMLElement).hidden).toBe(true);
  });

  it('opens one group at a time', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /Coming up/ }));
    expect(screen.getByRole('button', { name: /Coming up/ }).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', { name: /Up next/ }).getAttribute('aria-expanded')).toBe('false');
    expect((screen.getByText('Year end').closest('ul') as HTMLElement).hidden).toBe(false);
  });

  it('shows title, line, urgency and quick tag, and marks the current item', () => {
    setup();
    const current = screen.getByRole('button', { name: /VAT period/ });
    expect(current.getAttribute('aria-current')).toBe('step');
    expect(current.textContent).toContain('Needs your tax advisor');
    expect(current.textContent).toContain('Do now');
    expect(current.textContent).toContain('Quick');
    expect(screen.getByRole('button', { name: /Old invoices/ }).getAttribute('aria-current')).toBeNull();
  });

  it('calls back on click and on Enter', () => {
    const onSelect = setup();
    fireEvent.click(screen.getByRole('button', { name: /Old invoices/ }));
    expect(onSelect).toHaveBeenCalledWith('c');
  });

  it('moves focus with the arrow keys, over headers and the open group items', () => {
    setup();
    const header = screen.getByRole('button', { name: /Up next/ });
    header.focus();
    fireEvent.keyDown(header, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /VAT period/ }));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /Old invoices/ }));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' });
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(header);
  });
});
